"use server";

// lib/actions/submissions.ts
// Server Actions untuk pengajuan Event, Komunitas, dan Lokasi Lari ke tabel submissions
// Menerapkan aturan keamanan PRD2:
// - Validasi panjang dan bentuk isian di server
// - Teks pengguna disimpan sebagai teks biasa (sanitasi)
// - Semua link wajib berawalan https://
// - Rate limit: maks 5 pengajuan per jam per akun
// - Pengecekan akun diblokir

import { createClient } from "@/lib/supabase/server";
import { sanitizeText, isValidHttpsUrl, isOptionalHttpsUrl } from "@/lib/validations";

export type SubmissionJenis = "event" | "komunitas" | "lokasi";

export interface CreateSubmissionResult {
  success: boolean;
  id?: number;
  error?: string;
}

// Helper periksa rate limit (maks 5 pengajuan dalam 1 jam terakhir)
async function checkSubmissionRateLimit(supabase: ReturnType<typeof createClient> extends Promise<infer T> ? T : never, userId: string): Promise<boolean> {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error } = await supabase
    .from("submissions")
    .select("id", { count: "exact", head: true })
    .eq("pengaju_id", userId)
    .gte("dibuat_pada", oneHourAgo);

  if (error) {
    console.error("Gagal memeriksa rate limit:", error);
    return false; // Anggap aman jika query gagal, atau tolak bila strict
  }

  return (count || 0) < 5;
}

// -----------------------------------------------------------------------------
// 1. CREATE SUBMISSION (Event / Komunitas / Lokasi)
// -----------------------------------------------------------------------------
export async function createSubmission(
  jenis: SubmissionJenis,
  rawData: Record<string, unknown>
): Promise<CreateSubmissionResult> {
  const supabase = await createClient();

  // 1. Verifikasi Sesi Pengguna
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      success: false,
      error: "Anda harus masuk terlebih dahulu untuk mengirim pengajuan.",
    };
  }

  // 2. Periksa Status Blokir Pengguna di Database
  const { data: profile } = await supabase
    .from("profiles")
    .select("diblokir, nama, email")
    .eq("id", user.id)
    .single();

  if (profile?.diblokir) {
    return {
      success: false,
      error: "Akun Anda sedang diblokir. Hubungi admin bila ini keliru.",
    };
  }

  // 3. Batas Kirim (Rate Limit): Maksimal 5 pengajuan per jam
  const rateLimitAllowed = await checkSubmissionRateLimit(supabase, user.id);
  if (!rateLimitAllowed) {
    return {
      success: false,
      error:
        "Batas pengiriman tercapai (maksimal 5 kali per jam). Silakan coba lagi nanti.",
    };
  }

  // 4. Validasi dan Sanitasi Data Berdasarkan Jenis
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cleanData: Record<string, any> = {};

  if (jenis === "event") {
    const judul = sanitizeText(rawData.judul);
    const deskripsi = sanitizeText(rawData.deskripsi);
    const organizer = sanitizeText(rawData.organizer);
    const alamat = sanitizeText(rawData.alamat);
    const linkMaps = sanitizeText(rawData.linkMaps || rawData.link_maps);
    const linkDaftar = sanitizeText(rawData.linkDaftar || rawData.link_daftar);
    const linkGuidebook = sanitizeText(rawData.linkGuidebook || rawData.link_guidebook);

    if (!judul || judul.length < 3) return { success: false, error: "Nama event minimal 3 karakter." };
    if (!deskripsi || deskripsi.length < 10) return { success: false, error: "Deskripsi minimal 10 karakter." };
    if (!organizer) return { success: false, error: "Penyelenggara wajib diisi." };
    if (!alamat) return { success: false, error: "Alamat lokasi wajib diisi." };

    if (!isValidHttpsUrl(linkMaps)) return { success: false, error: "Link Google Maps wajib berawalan https://" };
    if (!isValidHttpsUrl(linkDaftar)) return { success: false, error: "Link pendaftaran wajib berawalan https://" };
    if (!isOptionalHttpsUrl(linkGuidebook)) return { success: false, error: "Link guidebook wajib berawalan https://" };

    cleanData.judul = judul;
    cleanData.deskripsi = deskripsi;
    cleanData.organizer = organizer;
    cleanData.poster = sanitizeText(rawData.poster);
    cleanData.benefit = Array.isArray(rawData.benefit) ? rawData.benefit.map(sanitizeText) : [];
    cleanData.kontak_whatsapp = sanitizeText(rawData.whatsapp || rawData.kontak_whatsapp);
    cleanData.kontak_instagram = sanitizeText(rawData.instagram || rawData.kontak_instagram);
    cleanData.extra_sosmed = rawData.extra_sosmed || [];
    const rawTglMulai = sanitizeText(rawData.tglMulai || rawData.tgl_mulai);
    const rawTglSelesai = sanitizeText(rawData.tglSelesai || rawData.tgl_selesai);
    const rawJamMulai = sanitizeText(rawData.jamMulai || rawData.jam_mulai);
    const rawJamSelesai = sanitizeText(rawData.jamSelesai || rawData.jam_selesai);

    const hasTimeInStart = rawTglMulai.includes("T") || rawJamMulai !== "";
    const hasTimeInEnd = rawTglSelesai.includes("T") || rawJamSelesai !== "";
    if (!rawTglMulai || !rawTglSelesai || !hasTimeInStart || !hasTimeInEnd) {
      return {
        success: false,
        error: "Tanggal dan jam mulai serta selesai event wajib diisi.",
      };
    }

    const finalTglMulai = rawTglMulai.includes("T")
      ? rawTglMulai
      : `${rawTglMulai}T${rawJamMulai}:00+07:00`;
    const finalTglSelesai = rawTglSelesai.includes("T")
      ? rawTglSelesai
      : `${rawTglSelesai}T${rawJamSelesai}:00+07:00`;

    cleanData.tgl_buka = rawData.tglBuka || rawData.tgl_buka;
    cleanData.tgl_tutup = rawData.tglTutup || rawData.tgl_tutup;
    cleanData.tgl_mulai = finalTglMulai;
    cleanData.tgl_selesai = finalTglSelesai;
    if (rawJamMulai) cleanData.jam_mulai = rawJamMulai;
    if (rawJamSelesai) cleanData.jam_selesai = rawJamSelesai;
    cleanData.alamat = alamat;
    cleanData.link_maps = linkMaps;
    cleanData.area = sanitizeText(rawData.area);
    cleanData.kecamatan = sanitizeText(rawData.kecamatan);
    cleanData.kabupaten = sanitizeText(rawData.kabupaten) || "Kota Surabaya";
    cleanData.jenis_event = sanitizeText(rawData.jenisEvent || rawData.jenis_event);
    cleanData.kategori_jarak = Array.isArray(rawData.kategoriJarak) ? rawData.kategoriJarak : (rawData.selectedCats || []);
    cleanData.biaya = rawData.biaya || rawData.catPrices || {};
    cleanData.link_daftar = linkDaftar;
    cleanData.link_guidebook = linkGuidebook;
  } else if (jenis === "komunitas") {
    const nama = sanitizeText(rawData.nama);
    const deskripsi = sanitizeText(rawData.deskripsi);
    const lokasiKumpul = sanitizeText(rawData.lokasiKumpul || rawData.alamatKumpul || rawData.lokasi_kumpul);
    const linkMapsKumpul = sanitizeText(rawData.linkMapsKumpul || rawData.mapsKumpul || rawData.lokasi_kumpul_maps);
    const website = sanitizeText(rawData.website || rawData.kontak_website);

    if (!nama || nama.length < 3) return { success: false, error: "Nama komunitas minimal 3 karakter." };
    if (!deskripsi || deskripsi.length < 10) return { success: false, error: "Deskripsi minimal 10 karakter." };
    if (!lokasiKumpul) return { success: false, error: "Lokasi kumpul wajib diisi." };

    if (!isValidHttpsUrl(linkMapsKumpul)) return { success: false, error: "Link Google Maps lokasi kumpul wajib berawalan https://" };
    if (!isOptionalHttpsUrl(website)) return { success: false, error: "Link website komunitas wajib berawalan https://" };

    cleanData.nama = nama;
    cleanData.deskripsi = deskripsi;
    cleanData.foto = sanitizeText(rawData.foto);
    cleanData.logo = sanitizeText(rawData.logo);
    cleanData.area = sanitizeText(rawData.area);
    cleanData.kecamatan = sanitizeText(rawData.kecamatan);
    cleanData.kabupaten = sanitizeText(rawData.kabupaten) || "Kota Surabaya";
    cleanData.jumlah_anggota = Number(rawData.jumlahAnggota || rawData.jumlah_anggota) || 0;
    cleanData.keanggotaan = sanitizeText(rawData.keanggotaan) || "umum";
    cleanData.keanggotaan_ket = sanitizeText(rawData.keanggotaanKet || rawData.keanggotaan_ket);
    cleanData.jadwal = rawData.jadwal || {
      hari_dari: rawData.hariDari,
      hari_sampai: rawData.hariSampai,
      hari_fleksibel: rawData.hariFleksibel,
      jam_mulai: rawData.jamMulai,
      jam_selesai: rawData.jamSelesai,
      jam_fleksibel: rawData.jamFleksibel,
      jarak: rawData.jarak,
      jarak_fleksibel: rawData.jarakFleksibel,
      pace: rawData.pace,
      pace_fleksibel: rawData.paceFleksibel,
    };
    cleanData.lokasi_kumpul = lokasiKumpul;
    cleanData.lokasi_kumpul_maps = linkMapsKumpul;
    cleanData.kontak_whatsapp = sanitizeText(rawData.whatsapp || rawData.kontak_whatsapp);
    cleanData.kontak_instagram = sanitizeText(rawData.instagram || rawData.kontak_instagram);
    cleanData.kontak_email = sanitizeText(rawData.email || rawData.kontak_email);
    cleanData.kontak_website = website;
    cleanData.extra_sosmed = rawData.extraSosmed || rawData.extra_sosmed || [];
  } else if (jenis === "lokasi") {
    const nama = sanitizeText(rawData.nama);
    const alamat = sanitizeText(rawData.alamat);
    const linkMaps = sanitizeText(rawData.linkMaps || rawData.mapsUrl || rawData.link_maps);

    if (!nama || nama.length < 3) return { success: false, error: "Nama lokasi minimal 3 karakter." };
    if (!alamat || alamat.length < 5) return { success: false, error: "Alamat lokasi minimal 5 karakter." };
    if (!isValidHttpsUrl(linkMaps)) return { success: false, error: "Link Google Maps wajib berawalan https://" };

    cleanData.nama = nama;
    cleanData.alamat = alamat;
    cleanData.link_maps = linkMaps;
    cleanData.foto = sanitizeText(rawData.foto);
    cleanData.jam_buka = sanitizeText(rawData.jamBuka || rawData.jam_buka) || "05.00";
    cleanData.jam_tutup = sanitizeText(rawData.jamTutup || rawData.jam_tutup) || "21.00";
    cleanData.keramaian = sanitizeText(rawData.keramaian) || "sedang";
    cleanData.area = sanitizeText(rawData.area);
    cleanData.kecamatan = sanitizeText(rawData.kecamatan);
    cleanData.kabupaten = sanitizeText(rawData.kabupaten) || "Kota Surabaya";
    cleanData.parkir_tipe = sanitizeText(rawData.parkirTipe || rawData.parkir_tipe) || "Gratis";
    cleanData.parkir_tarif = Number(rawData.parkirTarif || rawData.parkir_tarif) || 0;
    cleanData.parkir_stnk = !!(rawData.parkirStnk || rawData.parkir_stnk);
    cleanData.fasilitas = Array.isArray(rawData.fasilitas) ? rawData.fasilitas.map(sanitizeText) : [];
    cleanData.catatan = sanitizeText(rawData.catatan);
  } else {
    return { success: false, error: "Jenis pengajuan tidak dikenal." };
  }

  // 5. Simpan ke Tabel submissions
  const { data: newSub, error: insertError } = await supabase
    .from("submissions")
    .insert({
      jenis,
      data: cleanData,
      pengaju_id: user.id,
      status: "menunggu_review",
    })
    .select("id")
    .single();

  if (insertError) {
    console.error("Gagal menyimpan submission ke database:", insertError);
    return {
      success: false,
      error: "Gagal menyimpan pengajuan ke server: " + insertError.message,
    };
  }

  return {
    success: true,
    id: newSub.id,
  };
}

// -----------------------------------------------------------------------------
// 2. UPDATE SUBMISSION (Untuk fitur "Ubah" kirim ulang saat ditolak / menunggu)
// -----------------------------------------------------------------------------
export async function updateSubmission(
  id: number,
  rawData: Record<string, unknown>
): Promise<CreateSubmissionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Anda harus masuk terlebih dahulu." };
  }

  // Periksa kepemilikan dan status submission
  const { data: existing, error: fetchErr } = await supabase
    .from("submissions")
    .select("id, pengaju_id, status, jenis")
    .eq("id", id)
    .single();

  if (fetchErr || !existing) {
    return { success: false, error: "Data pengajuan tidak ditemukan." };
  }

  if (existing.pengaju_id !== user.id) {
    return { success: false, error: "Anda tidak berhak mengubah pengajuan ini." };
  }

  if (existing.status === "dipublikasikan") {
    return { success: false, error: "Pengajuan yang sudah dipublikasikan tidak dapat diubah dari sini." };
  }

  // Normalisasi tanggal & jam pelaksanaan bila jenisnya event
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dataToSave: Record<string, any> = { ...rawData };
  if (existing.jenis === "event") {
    const rawStart = String(dataToSave.tglMulai || dataToSave.tgl_mulai || "");
    const rawEnd = String(dataToSave.tglSelesai || dataToSave.tgl_selesai || "");
    const jamStart = String(dataToSave.jamMulai || dataToSave.jam_mulai || "");
    const jamEnd = String(dataToSave.jamSelesai || dataToSave.jam_selesai || "");

    if (rawStart && !rawStart.includes("T") && jamStart) {
      dataToSave.tgl_mulai = `${rawStart}T${jamStart}:00+07:00`;
    } else if (rawStart) {
      dataToSave.tgl_mulai = rawStart;
    }
    if (rawEnd && !rawEnd.includes("T") && jamEnd) {
      dataToSave.tgl_selesai = `${rawEnd}T${jamEnd}:00+07:00`;
    } else if (rawEnd) {
      dataToSave.tgl_selesai = rawEnd;
    }
    if (jamStart) dataToSave.jam_mulai = jamStart;
    if (jamEnd) dataToSave.jam_selesai = jamEnd;
  }

  // Lakukan pembaruan data dan kembalikan status ke 'menunggu_review'
  const { error: updateErr } = await supabase
    .from("submissions")
    .update({
      data: dataToSave,
      status: "menunggu_review",
      alasan_penolakan: "", // Reset alasan penolakan
      diperbarui_pada: new Date().toISOString(),
    })
    .eq("id", id);

  if (updateErr) {
    console.error("Gagal memperbarui submission:", updateErr);
    return { success: false, error: "Gagal memperbarui pengajuan: " + updateErr.message };
  }

  return { success: true, id };
}
