"use server";

// lib/actions/admin.ts
// Server Actions untuk Moderasi Dashboard Admin Run Connect
// Hanya dapat dijalankan oleh akun dengan is_admin = true.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface AdminActionResult {
  success: boolean;
  error?: string;
  message?: string;
}

// Helper: Menggabungkan tanggal (YYYY-MM-DD) dan jam (HH:mm) ke format TIMESTAMPTZ Asia/Jakarta (+07:00)
function resolveEventTimestamp(
  dateOrIso: unknown,
  timeStr: unknown,
  fallbackIso?: string
): string | null {
  const rawDate = String(dateOrIso || "").trim();
  const rawTime = String(timeStr || "").trim();

  if (!rawDate) return fallbackIso ?? null;

  if (rawTime) {
    // Jika rawDate sudah ISO timestamp, ambil tanggal WIB-nya terlebih dulu agar tetap presisi
    let dateOnly = rawDate.split("T")[0];
    if (rawDate.includes("T")) {
      const dt = new Date(rawDate);
      if (!isNaN(dt.getTime())) {
        dateOnly = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Jakarta",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(dt);
      }
    }
    return `${dateOnly}T${rawTime}:00+07:00`;
  }

  return rawDate;
}

// Helper: Mengekstrak path file di bucket Storage 'media' dari URL publik
function extractMediaPathsFromData(data: Record<string, unknown>): string[] {
  const fields = ["poster", "foto", "logo", "gambar_sampul"];
  const paths: string[] = [];
  const marker = "/storage/v1/object/public/media/";

  for (const field of fields) {
    const val = data[field];
    if (typeof val !== "string" || !val.includes(marker)) continue;
    const afterMarker = val.split(marker)[1];
    if (afterMarker) {
      const cleanPath = decodeURIComponent(afterMarker.split("?")[0]).trim();
      if (cleanPath && !paths.includes(cleanPath)) {
        paths.push(cleanPath);
      }
    }
  }

  return paths;
}

// Helper: Menghasilkan slug URL yang bersih dan ramah SEO
function slugify(text: string): string {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^\w-]+/g, "")
    .replace(/--+/g, "-")
    .replace(/^-+/, "")
    .replace(/-+$/, "");
}

// Helper: Verifikasi sesi pengguna dan memastikan pengguna adalah admin aktif
async function getVerifiedAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Sesi berakhir. Silakan masuk kembali.");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, is_admin, diblokir, email, nama")
    .eq("id", user.id)
    .single();

  if (!profile || !profile.is_admin || profile.diblokir) {
    throw new Error("Akses ditolak: Anda tidak memiliki hak administrator.");
  }

  return { supabase, user, profile };
}

// -----------------------------------------------------------------------------
// 1. TERBITKAN PENGAJUAN (Approve Submission)
// Menyalin data pengajuan ke tabel publik (events, komunitas, tempat_lari)
// dan mengubah status submission menjadi 'dipublikasikan'.
// -----------------------------------------------------------------------------
export async function approveSubmission(
  submissionId: number,
  editedData?: Record<string, unknown>
): Promise<AdminActionResult> {
  try {
    const { supabase, user } = await getVerifiedAdmin();

    // 1. Ambil data submission yang akan diterbitkan
    const { data: sub, error: subError } = await supabase
      .from("submissions")
      .select("*")
      .eq("id", submissionId)
      .single();

    if (subError || !sub) {
      return { success: false, error: "Data pengajuan tidak ditemukan." };
    }

    // Gabungkan data tersimpan dengan hasil editan admin terbaru di form buka
    const finalData = { ...sub.data, ...(editedData || {}) };

    // 2. Salin data ke tabel sesuai jenis
    if (sub.jenis === "event") {
      const judul = String(finalData.judul || "").trim() || "Event Lari";
      let baseSlug = slugify(judul) || `event-${Date.now()}`;

      // Cek apakah slug sudah terpakai
      const { data: existingEvent } = await supabase
        .from("events")
        .select("id")
        .eq("slug", baseSlug)
        .maybeSingle();

      if (existingEvent) {
        baseSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
      }

      // Format biaya
      let formattedBiaya: Array<{ kategori: string; nominal: number }> = [];
      if (Array.isArray(finalData.biaya)) {
        formattedBiaya = finalData.biaya;
      } else if (typeof finalData.biaya === "object" && finalData.biaya !== null) {
        formattedBiaya = Object.entries(finalData.biaya as Record<string, unknown>).map(
          ([kategori, nominal]) => ({
            kategori,
            nominal: Number(nominal) || 0,
          })
        );
      }

      const { error: insertErr } = await supabase.from("events").insert({
        judul,
        slug: baseSlug,
        deskripsi: String(finalData.deskripsi || ""),
        poster: String(finalData.poster || ""),
        organizer: String(finalData.organizer || "Komunitas Lari"),
        jenis: String(finalData.jenis_event || finalData.jenis || "Fun Run"),
        benefit: Array.isArray(finalData.benefit) ? finalData.benefit : [],
        kontak_whatsapp: String(finalData.kontak_whatsapp || finalData.wa || ""),
        kontak_instagram: String(finalData.kontak_instagram || finalData.ig || ""),
        kontak_sosmed_lain: Array.isArray(finalData.extra_sosmed || finalData.sosmed)
          ? finalData.extra_sosmed || finalData.sosmed
          : [],
        tgl_buka_daftar: finalData.tgl_buka || finalData.buka || null,
        tgl_tutup_daftar: finalData.tgl_tutup || finalData.tutup || null,
        tgl_mulai: resolveEventTimestamp(
          finalData.tgl_mulai || finalData.mulai,
          finalData.jam_mulai || finalData.jamMulai,
          new Date().toISOString()
        ),
        tgl_selesai: resolveEventTimestamp(
          finalData.tgl_selesai || finalData.selesai,
          finalData.jam_selesai || finalData.jamSelesai
        ),
        alamat: String(finalData.alamat || ""),
        link_maps: String(finalData.link_maps || finalData.maps || ""),
        area: String(finalData.area || "Surabaya Timur"),
        kecamatan: String(finalData.kecamatan || finalData.kec || ""),
        kabupaten: String(finalData.kabupaten || finalData.kab || "Kota Surabaya"),
        lat: finalData.lat != null && finalData.lat !== "" ? Number(finalData.lat) : null,
        lng: finalData.lng != null && finalData.lng !== "" ? Number(finalData.lng) : null,
        kategori_jarak: Array.isArray(finalData.kategori_jarak || finalData.kategori)
          ? finalData.kategori_jarak || finalData.kategori
          : [],
        biaya: formattedBiaya,
        link_daftar: String(finalData.link_daftar || finalData.daftar || ""),
        link_guidebook: String(finalData.link_guidebook || finalData.guidebook || ""),
        status: "dipublikasikan",
        pengaju_id: sub.pengaju_id,
      });

      if (insertErr) {
        console.error("Gagal menyalin event:", insertErr);
        return { success: false, error: `Gagal menerbitkan event: ${insertErr.message}` };
      }
    } else if (sub.jenis === "komunitas") {
      const nama = String(finalData.nama || "").trim() || "Komunitas Lari";
      let baseSlug = slugify(nama) || `komunitas-${Date.now()}`;

      const { data: existingKomunitas } = await supabase
        .from("komunitas")
        .select("id")
        .eq("slug", baseSlug)
        .maybeSingle();

      if (existingKomunitas) {
        baseSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
      }

      // Olah jadwal jika terpisah
      const hari1 = finalData.hari1 || (finalData.jadwal && (finalData.jadwal as Record<string, unknown>).hari_dari);
      const hari2 = finalData.hari2 || (finalData.jadwal && (finalData.jadwal as Record<string, unknown>).hari_sampai);
      const jadwalHari =
        finalData.jadwal_hari ||
        (hari1 ? `${hari1}${hari2 && hari2 !== hari1 ? "–" + hari2 : ""}` : "Fleksibel");

      const jam1 = finalData.jam1 || (finalData.jadwal && (finalData.jadwal as Record<string, unknown>).jam_mulai);
      const jam2 = finalData.jam2 || (finalData.jadwal && (finalData.jadwal as Record<string, unknown>).jam_selesai);
      const jadwalJam =
        finalData.jadwal_jam ||
        (jam1 ? `${jam1}${jam2 ? "–" + jam2 : ""}` : "Fleksibel");

      const jarak = finalData.jarak || (finalData.jadwal && (finalData.jadwal as Record<string, unknown>).jarak);
      const jadwalJarak = finalData.jadwal_jarak || (jarak ? `${jarak} km` : "Fleksibel");

      const pace = finalData.pace || (finalData.jadwal && (finalData.jadwal as Record<string, unknown>).pace);
      const jadwalPace = finalData.jadwal_pace || (pace ? `${pace}/km` : "Fleksibel");

      const { error: insertErr } = await supabase.from("komunitas").insert({
        nama,
        slug: baseSlug,
        deskripsi: String(finalData.deskripsi || ""),
        foto: String(finalData.foto || ""),
        logo: String(finalData.logo || ""),
        area: String(finalData.area || "Surabaya Timur"),
        kecamatan: String(finalData.kecamatan || finalData.kec || ""),
        kabupaten: String(finalData.kabupaten || finalData.kab || "Kota Surabaya"),
        jumlah_anggota: Number(finalData.jumlah_anggota || finalData.anggota) || 0,
        keanggotaan:
          finalData.keanggotaan === "Khusus" || finalData.keanggotaan === "khusus"
            ? "khusus"
            : "umum",
        keanggotaan_ket: String(finalData.keanggotaan_ket || finalData.ket || ""),
        jadwal_hari: String(jadwalHari),
        jadwal_jam: String(jadwalJam),
        jadwal_jarak: String(jadwalJarak),
        jadwal_pace: String(jadwalPace),
        lokasi_kumpul: String(finalData.lokasi_kumpul || finalData.kumpul || ""),
        lokasi_kumpul_maps: String(finalData.lokasi_kumpul_maps || finalData.kmaps || ""),
        kontak_whatsapp: String(finalData.kontak_whatsapp || finalData.wa || ""),
        kontak_instagram: String(finalData.kontak_instagram || finalData.ig || ""),
        kontak_email: String(finalData.kontak_email || finalData.email || ""),
        kontak_website: String(finalData.kontak_website || finalData.website || ""),
        kontak_sosmed_lain: Array.isArray(finalData.extra_sosmed || finalData.sosmed)
          ? finalData.extra_sosmed || finalData.sosmed
          : [],
        status: "dipublikasikan",
        pengaju_id: sub.pengaju_id,
      });

      if (insertErr) {
        console.error("Gagal menyalin komunitas:", insertErr);
        return { success: false, error: `Gagal menerbitkan komunitas: ${insertErr.message}` };
      }
    } else if (sub.jenis === "lokasi") {
      const nama = String(finalData.nama || "").trim() || "Tempat Lari";
      const latVal =
        finalData.lat != null && finalData.lat !== ""
          ? Number(finalData.lat)
          : -7.2602;
      const lngVal =
        finalData.lng != null && finalData.lng !== ""
          ? Number(finalData.lng)
          : 112.7501;

      const { error: insertErr } = await supabase.from("tempat_lari").insert({
        nama,
        alamat: String(finalData.alamat || ""),
        link_maps: String(finalData.link_maps || finalData.maps || ""),
        area: String(finalData.area || "Surabaya Pusat"),
        kecamatan: String(finalData.kecamatan || finalData.kec || ""),
        kabupaten: String(finalData.kabupaten || finalData.kab || "Kota Surabaya"),
        lat: latVal,
        lng: lngVal,
        keramaian: String(finalData.keramaian || "sedang").toLowerCase(),
        jam_buka: String(finalData.jam_buka || finalData.buka || "05.00"),
        jam_tutup: String(finalData.jam_tutup || finalData.tutup || "21.00"),
        parkir_tipe:
          finalData.parkir_tipe === "Berbayar" || finalData.parkir === "Berbayar"
            ? "Berbayar"
            : "Gratis",
        parkir_tarif: Number(finalData.parkir_tarif || finalData.tarif) || 0,
        parkir_stnk: !!(finalData.parkir_stnk || finalData.stnk),
        fasilitas: Array.isArray(finalData.fasilitas) ? finalData.fasilitas : [],
        catatan: String(finalData.catatan || ""),
        foto: String(finalData.foto || ""),
        status: "dipublikasikan",
        pengaju_id: sub.pengaju_id,
      });

      if (insertErr) {
        console.error("Gagal menyalin tempat lari:", insertErr);
        return { success: false, error: `Gagal menerbitkan tempat lari: ${insertErr.message}` };
      }
    }

    // 3. Perbarui status submissions
    const { error: updateSubErr } = await supabase
      .from("submissions")
      .update({
        status: "dipublikasikan",
        data: finalData,
        ditinjau_oleh: user.id,
        ditinjau_pada: new Date().toISOString(),
        diperbarui_pada: new Date().toISOString(),
      })
      .eq("id", submissionId);

    if (updateSubErr) {
      console.error("Gagal memperbarui status pengajuan:", updateSubErr);
      return { success: false, error: `Gagal memperbarui status: ${updateSubErr.message}` };
    }

    return { success: true, message: "Pengajuan berhasil diterbitkan dan tampil di website." };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Terjadi kesalahan internal.";
    return { success: false, error: msg };
  }
}

// -----------------------------------------------------------------------------
// 2. TOLAK PENGAJUAN (Reject Submission)
// Mengubah status submission menjadi 'ditolak' dengan alasan wajib diisi.
// -----------------------------------------------------------------------------
export async function rejectSubmission(
  submissionId: number,
  alasan: string
): Promise<AdminActionResult> {
  try {
    const { supabase, user } = await getVerifiedAdmin();

    const alasanBersih = String(alasan || "").trim();
    if (!alasanBersih) {
      return { success: false, error: "Alasan penolakan wajib diisi." };
    }

    const { error } = await supabase
      .from("submissions")
      .update({
        status: "ditolak",
        alasan_penolakan: alasanBersih,
        ditinjau_oleh: user.id,
        ditinjau_pada: new Date().toISOString(),
        diperbarui_pada: new Date().toISOString(),
      })
      .eq("id", submissionId);

    if (error) {
      console.error("Gagal menolak pengajuan:", error);
      return { success: false, error: error.message };
    }

    return { success: true, message: "Pengajuan telah ditolak." };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Terjadi kesalahan internal.";
    return { success: false, error: msg };
  }
}

// -----------------------------------------------------------------------------
// 3. SIMPAN PERUBAHAN PENGAJUAN
// Menyimpan perubahan data isian pengajuan yang disunting oleh admin.
// -----------------------------------------------------------------------------
export async function updateSubmissionAdmin(
  submissionId: number,
  updatedData: Record<string, unknown>
): Promise<AdminActionResult> {
  try {
    const { supabase } = await getVerifiedAdmin();

    const { error } = await supabase
      .from("submissions")
      .update({
        data: updatedData,
        diperbarui_pada: new Date().toISOString(),
      })
      .eq("id", submissionId);

    if (error) {
      console.error("Gagal menyimpan perubahan pengajuan:", error);
      return { success: false, error: error.message };
    }

    return { success: true, message: "Perubahan pengajuan berhasil disimpan." };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Terjadi kesalahan internal.";
    return { success: false, error: msg };
  }
}

// -----------------------------------------------------------------------------
// 4. BLOKIR AKUN PENGGUNA (Block User)
// Menandai profiles.diblokir = true.
// Aturan ketat: Admin TIDAK BISA memblokir sesama admin.
// -----------------------------------------------------------------------------
export async function blockUserAction(
  targetUserIdOrEmail: string
): Promise<AdminActionResult> {
  try {
    const { supabase } = await getVerifiedAdmin();

    // Cari profil target berdasarkan ID atau Email
    const query = supabase.from("profiles").select("id, is_admin, email, nama");
    const { data: targetProfile, error: findErr } = targetUserIdOrEmail.includes("@")
      ? await query.eq("email", targetUserIdOrEmail).maybeSingle()
      : await query.eq("id", targetUserIdOrEmail).maybeSingle();

    if (findErr || !targetProfile) {
      return { success: false, error: "Akun pengguna tidak ditemukan." };
    }

    // Penjaga keamanan wajib: Admin tidak dapat memblokir sesama admin
    if (targetProfile.is_admin) {
      return { success: false, error: "Akun admin tidak bisa diblokir." };
    }

    const { error: updateErr } = await supabase
      .from("profiles")
      .update({
        diblokir: true,
        diperbarui_pada: new Date().toISOString(),
      })
      .eq("id", targetProfile.id);

    if (updateErr) {
      console.error("Gagal memblokir akun:", updateErr);
      return { success: false, error: updateErr.message };
    }

    return {
      success: true,
      message: `Akun ${targetProfile.nama || targetProfile.email} berhasil diblokir.`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Terjadi kesalahan internal.";
    return { success: false, error: msg };
  }
}

// -----------------------------------------------------------------------------
// 5. BUKA BLOKIR AKUN PENGGUNA (Unblock User)
// Menandai profiles.diblokir = false.
// -----------------------------------------------------------------------------
export async function unblockUserAction(
  targetUserIdOrEmail: string
): Promise<AdminActionResult> {
  try {
    const { supabase } = await getVerifiedAdmin();

    const query = supabase.from("profiles").select("id, email, nama");
    const { data: targetProfile, error: findErr } = targetUserIdOrEmail.includes("@")
      ? await query.eq("email", targetUserIdOrEmail).maybeSingle()
      : await query.eq("id", targetUserIdOrEmail).maybeSingle();

    if (findErr || !targetProfile) {
      return { success: false, error: "Akun pengguna tidak ditemukan." };
    }

    const { error: updateErr } = await supabase
      .from("profiles")
      .update({
        diblokir: false,
        diperbarui_pada: new Date().toISOString(),
      })
      .eq("id", targetProfile.id);

    if (updateErr) {
      console.error("Gagal membuka blokir akun:", updateErr);
      return { success: false, error: updateErr.message };
    }

    return {
      success: true,
      message: `Blokir akun ${targetProfile.nama || targetProfile.email} berhasil dibuka.`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Terjadi kesalahan internal.";
    return { success: false, error: msg };
  }
}

// -----------------------------------------------------------------------------
// 6. SIMPAN DATA EVENT (Tambah baru atau Edit)
// -----------------------------------------------------------------------------
export async function saveAdminEvent(
  rawData: Record<string, unknown>,
  id?: number
): Promise<AdminActionResult & { event?: Record<string, unknown> }> {
  try {
    const { supabase, user } = await getVerifiedAdmin();

    const judul = String(rawData.judul || "").trim();
    if (!judul || judul.length < 3) {
      return { success: false, error: "Judul event minimal 3 karakter." };
    }

    let slug = rawData.slug ? slugify(String(rawData.slug)) : slugify(judul);
    if (!slug) slug = `event-${Date.now()}`;

    // Cek slug unik bila tambah baru atau slug diubah
    const { data: existingSlug } = await supabase
      .from("events")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();

    if (existingSlug && existingSlug.id !== id) {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    }

    // Format biaya array
    let formattedBiaya: Array<{ kategori: string; nominal: number }> = [];
    if (Array.isArray(rawData.biaya)) {
      formattedBiaya = rawData.biaya;
    } else if (typeof rawData.biaya === "object" && rawData.biaya !== null) {
      formattedBiaya = Object.entries(rawData.biaya).map(([kategori, nominal]) => ({
        kategori,
        nominal: Number(nominal) || 0,
      }));
    }

    const rawMulai = rawData.tgl_mulai || rawData.mulai;
    const rawSelesai = rawData.tgl_selesai || rawData.selesai;
    const jamMulai = String(rawData.jam_mulai || rawData.jamMulai || "").trim();
    const jamSelesai = String(rawData.jam_selesai || rawData.jamSelesai || "").trim();

    if (!rawMulai || !rawSelesai) {
      return { success: false, error: "Tanggal mulai dan selesai event wajib diisi." };
    }

    const startHasTime = String(rawMulai).includes("T") || jamMulai !== "";
    const endHasTime = String(rawSelesai).includes("T") || jamSelesai !== "";
    if (!startHasTime || !endHasTime) {
      return { success: false, error: "Jam mulai dan jam selesai event wajib diisi." };
    }

    const payload = {
      judul,
      slug,
      deskripsi: String(rawData.deskripsi || ""),
      poster: String(rawData.poster || ""),
      organizer: String(rawData.organizer || "Komunitas Lari"),
      jenis: String(rawData.jenis_event || rawData.jenis || "Fun Run"),
      benefit: Array.isArray(rawData.benefit) ? rawData.benefit : [],
      kontak_whatsapp: String(rawData.kontak_whatsapp || rawData.wa || ""),
      kontak_instagram: String(rawData.kontak_instagram || rawData.ig || ""),
      kontak_sosmed_lain: Array.isArray(rawData.extra_sosmed || rawData.sosmed)
        ? rawData.extra_sosmed || rawData.sosmed
        : [],
      tgl_buka_daftar: rawData.tgl_buka || rawData.buka || null,
      tgl_tutup_daftar: rawData.tgl_tutup || rawData.tutup || null,
      tgl_mulai: resolveEventTimestamp(rawMulai, jamMulai, new Date().toISOString()),
      tgl_selesai: resolveEventTimestamp(rawSelesai, jamSelesai),
      alamat: String(rawData.alamat || ""),
      link_maps: String(rawData.link_maps || rawData.maps || ""),
      area: String(rawData.area || "Surabaya Timur"),
      kecamatan: String(rawData.kecamatan || rawData.kec || ""),
      kabupaten: String(rawData.kabupaten || rawData.kab || "Kota Surabaya"),
      lat: rawData.lat != null && rawData.lat !== "" ? Number(rawData.lat) : null,
      lng: rawData.lng != null && rawData.lng !== "" ? Number(rawData.lng) : null,
      kategori_jarak: Array.isArray(rawData.kategori_jarak || rawData.kategori)
        ? rawData.kategori_jarak || rawData.kategori
        : [],
      biaya: formattedBiaya,
      link_daftar: String(rawData.link_daftar || rawData.daftar || ""),
      link_guidebook: String(rawData.link_guidebook || rawData.guidebook || ""),
      status: String(rawData.status || "dipublikasikan").toLowerCase().replace(" ", "_"),
      diperbarui_pada: new Date().toISOString(),
    };

    if (id) {
      // Edit event yang sudah ada
      const { data: updated, error } = await supabase
        .from("events")
        .update(payload)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;
      return { success: true, message: "Event berhasil diperbarui.", event: updated };
    } else {
      // Tambah event baru
      const { data: created, error } = await supabase
        .from("events")
        .insert({
          ...payload,
          pengaju_id: user.id,
        })
        .select()
        .single();

      if (error) throw error;
      return { success: true, message: "Event berhasil ditambahkan.", event: created };
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal menyimpan event.";
    return { success: false, error: msg };
  }
}

// -----------------------------------------------------------------------------
// 7. SIMPAN DATA KOMUNITAS (Tambah baru atau Edit)
// -----------------------------------------------------------------------------
export async function saveAdminKomunitas(
  rawData: Record<string, unknown>,
  id?: number
): Promise<AdminActionResult & { komunitas?: Record<string, unknown> }> {
  try {
    const { supabase, user } = await getVerifiedAdmin();

    const nama = String(rawData.nama || "").trim();
    if (!nama || nama.length < 3) {
      return { success: false, error: "Nama komunitas minimal 3 karakter." };
    }

    let slug = rawData.slug ? slugify(String(rawData.slug)) : slugify(nama);
    if (!slug) slug = `komunitas-${Date.now()}`;

    const { data: existingSlug } = await supabase
      .from("komunitas")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();

    if (existingSlug && existingSlug.id !== id) {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    }

    const jadwalObj =
      rawData.jadwal && typeof rawData.jadwal === "object"
        ? (rawData.jadwal as Record<string, unknown>)
        : null;
    const hari1 =
      (rawData.hari1 as string) || (jadwalObj ? (jadwalObj.hari_dari as string) : "");
    const hari2 =
      (rawData.hari2 as string) || (jadwalObj ? (jadwalObj.hari_sampai as string) : "");
    const jadwalHari =
      rawData.jadwal_hari ||
      (hari1 ? `${hari1}${hari2 && hari2 !== hari1 ? "–" + hari2 : ""}` : "Fleksibel");

    const jam1 =
      (rawData.jam1 as string) || (jadwalObj ? (jadwalObj.jam_mulai as string) : "");
    const jam2 =
      (rawData.jam2 as string) || (jadwalObj ? (jadwalObj.jam_selesai as string) : "");
    const jadwalJam =
      rawData.jadwal_jam ||
      (jam1 ? `${jam1}${jam2 ? "–" + jam2 : ""}` : "Fleksibel");

    const jarak =
      (rawData.jarak as string) || (jadwalObj ? (jadwalObj.jarak as string) : "");
    const jadwalJarak =
      rawData.jadwal_jarak || (jarak ? `${String(jarak).replace(" km", "")} km` : "Fleksibel");

    const pace =
      (rawData.pace as string) || (jadwalObj ? (jadwalObj.pace as string) : "");
    const jadwalPace =
      rawData.jadwal_pace || (pace ? `${String(pace).replace("/km", "")}/km` : "Fleksibel");

    const payload = {
      nama,
      slug,
      deskripsi: String(rawData.deskripsi || ""),
      foto: String(rawData.foto || ""),
      logo: String(rawData.logo || ""),
      area: String(rawData.area || "Surabaya Timur"),
      kecamatan: String(rawData.kecamatan || rawData.kec || ""),
      kabupaten: String(rawData.kabupaten || rawData.kab || "Kota Surabaya"),
      jumlah_anggota: Number(rawData.jumlah_anggota || rawData.anggota) || 0,
      keanggotaan:
        rawData.keanggotaan === "khusus" || rawData.keanggotaan === "Khusus"
          ? "khusus"
          : "umum",
      keanggotaan_ket: String(rawData.keanggotaan_ket || rawData.ket || ""),
      jadwal_hari: String(jadwalHari),
      jadwal_jam: String(jadwalJam),
      jadwal_jarak: String(jadwalJarak),
      jadwal_pace: String(jadwalPace),
      lokasi_kumpul: String(rawData.lokasi_kumpul || rawData.kumpul || ""),
      lokasi_kumpul_maps: String(rawData.lokasi_kumpul_maps || rawData.kmaps || ""),
      kontak_whatsapp: String(rawData.kontak_whatsapp || rawData.wa || ""),
      kontak_instagram: String(rawData.kontak_instagram || rawData.ig || ""),
      kontak_email: String(rawData.kontak_email || rawData.email || ""),
      kontak_website: String(rawData.kontak_website || rawData.website || ""),
      kontak_sosmed_lain: Array.isArray(rawData.extra_sosmed || rawData.sosmed)
        ? rawData.extra_sosmed || rawData.sosmed
        : [],
      status: String(rawData.status || "dipublikasikan").toLowerCase().replace(" ", "_"),
      diperbarui_pada: new Date().toISOString(),
    };

    if (id) {
      const { data: updated, error } = await supabase
        .from("komunitas")
        .update(payload)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;
      return { success: true, message: "Komunitas berhasil diperbarui.", komunitas: updated };
    } else {
      const { data: created, error } = await supabase
        .from("komunitas")
        .insert({
          ...payload,
          pengaju_id: user.id,
        })
        .select()
        .single();

      if (error) throw error;
      return { success: true, message: "Komunitas berhasil ditambahkan.", komunitas: created };
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal menyimpan komunitas.";
    return { success: false, error: msg };
  }
}

// -----------------------------------------------------------------------------
// 8. SIMPAN DATA TEMPAT LARI (Tambah baru atau Edit)
// -----------------------------------------------------------------------------
export async function saveAdminTempatLari(
  rawData: Record<string, unknown>,
  id?: number
): Promise<AdminActionResult & { tempatLari?: Record<string, unknown> }> {
  try {
    const { supabase, user } = await getVerifiedAdmin();

    const nama = String(rawData.nama || "").trim();
    if (!nama || nama.length < 3) {
      return { success: false, error: "Nama tempat lari minimal 3 karakter." };
    }

    const latVal =
      rawData.lat != null && rawData.lat !== ""
        ? Number(rawData.lat)
        : -7.2756;
    const lngVal =
      rawData.lng != null && rawData.lng !== ""
        ? Number(rawData.lng)
        : 112.7378;

    const payload = {
      nama,
      alamat: String(rawData.alamat || ""),
      link_maps: String(rawData.link_maps || rawData.maps || ""),
      area: String(rawData.area || "Surabaya Pusat"),
      kecamatan: String(rawData.kecamatan || rawData.kec || ""),
      kabupaten: String(rawData.kabupaten || rawData.kab || "Kota Surabaya"),
      lat: latVal,
      lng: lngVal,
      keramaian: String(rawData.keramaian || "sedang").toLowerCase(),
      jam_buka: String(rawData.jam_buka || rawData.buka || "05.00"),
      jam_tutup: String(rawData.jam_tutup || rawData.tutup || "21.00"),
      parkir_tipe:
        rawData.parkir_tipe === "Berbayar" || rawData.parkir === "Berbayar"
          ? "Berbayar"
          : "Gratis",
      parkir_tarif: Number(rawData.parkir_tarif || rawData.tarif) || 0,
      parkir_stnk: !!(rawData.parkir_stnk || rawData.stnk),
      fasilitas: Array.isArray(rawData.fasilitas) ? rawData.fasilitas : [],
      catatan: String(rawData.catatan || ""),
      foto: String(rawData.foto || ""),
      status: String(rawData.status || "dipublikasikan").toLowerCase().replace(" ", "_"),
      diperbarui_pada: new Date().toISOString(),
    };

    if (id) {
      const { data: updated, error } = await supabase
        .from("tempat_lari")
        .update(payload)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;
      return { success: true, message: "Lokasi lari berhasil diperbarui.", tempatLari: updated };
    } else {
      const { data: created, error } = await supabase
        .from("tempat_lari")
        .insert({
          ...payload,
          pengaju_id: user.id,
        })
        .select()
        .single();

      if (error) throw error;
      return { success: true, message: "Lokasi lari berhasil ditambahkan.", tempatLari: created };
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal menyimpan tempat lari.";
    return { success: false, error: msg };
  }
}

// -----------------------------------------------------------------------------
// 9. SIMPAN DATA BLOG POST (Tambah baru atau Edit)
// -----------------------------------------------------------------------------
export async function saveAdminBlogPost(
  rawData: Record<string, unknown>,
  id?: number
): Promise<AdminActionResult & { blogPost?: Record<string, unknown> }> {
  try {
    const { supabase, user } = await getVerifiedAdmin();

    const judul = String(rawData.judul || "").trim();
    if (!judul || judul.length < 3) {
      return { success: false, error: "Judul artikel minimal 3 karakter." };
    }

    let slug = rawData.slug ? slugify(String(rawData.slug)) : slugify(judul);
    if (!slug) slug = `artikel-${Date.now()}`;

    const { data: existingSlug } = await supabase
      .from("blog_posts")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();

    if (existingSlug && existingSlug.id !== id) {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    }

    const payload = {
      judul,
      slug,
      kategori: String(rawData.kategori || "Panduan"),
      gambar_sampul: String(rawData.gambar_sampul || rawData.sampul || ""),
      ringkasan: String(rawData.ringkasan || ""),
      isi: String(rawData.isi || ""),
      perkiraan_baca: Number(rawData.perkiraan_baca) || 5,
      tanggal_terbit: rawData.tanggal_terbit || rawData.tgl || new Date().toISOString().split("T")[0],
      status: String(rawData.status || "dipublikasikan").toLowerCase(),
      diperbarui_pada: new Date().toISOString(),
    };

    if (id) {
      const { data: updated, error } = await supabase
        .from("blog_posts")
        .update(payload)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;
      return { success: true, message: "Artikel berhasil diperbarui.", blogPost: updated };
    } else {
      const { data: created, error } = await supabase
        .from("blog_posts")
        .insert({
          ...payload,
          penulis_id: user.id,
        })
        .select()
        .single();

      if (error) throw error;
      return { success: true, message: "Artikel berhasil ditambahkan.", blogPost: created };
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal menyimpan artikel blog.";
    return { success: false, error: msg };
  }
}

// -----------------------------------------------------------------------------
// 10. UBAH STATUS KONTEN (Arsipkan / Pulihkan / Ganti Status)
// -----------------------------------------------------------------------------
export async function changeContentStatus(
  table: "events" | "komunitas" | "tempat_lari" | "blog_posts",
  id: number,
  newStatus: string
): Promise<AdminActionResult> {
  try {
    const { supabase } = await getVerifiedAdmin();
    const cleanStatus = newStatus.toLowerCase().replace(" ", "_");

    const { error } = await supabase
      .from(table)
      .update({
        status: cleanStatus,
        diperbarui_pada: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) throw error;

    const labelMsg =
      cleanStatus === "diarsipkan"
        ? "Diarsipkan: tidak lagi tampil di website"
        : "Dipulihkan dan tampil di website";

    return { success: true, message: labelMsg };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal mengubah status.";
    return { success: false, error: msg };
  }
}

// -----------------------------------------------------------------------------
// 11. HAPUS KONTEN PERMANEN (Delete Content / Usulan Selesai)
// -----------------------------------------------------------------------------
export async function deleteAdminContent(
  table: "events" | "komunitas" | "tempat_lari" | "blog_posts" | "usulan",
  id: number
): Promise<AdminActionResult> {
  try {
    const { supabase } = await getVerifiedAdmin();

    // Khusus tabel usulan, hanya usulan berstatus 'selesai' yang boleh dihapus
    if (table === "usulan") {
      const { data: targetUsulan, error: checkErr } = await supabase
        .from("usulan")
        .select("id, status")
        .eq("id", id)
        .maybeSingle();

      if (checkErr || !targetUsulan) {
        return { success: false, error: "Data usulan tidak ditemukan." };
      }

      if (targetUsulan.status !== "selesai") {
        return {
          success: false,
          error: "Hanya usulan berstatus Selesai yang dapat dihapus.",
        };
      }
    }

    const { error } = await supabase.from(table).delete().eq("id", id);

    if (error) throw error;

    revalidatePath("/admin");

    return { success: true, message: "Data berhasil dihapus." };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal menghapus data.";
    return { success: false, error: msg };
  }
}

// -----------------------------------------------------------------------------
// 12. TANDAI USULAN SELESAI (Mark Usulan as Selesai)
// Mengubah status usulan dari 'baru' menjadi 'selesai'.
// -----------------------------------------------------------------------------
export async function markUsulanSelesai(
  usulanId: number
): Promise<AdminActionResult> {
  try {
    const { supabase } = await getVerifiedAdmin();

    const { error } = await supabase
      .from("usulan")
      .update({
        status: "selesai",
        diselesaikan_pada: new Date().toISOString(),
      })
      .eq("id", usulanId);

    if (error) throw error;

    revalidatePath("/admin");

    return { success: true, message: "Usulan ditandai selesai." };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal memperbarui status usulan.";
    return { success: false, error: msg };
  }
}

// -----------------------------------------------------------------------------
// 13. HAPUS PENGAJUAN DITOLAK (+ FILE GAMBAR DI STORAGE)
// Hanya boleh dijalankan oleh admin dan hanya untuk submission berstatus 'ditolak'.
// -----------------------------------------------------------------------------
export async function deleteRejectedSubmission(
  submissionId: number
): Promise<AdminActionResult> {
  try {
    const { supabase } = await getVerifiedAdmin();

    // 1. Pastikan submission ada dan berstatus 'ditolak'
    const { data: sub, error: fetchErr } = await supabase
      .from("submissions")
      .select("id, status, data")
      .eq("id", submissionId)
      .maybeSingle();

    if (fetchErr || !sub) {
      return { success: false, error: "Data pengajuan tidak ditemukan." };
    }

    if (sub.status !== "ditolak") {
      return {
        success: false,
        error: "Hanya pengajuan berstatus Ditolak yang dapat dihapus.",
      };
    }

    // 2. Hapus file gambar terkait di bucket Storage 'media' (jika ada)
    const subData =
      sub.data && typeof sub.data === "object"
        ? (sub.data as Record<string, unknown>)
        : {};
    const mediaPaths = extractMediaPathsFromData(subData);
    if (mediaPaths.length > 0) {
      const { error: storageErr } = await supabase.storage
        .from("media")
        .remove(mediaPaths);
      if (storageErr) {
        console.error("Peringatan gagal menghapus file storage submission:", storageErr.message);
      }
    }

    // 3. Hapus baris submission dari database
    const { error: delErr } = await supabase
      .from("submissions")
      .delete()
      .eq("id", submissionId);

    if (delErr) {
      throw delErr;
    }

    revalidatePath("/admin");

    return { success: true, message: "Pengajuan ditolak berhasil dihapus." };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal menghapus pengajuan.";
    return { success: false, error: msg };
  }
}
