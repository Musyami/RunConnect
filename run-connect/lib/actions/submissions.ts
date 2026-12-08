"use server";

// lib/actions/submissions.ts
// Server Actions untuk pengajuan Event, Komunitas, dan Lokasi Lari ke tabel submissions
// Menerapkan aturan keamanan PRD2 + revisi struktur Event & pesan error spesifik PRD3.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { sanitizeText, isValidHttpsUrl, isOptionalHttpsUrl } from "@/lib/validations";
import {
  getEventDateBounds,
  getEventDistances,
  normalizeJenisList,
  normalizeKategoriDetail,
} from "@/lib/event-utils";
import {
  HARI_7,
  formatKomunitasScheduleSummary,
  formatSessionTime,
  getSessionDistanceLabel,
  getSessionPaceLabel,
  isValidJumlahAnggota,
  normalizeJadwalList,
  normalizeJumlahAnggota,
} from "@/lib/komunitas-utils";
import {
  getCurrentKeramaian,
  normalizeJamMingguan,
  normalizeKeramaianJadwal,
  normalizeParkirList,
} from "@/lib/tempat-lari-utils";
import type { EventKategoriDetail } from "@/data/events";
import type { KomunitasJadwalSession } from "@/data/komunitas";
import type {
  TempatJamMingguan,
  TempatKeramaianItem,
  TempatParkirItem,
} from "@/data/tempat-lari";

export type SubmissionJenis = "event" | "komunitas" | "lokasi";

export interface CreateSubmissionResult {
  success: boolean;
  id?: number;
  error?: string;
  fieldErrors?: Record<string, string>;
}

// Helper periksa rate limit (maks 5 pengajuan dalam 1 jam terakhir)
async function checkSubmissionRateLimit(
  supabase: ReturnType<typeof createClient> extends Promise<infer T> ? T : never,
  userId: string
): Promise<boolean> {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error } = await supabase
    .from("submissions")
    .select("id", { count: "exact", head: true })
    .eq("pengaju_id", userId)
    .gte("dibuat_pada", oneHourAgo);

  if (error) {
    console.error("Gagal memeriksa rate limit:", error);
    return false;
  }

  return (count || 0) < 5;
}

// Sinkronkan jenis event baru buatan mitra ke tabel event_jenis agar tersedia untuk event lain
async function syncCustomEventJenis(
  supabase: ReturnType<typeof createClient> extends Promise<infer T> ? T : never,
  jenisList: string[],
  userId: string
) {
  for (const raw of jenisList) {
    const nama = sanitizeText(raw);
    if (!nama || nama.length < 2) continue;
    const { data: existing } = await supabase
      .from("event_jenis")
      .select("id")
      .ilike("nama", nama)
      .maybeSingle();
    if (!existing) {
      await supabase
        .from("event_jenis")
        .insert({ nama, dibuat_oleh: userId });
    }
  }
}

// Sanitasi daftar kategori + tiket event sesuai struktur PRD3
function sanitizeKategoriDetail(rawInput: unknown): EventKategoriDetail[] {
  const normalized = normalizeKategoriDetail({ kategori_detail: rawInput });
  return normalized
    .map((k) => {
      const jm = k.jm === "jam" || k.jm === "durasi" ? k.jm : "";
      const dun = k.dun === "jam" ? "jam" : "menit";
      return {
        j: sanitizeText(k.j),
        ds: sanitizeText(k.ds),
        js: sanitizeText(k.js),
        de: sanitizeText(k.de),
        jm,
        je: jm === "jam" ? sanitizeText(k.je) : "",
        du: jm === "durasi" ? sanitizeText(String(k.du ?? "")) : "",
        dun,
        tk: (Array.isArray(k.tk) ? k.tk : []).map((t) => {
          const cleanH =
            t.h === "" || t.h === null || t.h === undefined
              ? ""
              : Math.max(0, Number(t.h) || 0);
          const cleanP =
            t.p === "" || t.p === null || t.p === undefined
              ? ""
              : String(Math.max(1, Number(t.p) || 1));
          return {
            n: sanitizeText(t.n),
            h: cleanH,
            p: cleanP,
            hb: Boolean(t.hb),
          };
        }),
      } satisfies EventKategoriDetail;
    })
    .filter(
      (k) =>
        k.j ||
        k.ds ||
        k.js ||
        k.de ||
        k.tk.some((t) => t.n || t.h !== "")
    );
}

// Validasi dan normalisasi payload Event untuk Mitra (create & update)
function validateAndNormalizeEventSubmission(rawData: Record<string, unknown>): {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cleanData: Record<string, any>;
  fieldErrors: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};

  const judul = sanitizeText(rawData.judul);
  const deskripsi = sanitizeText(rawData.deskripsi);
  const organizer = sanitizeText(rawData.organizer);
  const poster = sanitizeText(rawData.poster);
  const benefit = Array.isArray(rawData.benefit)
    ? rawData.benefit.map(sanitizeText).filter(Boolean)
    : [];
  const whatsapp = sanitizeText(rawData.whatsapp || rawData.kontak_whatsapp || rawData.wa);
  const instagram = sanitizeText(rawData.instagram || rawData.kontak_instagram || rawData.ig);

  const rawExtraSosmed = Array.isArray(rawData.extra_sosmed)
    ? rawData.extra_sosmed
    : Array.isArray(rawData.sosmed)
    ? rawData.sosmed
    : [];
  const extraSosmed = rawExtraSosmed
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const obj = item as Record<string, unknown>;
      const name = sanitizeText(obj.name || obj.nama);
      const link = sanitizeText(obj.link || obj.url);
      if (!name && !link) return null;
      return { name, link };
    })
    .filter(Boolean) as Array<{ name: string; link: string }>;

  const pendaftaranMode =
    rawData.pendaftaran_mode === "kuota" || rawData.pendaftaranMode === "kuota"
      ? "kuota"
      : "tanggal";
  const tglBuka = sanitizeText(rawData.tgl_buka || rawData.tglBuka || rawData.tgl_buka_daftar) || null;
  const tglTutup =
    pendaftaranMode === "kuota"
      ? null
      : sanitizeText(rawData.tgl_tutup || rawData.tglTutup || rawData.tgl_tutup_daftar) || null;

  const alamat = sanitizeText(rawData.alamat);
  const linkMaps = sanitizeText(rawData.linkMaps || rawData.link_maps || rawData.maps);
  const area = sanitizeText(rawData.area);
  const kecamatan = sanitizeText(rawData.kecamatan || rawData.kec);
  const kabupaten = sanitizeText(rawData.kabupaten || rawData.kab);
  const linkDaftar = sanitizeText(rawData.linkDaftar || rawData.link_daftar || rawData.daftar);
  const linkGuidebook = sanitizeText(rawData.linkGuidebook || rawData.link_guidebook || rawData.guidebook);

  const rawJenis = normalizeJenisList({
    jenis_list: rawData.jenis_list || rawData.jenisList,
    jenis_event: rawData.jenis_event || rawData.jenisEvent,
    jenis: rawData.jenis,
  })
    .map(sanitizeText)
    .filter(Boolean);
  const jenisList = Array.from(new Set(rawJenis));

  const kategoriDetail = sanitizeKategoriDetail(
    rawData.kategori_detail || rawData.kategoriDetail || rawData.kat || rawData
  );

  // Validasi per kolom dengan pesan yang menyebut kolom bermasalah
  if (!judul || judul.length < 3) {
    fieldErrors.judul = "Judul Event wajib diisi (minimal 3 karakter).";
  }
  if (!deskripsi || deskripsi.length < 10) {
    fieldErrors.deskripsi = "Deskripsi Event wajib diisi (minimal 10 karakter).";
  }
  if (!organizer) {
    fieldErrors.organizer = "Nama Organizer wajib diisi.";
  }
  if (!poster) {
    fieldErrors.poster = "Gambar Poster wajib diunggah.";
  }
  if (benefit.length === 0) {
    fieldErrors.benefit = "Fasilitas dan Benefit wajib diisi, minimal satu.";
  }
  if (!whatsapp || !isValidHttpsUrl(whatsapp)) {
    fieldErrors.whatsapp = "WhatsApp (link) wajib diisi dan berawalan https://.";
  }
  if (!instagram || !isValidHttpsUrl(instagram)) {
    fieldErrors.instagram = "Instagram (link) wajib diisi dan berawalan https://.";
  }
  if (extraSosmed.some((s) => !s.name || !isValidHttpsUrl(s.link))) {
    fieldErrors.extra_sosmed =
      "Media Sosial Lain: setiap item wajib punya nama dan tautan https://.";
  }
  if (pendaftaranMode === "tanggal" && !tglTutup) {
    fieldErrors.pendaftaran =
      'Pendaftaran: isi tanggal penutupan atau pilih "Sampai kuota habis".';
  }
  if (!alamat) {
    fieldErrors.alamat = "Alamat Lengkap wajib diisi.";
  }
  if (!isValidHttpsUrl(linkMaps)) {
    fieldErrors.linkMaps = "Link Google Maps wajib diisi dan berawalan https://.";
  }
  if (!area) {
    fieldErrors.area = "Area wajib dipilih.";
  }
  if (!kecamatan && !kabupaten) {
    fieldErrors.wilayah =
      "Wilayah (kecamatan dan/atau kabupaten/kota) wajib diisi.";
  }
  if (jenisList.length === 0) {
    fieldErrors.jenis_list = "Jenis Event wajib dipilih, minimal satu.";
  }
  if (kategoriDetail.length === 0) {
    fieldErrors.kategori_detail =
      "Kategori Jarak wajib diisi, minimal satu kategori beserta jaraknya.";
  } else if (kategoriDetail.some((k) => !k.j.trim())) {
    fieldErrors.kategori_detail = "Kategori Jarak: isi jarak untuk setiap kategori.";
  } else if (
    kategoriDetail.some(
      (k) =>
        !k.tk.some(
          (t) =>
            t.n.trim() &&
            t.h !== "" &&
            !Number.isNaN(Number(t.h)) &&
            Number(t.h) >= 0
        )
    )
  ) {
    fieldErrors.kategori_detail =
      "Tiket wajib diisi: setiap kategori perlu minimal satu tiket dengan nama dan harga (isi 0 jika gratis).";
  }
  if (!isValidHttpsUrl(linkDaftar)) {
    fieldErrors.linkDaftar = "Link Pendaftaran wajib diisi dan berawalan https://.";
  }
  if (linkGuidebook && !isOptionalHttpsUrl(linkGuidebook)) {
    fieldErrors.linkGuidebook =
      "Link Guidebook / Ketentuan wajib berawalan https://.";
  }

  // Hitung kolom turunan agar kompatibel dengan pembacaan lama/dashboard
  const distances = getEventDistances({ kategori_detail: kategoriDetail });
  const { startDate, endDate } = getEventDateBounds({
    kategori_detail: kategoriDetail,
  });

  const flatBiaya: Record<string, number> = {};
  for (const kat of kategoriDetail) {
    const validPrices = kat.tk
      .filter((t) => t.h !== "" && !Number.isNaN(Number(t.h)))
      .map((t) => Number(t.h));
    if (validPrices.length > 0 && kat.j) {
      flatBiaya[kat.j] = Math.min(...validPrices);
    }
  }

  const cleanData = {
    judul,
    deskripsi,
    organizer,
    poster,
    benefit,
    kontak_whatsapp: whatsapp,
    kontak_instagram: instagram,
    extra_sosmed: extraSosmed,
    pendaftaran_mode: pendaftaranMode,
    tgl_buka: tglBuka,
    tgl_tutup: tglTutup,
    tgl_mulai: startDate ? startDate.toISOString() : null,
    tgl_selesai: endDate ? endDate.toISOString() : null,
    alamat,
    link_maps: linkMaps,
    area,
    kecamatan,
    kabupaten: kabupaten || "Kota Surabaya",
    jenis_event: jenisList[0] || "Fun Run",
    jenis_list: jenisList,
    kategori_jarak: distances,
    kategori_detail: kategoriDetail,
    biaya: flatBiaya,
    link_daftar: linkDaftar,
    link_guidebook: linkGuidebook,
  };

  return { cleanData, fieldErrors };
}

// Sanitasi jadwal latihan komunitas per hari/sesi
function sanitizeJadwalList(rawData: Record<string, unknown>): KomunitasJadwalSession[] {
  return normalizeJadwalList(rawData)
    .map((s) => {
      const sf = Boolean(s.sf);
      const jf = Boolean(s.jf);
      const pf = Boolean(s.pf);
      return {
        h: sanitizeText(s.h),
        m: sanitizeText(s.m),
        s: sf ? "" : sanitizeText(s.s),
        sf,
        jr: jf ? "" : sanitizeText(s.jr).replace(/\s*km$/i, ""),
        jf,
        pc: pf ? "" : sanitizeText(s.pc).replace(/\/km$/i, ""),
        pf,
        k: sanitizeText(s.k),
        km: sanitizeText(s.km),
      } satisfies KomunitasJadwalSession;
    })
    .filter((x) => x.h || x.m || x.k || x.jr || x.pc);
}

// Validasi & normalisasi payload Komunitas (create & update)
function validateAndNormalizeKomunitasSubmission(rawData: Record<string, unknown>): {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cleanData: Record<string, any>;
  fieldErrors: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};

  const nama = sanitizeText(rawData.nama);
  const deskripsi = sanitizeText(rawData.deskripsi);
  const foto = sanitizeText(rawData.foto);
  const logo = sanitizeText(rawData.logo);
  const area = sanitizeText(rawData.area);
  const kecamatan = sanitizeText(rawData.kecamatan || rawData.kec);
  const kabupaten = sanitizeText(rawData.kabupaten || rawData.kab);
  const jumlahAnggota = normalizeJumlahAnggota(
    rawData.jumlahAnggota ?? rawData.jumlah_anggota ?? rawData.anggota
  );
  const rawKeanggotaan = sanitizeText(rawData.keanggotaan);
  const keanggotaan =
    rawKeanggotaan.toLowerCase() === "khusus"
      ? "khusus"
      : rawKeanggotaan
      ? "umum"
      : "";
  const keanggotaanKet = sanitizeText(
    rawData.keanggotaanKet || rawData.keanggotaan_ket || rawData.ket
  );

  const jadwalList = sanitizeJadwalList(rawData);

  const whatsapp = sanitizeText(
    rawData.whatsapp || rawData.kontak_whatsapp || rawData.wa
  );
  const instagram = sanitizeText(
    rawData.instagram || rawData.kontak_instagram || rawData.ig
  );
  const email = sanitizeText(rawData.email || rawData.kontak_email);
  const website = sanitizeText(rawData.website || rawData.kontak_website);

  const rawExtraSosmed = Array.isArray(rawData.extraSosmed)
    ? rawData.extraSosmed
    : Array.isArray(rawData.extra_sosmed)
    ? rawData.extra_sosmed
    : Array.isArray(rawData.sosmed)
    ? rawData.sosmed
    : [];
  const extraSosmed = rawExtraSosmed
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const obj = item as Record<string, unknown>;
      const name = sanitizeText(obj.name || obj.nama);
      const link = sanitizeText(obj.link || obj.url);
      if (!name && !link) return null;
      return { name, link };
    })
    .filter(Boolean) as Array<{ name: string; link: string }>;

  if (!nama || nama.length < 3) {
    fieldErrors.nama = "Nama Komunitas wajib diisi (minimal 3 karakter).";
  }
  if (!deskripsi || deskripsi.length < 10) {
    fieldErrors.deskripsi =
      "Deskripsi Komunitas wajib diisi (minimal 10 karakter).";
  }
  if (!foto) {
    fieldErrors.foto = "Foto Komunitas (foto bersama) wajib diunggah.";
  }
  if (!area) {
    fieldErrors.area = "Area wajib dipilih.";
  }
  if (!kecamatan && !kabupaten) {
    fieldErrors.wilayah =
      "Wilayah (kecamatan dan/atau kabupaten/kota) wajib diisi.";
  }
  if (!jumlahAnggota) {
    fieldErrors.jumlah_anggota = "Jumlah Anggota wajib diisi.";
  } else if (!isValidJumlahAnggota(jumlahAnggota)) {
    fieldErrors.jumlah_anggota =
      "Jumlah Anggota harus berupa angka, boleh diakhiri tanda +, misalnya 1000+.";
  }
  if (!keanggotaan) {
    fieldErrors.keanggotaan = "Keanggotaan wajib dipilih.";
  }

  if (jadwalList.length === 0 || jadwalList.some((j) => !j.h || !j.m)) {
    fieldErrors.jadwal_list =
      "Jadwal Latihan wajib diisi: setiap jadwal perlu hari dan jam mulai.";
  } else if (jadwalList.some((j) => !j.k)) {
    fieldErrors.jadwal_list =
      "Jadwal Latihan: lokasi kumpul wajib diisi di setiap jadwal.";
  } else if (
    jadwalList.some((j) => (!j.jf && j.jr === "") || (!j.pf && !j.pc))
  ) {
    fieldErrors.jadwal_list =
      "Jadwal Latihan: isi jarak dan pace, atau centang Fleksibel, di setiap jadwal.";
  } else if (jadwalList.some((j) => j.km && !isOptionalHttpsUrl(j.km))) {
    fieldErrors.jadwal_list =
      "Jadwal Latihan: link Google Maps lokasi kumpul wajib berawalan https://.";
  }

  if (!whatsapp || !isValidHttpsUrl(whatsapp)) {
    fieldErrors.whatsapp =
      "WhatsApp (link) wajib diisi dan berawalan https://.";
  }
  if (!instagram || !isValidHttpsUrl(instagram)) {
    fieldErrors.instagram =
      "Instagram (link) wajib diisi dan berawalan https://.";
  }
  if (website && !isOptionalHttpsUrl(website)) {
    fieldErrors.website = "Website wajib berawalan https://.";
  }
  if (extraSosmed.some((s) => !s.name || !isValidHttpsUrl(s.link))) {
    fieldErrors.extra_sosmed =
      "Media Sosial Lain: setiap item wajib punya nama dan tautan https://.";
  }

  const firstSession = jadwalList[0];
  const cleanData = {
    nama,
    deskripsi,
    foto,
    logo,
    area,
    kecamatan,
    kabupaten: kabupaten || "Kota Surabaya",
    jumlah_anggota: jumlahAnggota,
    keanggotaan: keanggotaan || "umum",
    keanggotaan_ket: keanggotaanKet,
    jadwal_list: jadwalList,
    jadwal_hari: firstSession?.h || "Fleksibel",
    jadwal_jam: firstSession ? formatSessionTime(firstSession) : "Fleksibel",
    jadwal_jarak: firstSession
      ? getSessionDistanceLabel(firstSession) || "Fleksibel"
      : "Fleksibel",
    jadwal_pace: firstSession
      ? getSessionPaceLabel(firstSession) || "Fleksibel"
      : "Fleksibel",
    jadwal_ringkasan: formatKomunitasScheduleSummary(jadwalList),
    lokasi_kumpul: firstSession?.k || "",
    lokasi_kumpul_maps: firstSession?.km || "",
    kontak_whatsapp: whatsapp,
    kontak_instagram: instagram,
    kontak_email: email,
    kontak_website: website,
    extra_sosmed: extraSosmed,
  };

  return { cleanData, fieldErrors };
}

// Validasi & normalisasi payload Tempat Lari (create & update)
function validateAndNormalizeLokasiSubmission(rawData: Record<string, unknown>): {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cleanData: Record<string, any>;
  fieldErrors: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};

  const nama = sanitizeText(rawData.nama);
  const alamat = sanitizeText(rawData.alamat);
  const linkMaps = sanitizeText(
    rawData.linkMaps || rawData.mapsUrl || rawData.link_maps || rawData.maps
  );
  const foto = sanitizeText(rawData.foto);
  const area = sanitizeText(rawData.area);
  const kecamatan = sanitizeText(rawData.kecamatan || rawData.kec);
  const kabupaten = sanitizeText(rawData.kabupaten || rawData.kab);
  const fasilitas = Array.isArray(rawData.fasilitas)
    ? rawData.fasilitas.map(sanitizeText).filter(Boolean)
    : [];
  const catatan = sanitizeText(rawData.catatan);

  const jamBukaMingguan: TempatJamMingguan = normalizeJamMingguan(rawData);
  const keramaianJadwal: TempatKeramaianItem[] = normalizeKeramaianJadwal(rawData).map(
    (item) => ({
      w: sanitizeText(item.w),
      k: item.k,
    })
  );
  const parkirList: TempatParkirItem[] = normalizeParkirList(rawData).map((p) => ({
    n: sanitizeText(p.n),
    av: p.av,
    pt: p.pt,
    tf: sanitizeText(p.tf),
    st: p.st,
  }));

  if (!nama || nama.length < 3) {
    fieldErrors.nama = "Nama Tempat wajib diisi (minimal 3 karakter).";
  }
  if (!alamat || alamat.length < 5) {
    fieldErrors.alamat = "Alamat Lengkap wajib diisi (minimal 5 karakter).";
  }
  if (!isValidHttpsUrl(linkMaps)) {
    fieldErrors.link_maps =
      "Link Google Maps wajib diisi dan berawalan https://.";
  }
  if (!foto) {
    fieldErrors.foto = "Foto Tempat wajib diunggah.";
  }

  const badDays = HARI_7.filter((h) => {
    const d = jamBukaMingguan[h];
    return !d || (!d.x && (!d.a || !d.z));
  });
  if (badDays.length > 0) {
    fieldErrors.jam_buka_mingguan =
      "Hari dan Jam Buka: isi jam buka dan jam tutup, atau centang Tutup, untuk " +
      badDays.join(", ") +
      ".";
  }

  if (keramaianJadwal.length === 0) {
    fieldErrors.keramaian_jadwal =
      "Tingkat Keramaian wajib diisi, minimal satu waktu beserta tingkatnya.";
  }

  if (!area) {
    fieldErrors.area = "Area wajib dipilih.";
  }
  if (!kecamatan && !kabupaten) {
    fieldErrors.wilayah =
      "Wilayah (kecamatan dan/atau kabupaten/kota) wajib diisi.";
  }

  for (const p of parkirList) {
    if (!p.n) {
      fieldErrors.parkir_list = "Parkir: isi jenis kendaraan yang ditambahkan.";
      break;
    }
    if (!p.av) {
      fieldErrors.parkir_list = `Parkir ${p.n}: pilih Tersedia atau Tidak tersedia.`;
      break;
    }
    if (p.av === "Tersedia") {
      if (!p.pt) {
        fieldErrors.parkir_list = `Parkir ${p.n}: pilih Gratis atau Berbayar.`;
        break;
      }
      if (p.pt === "Berbayar" && p.tf === "") {
        fieldErrors.parkir_list = `Parkir ${p.n}: isi tarif karena berbayar.`;
        break;
      }
      if (!p.st) {
        fieldErrors.parkir_list = `Parkir ${p.n}: pilih perlu STNK atau tidak.`;
        break;
      }
    }
  }

  if (fasilitas.length === 0) {
    fieldErrors.fasilitas = "Fasilitas wajib diisi, minimal satu.";
  }

  // Ringkas kolom kompatibilitas dari struktur baru
  const firstOpenDay = HARI_7.map((h) => jamBukaMingguan[h]).find(
    (d) => d && !d.x && d.a && d.z
  );
  const currentCrowd =
    getCurrentKeramaian({ keramaian_jadwal: keramaianJadwal }) ||
    (keramaianJadwal[0]?.k?.toLowerCase() as "sepi" | "sedang" | "ramai") ||
    "sedang";
  const firstParkir = parkirList.find((p) => p.av === "Tersedia");

  const cleanData = {
    nama,
    alamat,
    link_maps: linkMaps,
    foto,
    jam_buka_mingguan: jamBukaMingguan,
    keramaian_jadwal: keramaianJadwal,
    parkir_list: parkirList,
    jam_buka: firstOpenDay ? firstOpenDay.a.replace(":", ".") : "",
    jam_tutup: firstOpenDay ? firstOpenDay.z.replace(":", ".") : "",
    keramaian: currentCrowd,
    area,
    kecamatan,
    kabupaten: kabupaten || "Kota Surabaya",
    parkir_tipe: firstParkir?.pt || "Gratis",
    parkir_tarif: firstParkir?.pt === "Berbayar" ? Number(firstParkir.tf) || 0 : 0,
    parkir_stnk: firstParkir ? firstParkir.st === "ya" : false,
    fasilitas,
    catatan,
  };

  return { cleanData, fieldErrors };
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
  let cleanData: Record<string, any> = {};

  if (jenis === "event") {
    const result = validateAndNormalizeEventSubmission(rawData);
    if (Object.keys(result.fieldErrors).length > 0) {
      return {
        success: false,
        error: Object.values(result.fieldErrors)[0],
        fieldErrors: result.fieldErrors,
      };
    }
    cleanData = result.cleanData;
    await syncCustomEventJenis(supabase, cleanData.jenis_list, user.id);
  } else if (jenis === "komunitas") {
    const result = validateAndNormalizeKomunitasSubmission(rawData);
    if (Object.keys(result.fieldErrors).length > 0) {
      return {
        success: false,
        error: Object.values(result.fieldErrors)[0],
        fieldErrors: result.fieldErrors,
      };
    }
    cleanData = result.cleanData;
  } else if (jenis === "lokasi") {
    const result = validateAndNormalizeLokasiSubmission(rawData);
    if (Object.keys(result.fieldErrors).length > 0) {
      return {
        success: false,
        error: Object.values(result.fieldErrors)[0],
        fieldErrors: result.fieldErrors,
      };
    }
    cleanData = result.cleanData;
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

  revalidatePath("/mitra");
  revalidatePath("/mitra/submission");
  revalidatePath("/akun");
  revalidatePath("/akun/submission");
  revalidatePath("/admin");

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
    .select("id, pengaju_id, status, jenis, data")
    .eq("id", id)
    .single();

  if (fetchErr || !existing) {
    return { success: false, error: "Data pengajuan tidak ditemukan." };
  }

  if (existing.pengaju_id !== user.id) {
    return { success: false, error: "Anda tidak berhak mengubah pengajuan ini." };
  }

  if (existing.status === "dipublikasikan") {
    return {
      success: false,
      error: "Pengajuan yang sudah dipublikasikan tidak dapat diubah dari sini.",
    };
  }

  // Gabungkan data lama dengan perubahan baru agar kolom yang tidak diubah tetap utuh
  const prevData =
    existing.data && typeof existing.data === "object"
      ? (existing.data as Record<string, unknown>)
      : {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let dataToSave: Record<string, any> = { ...prevData, ...rawData };

  if (existing.jenis === "event") {
    const result = validateAndNormalizeEventSubmission(dataToSave);
    if (Object.keys(result.fieldErrors).length > 0) {
      return {
        success: false,
        error: Object.values(result.fieldErrors)[0],
        fieldErrors: result.fieldErrors,
      };
    }
    dataToSave = result.cleanData;
    await syncCustomEventJenis(supabase, dataToSave.jenis_list, user.id);
  } else if (existing.jenis === "komunitas") {
    const result = validateAndNormalizeKomunitasSubmission(dataToSave);
    if (Object.keys(result.fieldErrors).length > 0) {
      return {
        success: false,
        error: Object.values(result.fieldErrors)[0],
        fieldErrors: result.fieldErrors,
      };
    }
    dataToSave = result.cleanData;
  } else if (existing.jenis === "lokasi") {
    const result = validateAndNormalizeLokasiSubmission(dataToSave);
    if (Object.keys(result.fieldErrors).length > 0) {
      return {
        success: false,
        error: Object.values(result.fieldErrors)[0],
        fieldErrors: result.fieldErrors,
      };
    }
    dataToSave = result.cleanData;
  }

  // Lakukan pembaruan data dan kembalikan status ke 'menunggu_review'
  const { error: updateErr } = await supabase
    .from("submissions")
    .update({
      data: dataToSave,
      status: "menunggu_review",
      alasan_penolakan: "",
      diperbarui_pada: new Date().toISOString(),
    })
    .eq("id", id);

  if (updateErr) {
    console.error("Gagal memperbarui submission:", updateErr);
    return {
      success: false,
      error: "Gagal memperbarui pengajuan: " + updateErr.message,
    };
  }

  revalidatePath("/mitra");
  revalidatePath("/mitra/submission");
  revalidatePath("/akun");
  revalidatePath("/akun/submission");
  revalidatePath("/admin");

  return { success: true, id };
}
