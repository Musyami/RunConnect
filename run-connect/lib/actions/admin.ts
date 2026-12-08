"use server";

// lib/actions/admin.ts
// Server Actions untuk Moderasi Dashboard Admin Run Connect
// Hanya dapat dijalankan oleh akun dengan is_admin = true.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { sanitizeText } from "@/lib/validations";
import type { HeaderPageKey } from "@/data/banners";
import {
  getEventDateBounds,
  getEventDistances,
  normalizeJenisList,
  normalizeKategoriDetail,
} from "@/lib/event-utils";
import {
  formatSessionTime,
  getSessionDistanceLabel,
  getSessionPaceLabel,
  normalizeJadwalList,
  normalizeJumlahAnggota,
} from "@/lib/komunitas-utils";
import {
  HARI_7 as LOKASI_HARI_7,
  getCurrentKeramaian,
  normalizeJamMingguan,
  normalizeKeramaianJadwal,
  normalizeParkirList,
} from "@/lib/tempat-lari-utils";

export interface AdminActionResult {
  success: boolean;
  error?: string;
  message?: string;
}

// Revalidasi semua rute publik dan dashboard terkait agar perubahan admin langsung terlihat
function revalidatePublicRoutes(extraPaths: string[] = []) {
  const basePaths = [
    "/",
    "/event",
    "/event/minggu-ini",
    "/event/bulan-ini",
    "/event/kalender/2026",
    "/event/kalender/2027",
    "/komunitas",
    "/tempat-lari",
    "/blog",
    "/mitra",
    "/mitra/submission",
    "/akun",
    "/akun/submission",
    "/admin",
  ];
  for (const path of [...basePaths, ...extraPaths]) {
    revalidatePath(path);
  }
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

      const jenisList = normalizeJenisList({
        jenis_list: finalData.jenis_list || finalData.jenisList,
        jenis_event: finalData.jenis_event || finalData.jenisEvent,
        jenis: finalData.jenis,
      });
      const kategoriDetail = normalizeKategoriDetail({
        kategori_detail: finalData.kategori_detail || finalData.kategoriDetail || finalData.kat,
        kategori_jarak: finalData.kategori_jarak || finalData.kategori,
        biaya: finalData.biaya,
        tgl_mulai: finalData.tgl_mulai || finalData.mulai,
        tgl_selesai: finalData.tgl_selesai || finalData.selesai,
      });
      const distances = getEventDistances({
        kategori_detail: kategoriDetail,
        kategori_jarak: finalData.kategori_jarak || finalData.kategori,
      });
      const { startDate, endDate } = getEventDateBounds({
        kategori_detail: kategoriDetail,
        tgl_mulai: finalData.tgl_mulai || finalData.mulai,
        tgl_selesai: finalData.tgl_selesai || finalData.selesai,
      });

      // Format biaya kompatibel
      const formattedBiaya: Array<{ kategori: string; nominal: number }> = [];
      if (kategoriDetail.length > 0) {
        kategoriDetail.forEach((kat) => {
          kat.tk.forEach((t) => {
            formattedBiaya.push({
              kategori: t.n ? `${kat.j} - ${t.n}` : kat.j,
              nominal: Number(t.h) || 0,
            });
          });
        });
      } else if (Array.isArray(finalData.biaya)) {
        formattedBiaya.push(...finalData.biaya);
      } else if (typeof finalData.biaya === "object" && finalData.biaya !== null) {
        Object.entries(finalData.biaya as Record<string, unknown>).forEach(
          ([kategori, nominal]) => {
            formattedBiaya.push({
              kategori,
              nominal: Number(nominal) || 0,
            });
          }
        );
      }

      const pendaftaranMode =
        finalData.pendaftaran_mode === "kuota" ? "kuota" : "tanggal";

      // Simpan jenis event baru ke tabel event_jenis jika belum terdaftar
      for (const jn of jenisList) {
        const cleanJn = sanitizeText(jn);
        if (!cleanJn) continue;
        const { data: exJn } = await supabase
          .from("event_jenis")
          .select("id")
          .ilike("nama", cleanJn)
          .maybeSingle();
        if (!exJn) {
          await supabase
            .from("event_jenis")
            .insert({ nama: cleanJn, dibuat_oleh: user.id });
        }
      }

      const { error: insertErr } = await supabase.from("events").insert({
        judul,
        slug: baseSlug,
        deskripsi: String(finalData.deskripsi || ""),
        poster: String(finalData.poster || ""),
        organizer: String(finalData.organizer || ""),
        jenis: jenisList[0] || String(finalData.jenis_event || finalData.jenis || "Fun Run"),
        jenis_list: jenisList,
        benefit: Array.isArray(finalData.benefit) ? finalData.benefit : [],
        kontak_whatsapp: String(finalData.kontak_whatsapp || finalData.whatsapp || finalData.wa || ""),
        kontak_instagram: String(finalData.kontak_instagram || finalData.instagram || finalData.ig || ""),
        kontak_sosmed_lain: Array.isArray(finalData.extra_sosmed || finalData.sosmed)
          ? finalData.extra_sosmed || finalData.sosmed
          : [],
        pendaftaran_mode: pendaftaranMode,
        tgl_buka_daftar: finalData.tgl_buka || finalData.tglBuka || finalData.buka || null,
        tgl_tutup_daftar:
          pendaftaranMode === "kuota"
            ? null
            : finalData.tgl_tutup || finalData.tglTutup || finalData.tutup || null,
        tgl_mulai: startDate
          ? startDate.toISOString()
          : resolveEventTimestamp(finalData.tgl_mulai || finalData.mulai, finalData.jam_mulai || finalData.jamMulai),
        tgl_selesai: endDate
          ? endDate.toISOString()
          : resolveEventTimestamp(finalData.tgl_selesai || finalData.selesai, finalData.jam_selesai || finalData.jamSelesai),
        alamat: String(finalData.alamat || ""),
        link_maps: String(finalData.link_maps || finalData.linkMaps || finalData.maps || ""),
        area: String(finalData.area || "Surabaya Timur"),
        kecamatan: String(finalData.kecamatan || finalData.kec || ""),
        kabupaten: String(finalData.kabupaten || finalData.kab || "Kota Surabaya"),
        lat: finalData.lat != null && finalData.lat !== "" ? Number(finalData.lat) : null,
        lng: finalData.lng != null && finalData.lng !== "" ? Number(finalData.lng) : null,
        kategori_jarak: distances,
        kategori_detail: kategoriDetail,
        biaya: formattedBiaya,
        link_daftar: String(finalData.link_daftar || finalData.linkDaftar || finalData.daftar || ""),
        link_guidebook: String(finalData.link_guidebook || finalData.linkGuidebook || finalData.guidebook || ""),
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

      const jadwalList = normalizeJadwalList(finalData);
      const firstSession = jadwalList[0];
      const jumlahAnggota = normalizeJumlahAnggota(
        finalData.jumlah_anggota ?? finalData.jumlahAnggota ?? finalData.anggota
      ) || "0";

      const { error: insertErr } = await supabase.from("komunitas").insert({
        nama,
        slug: baseSlug,
        deskripsi: String(finalData.deskripsi || ""),
        foto: String(finalData.foto || ""),
        logo: String(finalData.logo || ""),
        area: String(finalData.area || ""),
        kecamatan: String(finalData.kecamatan || finalData.kec || ""),
        kabupaten: String(finalData.kabupaten || finalData.kab || "Kota Surabaya"),
        jumlah_anggota: jumlahAnggota,
        keanggotaan:
          finalData.keanggotaan === "Khusus" || finalData.keanggotaan === "khusus"
            ? "khusus"
            : "umum",
        keanggotaan_ket: String(finalData.keanggotaan_ket || finalData.ket || ""),
        jadwal_list: jadwalList,
        jadwal_hari: firstSession?.h || String(finalData.jadwal_hari || "Fleksibel"),
        jadwal_jam: firstSession
          ? formatSessionTime(firstSession)
          : String(finalData.jadwal_jam || "Fleksibel"),
        jadwal_jarak: firstSession
          ? getSessionDistanceLabel(firstSession) || "Fleksibel"
          : String(finalData.jadwal_jarak || "Fleksibel"),
        jadwal_pace: firstSession
          ? getSessionPaceLabel(firstSession) || "Fleksibel"
          : String(finalData.jadwal_pace || "Fleksibel"),
        lokasi_kumpul:
          firstSession?.k || String(finalData.lokasi_kumpul || finalData.kumpul || ""),
        lokasi_kumpul_maps:
          firstSession?.km ||
          String(finalData.lokasi_kumpul_maps || finalData.kmaps || ""),
        kontak_whatsapp: String(
          finalData.kontak_whatsapp || finalData.whatsapp || finalData.wa || ""
        ),
        kontak_instagram: String(
          finalData.kontak_instagram || finalData.instagram || finalData.ig || ""
        ),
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

      const jamBukaMingguan = normalizeJamMingguan(finalData);
      const keramaianJadwal = normalizeKeramaianJadwal(finalData);
      const parkirList = normalizeParkirList(finalData);
      const firstOpenDay = LOKASI_HARI_7.map((h) => jamBukaMingguan[h]).find(
        (d) => d && !d.x && d.a && d.z
      );
      const currentCrowd =
        getCurrentKeramaian({
          keramaian_jadwal: keramaianJadwal,
          keramaian: String(finalData.keramaian || ""),
        }) || "sedang";
      const firstParkir = parkirList.find((p) => p.av === "Tersedia");

      const { error: insertErr } = await supabase.from("tempat_lari").insert({
        nama,
        alamat: String(finalData.alamat || ""),
        link_maps: String(finalData.link_maps || finalData.mapsUrl || finalData.maps || ""),
        area: String(finalData.area || ""),
        kecamatan: String(finalData.kecamatan || finalData.kec || ""),
        kabupaten: String(finalData.kabupaten || finalData.kab || "Kota Surabaya"),
        lat: latVal,
        lng: lngVal,
        jam_buka_mingguan: jamBukaMingguan,
        keramaian_jadwal: keramaianJadwal,
        parkir_list: parkirList,
        keramaian: currentCrowd,
        jam_buka: firstOpenDay ? firstOpenDay.a.replace(":", ".") : String(finalData.jam_buka || finalData.buka || ""),
        jam_tutup: firstOpenDay ? firstOpenDay.z.replace(":", ".") : String(finalData.jam_tutup || finalData.tutup || ""),
        parkir_tipe: firstParkir?.pt || (finalData.parkir_tipe === "Berbayar" || finalData.parkir === "Berbayar" ? "Berbayar" : "Gratis"),
        parkir_tarif: firstParkir?.pt === "Berbayar" ? Number(firstParkir.tf) || 0 : Number(finalData.parkir_tarif || finalData.tarif) || 0,
        parkir_stnk: firstParkir ? firstParkir.st === "ya" : !!(finalData.parkir_stnk || finalData.stnk),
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

    revalidatePublicRoutes();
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

    revalidatePublicRoutes();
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

    revalidatePublicRoutes();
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

    // Admin hanya wajib mengisi Judul Event (PRD3)
    const judul = sanitizeText(rawData.judul);
    if (!judul) {
      return { success: false, error: "Judul Event wajib diisi." };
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

    const jenisList = normalizeJenisList({
      jenis_list: rawData.jenis_list || rawData.jenisList,
      jenis_event: rawData.jenis_event || rawData.jenisEvent,
      jenis: rawData.jenis,
    })
      .map(sanitizeText)
      .filter(Boolean);

    // Daftarkan jenis baru ke event_jenis bila belum ada
    for (const jn of jenisList) {
      const { data: exJn } = await supabase
        .from("event_jenis")
        .select("id")
        .ilike("nama", jn)
        .maybeSingle();
      if (!exJn) {
        await supabase
          .from("event_jenis")
          .insert({ nama: jn, dibuat_oleh: user.id });
      }
    }

    const kategoriDetail = normalizeKategoriDetail({
      kategori_detail: rawData.kategori_detail || rawData.kategoriDetail || rawData.kat,
      kategori_jarak: rawData.kategori_jarak || rawData.kategori,
      biaya: rawData.biaya,
      tgl_mulai: rawData.tgl_mulai || rawData.mulai,
      tgl_selesai: rawData.tgl_selesai || rawData.selesai,
    });
    const distances = getEventDistances({
      kategori_detail: kategoriDetail,
      kategori_jarak: Array.isArray(rawData.kategori_jarak || rawData.kategori)
        ? ((rawData.kategori_jarak || rawData.kategori) as string[])
        : undefined,
    });
    const { startDate, endDate } = getEventDateBounds({
      kategori_detail: kategoriDetail,
      tgl_mulai: (rawData.tgl_mulai || rawData.mulai || null) as string | Date | null,
      tgl_selesai: (rawData.tgl_selesai || rawData.selesai || null) as string | Date | null,
    });

    // Format biaya array kompatibel
    const formattedBiaya: Array<{ kategori: string; nominal: number }> = [];
    if (kategoriDetail.length > 0) {
      kategoriDetail.forEach((kat) => {
        kat.tk.forEach((t) => {
          formattedBiaya.push({
            kategori: t.n ? `${kat.j} - ${t.n}` : kat.j,
            nominal: Number(t.h) || 0,
          });
        });
      });
    } else if (Array.isArray(rawData.biaya)) {
      formattedBiaya.push(...rawData.biaya);
    } else if (typeof rawData.biaya === "object" && rawData.biaya !== null) {
      Object.entries(rawData.biaya).forEach(([kategori, nominal]) => {
        formattedBiaya.push({
          kategori,
          nominal: Number(nominal) || 0,
        });
      });
    }

    const pendaftaranMode =
      rawData.pendaftaran_mode === "kuota" || rawData.pendaftaranMode === "kuota"
        ? "kuota"
        : "tanggal";

    const rawMulai = rawData.tgl_mulai || rawData.mulai;
    const rawSelesai = rawData.tgl_selesai || rawData.selesai;
    const jamMulai = String(rawData.jam_mulai || rawData.jamMulai || "").trim();
    const jamSelesai = String(rawData.jam_selesai || rawData.jamSelesai || "").trim();

    const resolvedMulai = startDate
      ? startDate.toISOString()
      : rawMulai
      ? resolveEventTimestamp(rawMulai, jamMulai)
      : null;

    const resolvedSelesai = endDate
      ? endDate.toISOString()
      : rawSelesai
      ? resolveEventTimestamp(rawSelesai, jamSelesai)
      : null;

    const payload = {
      judul,
      slug,
      deskripsi: String(rawData.deskripsi || ""),
      poster: String(rawData.poster || ""),
      organizer: String(rawData.organizer || ""),
      jenis: jenisList[0] || String(rawData.jenis_event || rawData.jenis || ""),
      jenis_list: jenisList,
      benefit: Array.isArray(rawData.benefit) ? rawData.benefit : [],
      kontak_whatsapp: String(rawData.kontak_whatsapp || rawData.whatsapp || rawData.wa || ""),
      kontak_instagram: String(rawData.kontak_instagram || rawData.instagram || rawData.ig || ""),
      kontak_sosmed_lain: Array.isArray(rawData.extra_sosmed || rawData.sosmed)
        ? rawData.extra_sosmed || rawData.sosmed
        : [],
      pendaftaran_mode: pendaftaranMode,
      tgl_buka_daftar: rawData.tgl_buka || rawData.tglBuka || rawData.tgl_buka_daftar || rawData.buka || null,
      tgl_tutup_daftar:
        pendaftaranMode === "kuota"
          ? null
          : rawData.tgl_tutup || rawData.tglTutup || rawData.tgl_tutup_daftar || rawData.tutup || null,
      tgl_mulai: resolvedMulai,
      tgl_selesai: resolvedSelesai,
      alamat: String(rawData.alamat || ""),
      link_maps: String(rawData.link_maps || rawData.linkMaps || rawData.maps || ""),
      area: String(rawData.area || ""),
      kecamatan: String(rawData.kecamatan || rawData.kec || ""),
      kabupaten: String(rawData.kabupaten || rawData.kab || ""),
      lat: rawData.lat != null && rawData.lat !== "" ? Number(rawData.lat) : null,
      lng: rawData.lng != null && rawData.lng !== "" ? Number(rawData.lng) : null,
      kategori_jarak: distances,
      kategori_detail: kategoriDetail,
      biaya: formattedBiaya,
      link_daftar: String(rawData.link_daftar || rawData.linkDaftar || rawData.daftar || ""),
      link_guidebook: String(rawData.link_guidebook || rawData.linkGuidebook || rawData.guidebook || ""),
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
      revalidatePublicRoutes([`/event/${slug}`]);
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
      revalidatePublicRoutes([`/event/${slug}`]);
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

    // Admin hanya wajib mengisi Nama Komunitas (PRD3)
    const nama = sanitizeText(rawData.nama);
    if (!nama) {
      return { success: false, error: "Nama Komunitas wajib diisi." };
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

    const jadwalList = normalizeJadwalList(rawData).filter(
      (x) => x.h || x.m || x.k || x.jr || x.pc
    );
    const firstSession = jadwalList[0];
    const jumlahAnggota = normalizeJumlahAnggota(
      rawData.jumlah_anggota ?? rawData.jumlahAnggota ?? rawData.anggota
    );

    const payload = {
      nama,
      slug,
      deskripsi: String(rawData.deskripsi || ""),
      foto: String(rawData.foto || ""),
      logo: String(rawData.logo || ""),
      area: String(rawData.area || ""),
      kecamatan: String(rawData.kecamatan || rawData.kec || ""),
      kabupaten: String(rawData.kabupaten || rawData.kab || ""),
      jumlah_anggota: jumlahAnggota || "0",
      keanggotaan:
        rawData.keanggotaan === "khusus" || rawData.keanggotaan === "Khusus"
          ? "khusus"
          : "umum",
      keanggotaan_ket: String(rawData.keanggotaan_ket || rawData.ket || ""),
      jadwal_list: jadwalList,
      jadwal_hari: firstSession?.h || "",
      jadwal_jam: firstSession ? formatSessionTime(firstSession) : "",
      jadwal_jarak: firstSession ? getSessionDistanceLabel(firstSession) : "",
      jadwal_pace: firstSession ? getSessionPaceLabel(firstSession) : "",
      lokasi_kumpul: firstSession?.k || String(rawData.lokasi_kumpul || rawData.kumpul || ""),
      lokasi_kumpul_maps:
        firstSession?.km || String(rawData.lokasi_kumpul_maps || rawData.kmaps || ""),
      kontak_whatsapp: String(
        rawData.kontak_whatsapp || rawData.whatsapp || rawData.wa || ""
      ),
      kontak_instagram: String(
        rawData.kontak_instagram || rawData.instagram || rawData.ig || ""
      ),
      kontak_email: String(rawData.kontak_email || rawData.email || ""),
      kontak_website: String(rawData.kontak_website || rawData.website || ""),
      kontak_sosmed_lain: Array.isArray(
        rawData.kontak_sosmed_lain || rawData.extra_sosmed || rawData.extraSosmed || rawData.sosmed
      )
        ? rawData.kontak_sosmed_lain ||
          rawData.extra_sosmed ||
          rawData.extraSosmed ||
          rawData.sosmed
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
      revalidatePublicRoutes([`/komunitas/${slug}`]);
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
      revalidatePublicRoutes([`/komunitas/${slug}`]);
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

    // Admin hanya wajib mengisi Nama Tempat (PRD3)
    const nama = sanitizeText(rawData.nama);
    if (!nama) {
      return { success: false, error: "Nama Tempat wajib diisi." };
    }

    const latVal =
      rawData.lat != null && rawData.lat !== ""
        ? Number(rawData.lat)
        : -7.2756;
    const lngVal =
      rawData.lng != null && rawData.lng !== ""
        ? Number(rawData.lng)
        : 112.7378;

    const jamBukaMingguan = normalizeJamMingguan(rawData);
    const keramaianJadwal = normalizeKeramaianJadwal(rawData);
    const parkirList = normalizeParkirList(rawData);
    const firstOpenDay = LOKASI_HARI_7.map((h) => jamBukaMingguan[h]).find(
      (d) => d && !d.x && d.a && d.z
    );
    const currentCrowd =
      getCurrentKeramaian({
        keramaian_jadwal: keramaianJadwal,
        keramaian: String(rawData.keramaian || ""),
      }) || "sedang";
    const firstParkir = parkirList.find((p) => p.av === "Tersedia");

    const payload = {
      nama,
      alamat: String(rawData.alamat || ""),
      link_maps: String(rawData.link_maps || rawData.mapsUrl || rawData.maps || ""),
      area: String(rawData.area || ""),
      kecamatan: String(rawData.kecamatan || rawData.kec || ""),
      kabupaten: String(rawData.kabupaten || rawData.kab || ""),
      lat: latVal,
      lng: lngVal,
      jam_buka_mingguan: jamBukaMingguan,
      keramaian_jadwal: keramaianJadwal,
      parkir_list: parkirList,
      keramaian: currentCrowd,
      jam_buka: firstOpenDay ? firstOpenDay.a.replace(":", ".") : "",
      jam_tutup: firstOpenDay ? firstOpenDay.z.replace(":", ".") : "",
      parkir_tipe: firstParkir?.pt || "Gratis",
      parkir_tarif: firstParkir?.pt === "Berbayar" ? Number(firstParkir.tf) || 0 : 0,
      parkir_stnk: firstParkir ? firstParkir.st === "ya" : false,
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
      revalidatePublicRoutes();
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
      revalidatePublicRoutes();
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
      revalidatePublicRoutes([`/blog/${slug}`]);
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
      revalidatePublicRoutes([`/blog/${slug}`]);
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

    revalidatePublicRoutes();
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

    revalidatePublicRoutes();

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

    revalidatePublicRoutes();

    return { success: true, message: "Pengajuan ditolak berhasil dihapus." };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal menghapus pengajuan.";
    return { success: false, error: msg };
  }
}

// -----------------------------------------------------------------------------
// 14. SIMPAN HEADER CAROUSEL PER HALAMAN PUBLIK (Menu Header Admin)
// Menyimpan ulang daftar slide halaman terkait ke public.header_slides.
// -----------------------------------------------------------------------------
export interface AdminHeaderSlideInput {
  poster?: string;
  judul?: string;
  deskripsi?: string;
  tombol_teks?: string;
  tombol_tautan?: string;
  latar_mode?: "warna" | "gambar";
  latar_gambar?: string;
}

function sanitizeHeaderUrl(raw: unknown, allowRelativeHash = false): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (s.startsWith("https://")) return s;
  if (allowRelativeHash && (s.startsWith("/") || s.startsWith("#"))) return s;
  return "";
}

const VALID_HEADER_PAGES: HeaderPageKey[] = [
  "beranda",
  "event",
  "komunitas",
  "tempat-lari",
  "blog",
];

export async function saveAdminHeaderSlides(
  halaman: HeaderPageKey,
  slides: AdminHeaderSlideInput[]
): Promise<{
  success: boolean;
  error?: string;
  message?: string;
  slides?: Array<{
    id: number;
    halaman: HeaderPageKey;
    urutan: number;
    poster: string;
    judul: string;
    deskripsi: string;
    tombol_teks: string;
    tombol_tautan: string;
    latar_mode: "warna" | "gambar";
    latar_gambar: string;
  }>;
}> {
  try {
    if (!VALID_HEADER_PAGES.includes(halaman)) {
      return { success: false, error: "Halaman header tidak valid." };
    }

    const { supabase } = await getVerifiedAdmin();

    const safeList = Array.isArray(slides) ? slides : [];
    for (let i = 0; i < safeList.length; i += 1) {
      const item = safeList[i] || {};
      const linkVal = String(item.tombol_tautan || "").trim();
      if (
        linkVal &&
        !linkVal.startsWith("/") &&
        !linkVal.startsWith("#") &&
        !linkVal.startsWith("https://")
      ) {
        return {
          success: false,
          error: `Slide ${i + 1}: Tautan tombol harus berupa rute (/...) atau link berawalan https://`,
        };
      }
      const posterVal = String(item.poster || "").trim();
      if (
        posterVal &&
        !posterVal.startsWith("https://") &&
        !posterVal.startsWith("/")
      ) {
        return {
          success: false,
          error: `Slide ${i + 1}: Poster harus berupa gambar yang valid.`,
        };
      }
      const bgVal = String(item.latar_gambar || "").trim();
      if (
        item.latar_mode === "gambar" &&
        bgVal &&
        !bgVal.startsWith("https://") &&
        !bgVal.startsWith("/")
      ) {
        return {
          success: false,
          error: `Slide ${i + 1}: Gambar latar tidak valid.`,
        };
      }
    }

    const rowsToInsert = safeList.map((item, idx) => {
      const mode: "warna" | "gambar" =
        item.latar_mode === "gambar" ? "gambar" : "warna";
      const latarGambar =
        mode === "gambar" ? sanitizeHeaderUrl(item.latar_gambar, true) : "";
      return {
        halaman,
        urutan: idx + 1,
        poster: sanitizeHeaderUrl(item.poster, true),
        judul: sanitizeText(String(item.judul || "")),
        deskripsi: sanitizeText(String(item.deskripsi || "")),
        tombol_teks: sanitizeText(String(item.tombol_teks || "")),
        tombol_tautan: sanitizeHeaderUrl(item.tombol_tautan, true),
        latar_mode: mode,
        latar_gambar: latarGambar,
      };
    });

    const { error: delErr } = await supabase
      .from("header_slides")
      .delete()
      .eq("halaman", halaman);

    if (delErr) throw delErr;

    let insertedRows: Array<Record<string, unknown>> = [];
    if (rowsToInsert.length > 0) {
      const { data: inserted, error: insErr } = await supabase
        .from("header_slides")
        .insert(rowsToInsert)
        .select(
          "id, halaman, urutan, poster, judul, deskripsi, tombol_teks, tombol_tautan, latar_mode, latar_gambar"
        );

      if (insErr) throw insErr;
      insertedRows = inserted || [];
    }

    revalidatePublicRoutes();

    return {
      success: true,
      message: "Header berhasil disimpan.",
      slides: insertedRows.map((r) => ({
        id: Number(r.id),
        halaman: r.halaman as HeaderPageKey,
        urutan: Number(r.urutan) || 1,
        poster: String(r.poster || ""),
        judul: String(r.judul || ""),
        deskripsi: String(r.deskripsi || ""),
        tombol_teks: String(r.tombol_teks || ""),
        tombol_tautan: String(r.tombol_tautan || ""),
        latar_mode: r.latar_mode === "gambar" ? "gambar" : "warna",
        latar_gambar: String(r.latar_gambar || ""),
      })),
    };
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : "Gagal menyimpan pengaturan header.";
    return { success: false, error: msg };
  }
}
