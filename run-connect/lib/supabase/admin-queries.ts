// lib/supabase/admin-queries.ts
// Kumpulan fungsi query database Supabase untuk Dashboard Admin Run Connect

import { createClient } from "@/lib/supabase/server";
import type { HeaderPageKey } from "@/data/banners";
import type { EventKategoriDetail } from "@/data/events";
import type { KomunitasJadwalSession } from "@/data/komunitas";
import type {
  TempatJamMingguan,
  TempatKeramaianItem,
  TempatParkirItem,
} from "@/data/tempat-lari";
import { STANDARD_EVENT_JENIS, normalizeJenisList, normalizeKategoriDetail } from "@/lib/event-utils";
import { normalizeJadwalList, normalizeJumlahAnggota } from "@/lib/komunitas-utils";
import {
  normalizeJamMingguan,
  normalizeKeramaianJadwal,
  normalizeParkirList,
} from "@/lib/tempat-lari-utils";

export interface AdminSubmissionItem {
  id: number;
  jenis: "event" | "komunitas" | "lokasi";
  data: Record<string, unknown>;
  pengaju_id: string;
  pengaju_nama: string;
  pengaju_email: string;
  pengaju_is_admin: boolean;
  status: "menunggu_review" | "dipublikasikan" | "ditolak";
  alasan_penolakan: string;
  ditinjau_oleh: string | null;
  ditinjau_pada: string | null;
  dibuat_pada: string;
}

export interface BlockedUserItem {
  id: string;
  nama: string;
  email: string;
  dibuat_pada: string;
  diperbarui_pada: string;
}

export interface AdminEventItem {
  id: number;
  judul: string;
  slug: string;
  deskripsi: string;
  poster: string;
  organizer: string;
  jenis: string;
  jenis_list: string[];
  benefit: string[];
  kontak_whatsapp: string;
  kontak_instagram: string;
  kontak_sosmed_lain: unknown[];
  pendaftaran_mode: "tanggal" | "kuota";
  tgl_buka_daftar: string | null;
  tgl_tutup_daftar: string | null;
  tgl_mulai: string;
  tgl_selesai: string | null;
  alamat: string;
  link_maps: string;
  area: string;
  kecamatan: string;
  kabupaten: string;
  lat: number | null;
  lng: number | null;
  kategori_jarak: string[];
  kategori_detail: EventKategoriDetail[];
  biaya: unknown[];
  link_daftar: string;
  link_guidebook: string;
  status: string;
  dibuat_pada: string;
}

export interface AdminKomunitasItem {
  id: number;
  nama: string;
  slug: string;
  deskripsi: string;
  foto: string;
  logo: string;
  area: string;
  kecamatan: string;
  kabupaten: string;
  jumlah_anggota: string;
  keanggotaan: string;
  keanggotaan_ket: string;
  jadwal_hari: string;
  jadwal_jam: string;
  jadwal_jarak: string;
  jadwal_pace: string;
  jadwal_list: KomunitasJadwalSession[];
  lokasi_kumpul: string;
  lokasi_kumpul_maps: string;
  kontak_whatsapp: string;
  kontak_instagram: string;
  kontak_email: string;
  kontak_website: string;
  kontak_sosmed_lain: unknown[];
  status: string;
  dibuat_pada: string;
}

export interface AdminTempatLariItem {
  id: number;
  nama: string;
  alamat: string;
  link_maps: string;
  area: string;
  kecamatan: string;
  kabupaten: string;
  lat: number;
  lng: number;
  keramaian: string;
  jam_buka: string;
  jam_tutup: string;
  parkir_tipe: string;
  parkir_tarif: number;
  parkir_stnk: boolean;
  jam_buka_mingguan: TempatJamMingguan;
  keramaian_jadwal: TempatKeramaianItem[];
  parkir_list: TempatParkirItem[];
  fasilitas: string[];
  catatan: string;
  foto: string;
  status: string;
  dibuat_pada: string;
}

export interface AdminBlogPostItem {
  id: number;
  judul: string;
  slug: string;
  kategori: string;
  gambar_sampul: string;
  ringkasan: string;
  isi: string;
  perkiraan_baca: number;
  tanggal_terbit: string;
  status: string;
  dibuat_pada: string;
}

export interface AdminUsulanItem {
  id: number;
  jenis: string;
  subjek: string;
  objek_dimaksud: string;
  isi: string;
  bukti: string;
  bagian: string[];
  pengaju_id: string | null;
  pengaju_nama: string;
  pengaju_email: string;
  pengaju_is_admin: boolean;
  status: string;
  dibuat_pada: string;
  diselesaikan_pada: string | null;
}

export interface AnalyticsMetricBucket {
  web: number;
  ev: number;
  km: number;
  tl: number;
  fl: number;
  kb: number;
}

export interface AdminAnalyticsData {
  daily: Record<string, AnalyticsMetricBucket>;
  monthly: Record<string, AnalyticsMetricBucket>;
  earliestDate: string | null;
  todayWib: string;
}

export interface AdminHeaderSlideItem {
  id?: number;
  halaman: HeaderPageKey;
  urutan: number;
  poster: string;
  judul: string;
  deskripsi: string;
  tombol_teks: string;
  tombol_tautan: string;
  latar_mode: "warna" | "gambar";
  latar_gambar: string;
}

export interface AdminDashboardData {
  submissions: AdminSubmissionItem[];
  usulan: AdminUsulanItem[];
  blockedUsers: BlockedUserItem[];
  adminList: string[];
  events: AdminEventItem[];
  eventJenisList: string[];
  komunitas: AdminKomunitasItem[];
  tempatLari: AdminTempatLariItem[];
  blogPosts: AdminBlogPostItem[];
  headerSlides: Record<HeaderPageKey, AdminHeaderSlideItem[]>;
  analytics: AdminAnalyticsData;
  counts: {
    semuaSubmissions: number;
    menungguReview: number;
    dipublikasikan: number;
    ditolak: number;
    usulanBaru: number;
    eventsTayang: number;
    komunitasTayang: number;
    lokasiTayang: number;
    blogTayang: number;
  };
  currentUser: {
    id: string;
    nama: string;
    email: string;
    foto: string;
  };
}

export async function getAdminDashboardData(): Promise<AdminDashboardData | null> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  // 1. Ambil profil user saat ini
  const { data: currentProfile } = await supabase
    .from("profiles")
    .select("id, nama, email, foto, is_admin, diblokir")
    .eq("id", user.id)
    .single();

  if (!currentProfile || !currentProfile.is_admin || currentProfile.diblokir) {
    return null;
  }

  // 2. Ambil seluruh submissions dengan join profiles
  const { data: subData } = await supabase
    .from("submissions")
    .select(`
      id,
      jenis,
      data,
      pengaju_id,
      status,
      alasan_penolakan,
      ditinjau_oleh,
      ditinjau_pada,
      dibuat_pada,
      profiles:pengaju_id (
        id,
        nama,
        email,
        is_admin,
        diblokir
      )
    `)
    .order("dibuat_pada", { ascending: false });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const submissions: AdminSubmissionItem[] = (subData || []).map((s: any) => {
    const prof = Array.isArray(s.profiles) ? s.profiles[0] : s.profiles;
    return {
      id: s.id,
      jenis: s.jenis,
      data: s.data || {},
      pengaju_id: s.pengaju_id,
      pengaju_nama: prof?.nama || "Pengguna",
      pengaju_email: prof?.email || "-",
      pengaju_is_admin: !!prof?.is_admin,
      status: s.status,
      alasan_penolakan: s.alasan_penolakan || "",
      ditinjau_oleh: s.ditinjau_oleh,
      ditinjau_pada: s.ditinjau_pada,
      dibuat_pada: s.dibuat_pada,
    };
  });

  // 3. Ambil daftar akun yang diblokir
  const { data: blockedData } = await supabase
    .from("profiles")
    .select("id, nama, email, dibuat_pada, diperbarui_pada")
    .eq("diblokir", true)
    .order("diperbarui_pada", { ascending: false });

  const blockedUsers: BlockedUserItem[] = (blockedData || []).map((b) => ({
    id: b.id,
    nama: b.nama || "Pengguna",
    email: b.email,
    dibuat_pada: b.dibuat_pada,
    diperbarui_pada: b.diperbarui_pada,
  }));

  // 4. Ambil daftar semua admin (diurutkan konsisten berdasarkan email)
  const { data: admins } = await supabase
    .from("profiles")
    .select("email")
    .eq("is_admin", true)
    .order("email", { ascending: true });

  const adminList = (admins || []).map((a) => a.email).filter(Boolean);

  // 5. Ambil data katalog (events, event_jenis, komunitas, tempat_lari, blog_posts)
  const [{ data: eventsData }, { data: jenisData }] = await Promise.all([
    supabase
      .from("events")
      .select("*")
      .order("dibuat_pada", { ascending: false }),
    supabase
      .from("event_jenis")
      .select("nama")
      .order("dibuat_pada", { ascending: true }),
  ]);

  const seenJenis = new Set<string>(STANDARD_EVENT_JENIS.map((j) => j.toLowerCase()));
  const eventJenisList = [...STANDARD_EVENT_JENIS];
  for (const row of jenisData || []) {
    const nama = String(row.nama || "").trim();
    if (nama && !seenJenis.has(nama.toLowerCase())) {
      seenJenis.add(nama.toLowerCase());
      eventJenisList.push(nama);
    }
  }

  const events: AdminEventItem[] = (eventsData || []).map((e: Record<string, unknown>) => {
    const jenisList = normalizeJenisList(e);
    return {
      id: Number(e.id),
      judul: String(e.judul || ""),
      slug: String(e.slug || ""),
      deskripsi: String(e.deskripsi || ""),
      poster: String(e.poster || ""),
      organizer: String(e.organizer || ""),
      jenis: jenisList[0] || String(e.jenis || "Fun Run"),
      jenis_list: jenisList,
      benefit: (e.benefit as string[]) || [],
      kontak_whatsapp: String(e.kontak_whatsapp || ""),
      kontak_instagram: String(e.kontak_instagram || ""),
      kontak_sosmed_lain: (e.kontak_sosmed_lain as unknown[]) || [],
      pendaftaran_mode: e.pendaftaran_mode === "kuota" ? "kuota" : "tanggal",
      tgl_buka_daftar: e.tgl_buka_daftar ? String(e.tgl_buka_daftar) : null,
      tgl_tutup_daftar: e.tgl_tutup_daftar ? String(e.tgl_tutup_daftar) : null,
      tgl_mulai: e.tgl_mulai ? String(e.tgl_mulai) : "",
      tgl_selesai: e.tgl_selesai ? String(e.tgl_selesai) : null,
      alamat: String(e.alamat || ""),
      link_maps: String(e.link_maps || ""),
      area: String(e.area || ""),
      kecamatan: String(e.kecamatan || ""),
      kabupaten: String(e.kabupaten || "Kota Surabaya"),
      lat: e.lat != null ? Number(e.lat) : null,
      lng: e.lng != null ? Number(e.lng) : null,
      kategori_jarak: (e.kategori_jarak as string[]) || [],
      kategori_detail: normalizeKategoriDetail(e),
      biaya: (e.biaya as unknown[]) || [],
      link_daftar: String(e.link_daftar || ""),
      link_guidebook: String(e.link_guidebook || ""),
      status: String(e.status || "Dipublikasikan"),
      dibuat_pada: String(e.dibuat_pada || ""),
    };
  });

  const { data: komunitasData } = await supabase
    .from("komunitas")
    .select("*")
    .order("dibuat_pada", { ascending: false });

  const komunitas: AdminKomunitasItem[] = (komunitasData || []).map((k: Record<string, unknown>) => ({
    id: Number(k.id),
    nama: String(k.nama || ""),
    slug: String(k.slug || ""),
    deskripsi: String(k.deskripsi || ""),
    foto: String(k.foto || ""),
    logo: String(k.logo || ""),
    area: String(k.area || ""),
    kecamatan: String(k.kecamatan || ""),
    kabupaten: String(k.kabupaten || "Kota Surabaya"),
    jumlah_anggota: normalizeJumlahAnggota(k.jumlah_anggota) || "0",
    keanggotaan: String(k.keanggotaan || "umum"),
    keanggotaan_ket: String(k.keanggotaan_ket || ""),
    jadwal_hari: String(k.jadwal_hari || "Fleksibel"),
    jadwal_jam: String(k.jadwal_jam || "Fleksibel"),
    jadwal_jarak: String(k.jadwal_jarak || "Fleksibel"),
    jadwal_pace: String(k.jadwal_pace || "Fleksibel"),
    jadwal_list: normalizeJadwalList(k),
    lokasi_kumpul: String(k.lokasi_kumpul || ""),
    lokasi_kumpul_maps: String(k.lokasi_kumpul_maps || ""),
    kontak_whatsapp: String(k.kontak_whatsapp || ""),
    kontak_instagram: String(k.kontak_instagram || ""),
    kontak_email: String(k.kontak_email || ""),
    kontak_website: String(k.kontak_website || ""),
    kontak_sosmed_lain: (k.kontak_sosmed_lain as unknown[]) || [],
    status: String(k.status || "Dipublikasikan"),
    dibuat_pada: String(k.dibuat_pada || ""),
  }));

  const { data: tempatLariData } = await supabase
    .from("tempat_lari")
    .select("*")
    .order("dibuat_pada", { ascending: false });

  const tempatLari: AdminTempatLariItem[] = (tempatLariData || []).map((l: Record<string, unknown>) => ({
    id: Number(l.id),
    nama: String(l.nama || ""),
    alamat: String(l.alamat || ""),
    link_maps: String(l.link_maps || ""),
    area: String(l.area || ""),
    kecamatan: String(l.kecamatan || ""),
    kabupaten: String(l.kabupaten || "Kota Surabaya"),
    lat: Number(l.lat || 0),
    lng: Number(l.lng || 0),
    keramaian: String(l.keramaian || "sedang"),
    jam_buka: String(l.jam_buka || "05.00"),
    jam_tutup: String(l.jam_tutup || "21.00"),
    parkir_tipe: String(l.parkir_tipe || "Gratis"),
    parkir_tarif: Number(l.parkir_tarif || 0),
    parkir_stnk: Boolean(l.parkir_stnk),
    jam_buka_mingguan: normalizeJamMingguan(l),
    keramaian_jadwal: normalizeKeramaianJadwal(l),
    parkir_list: normalizeParkirList(l),
    fasilitas: (l.fasilitas as string[]) || [],
    catatan: String(l.catatan || ""),
    foto: String(l.foto || ""),
    status: String(l.status || "Dipublikasikan"),
    dibuat_pada: String(l.dibuat_pada || ""),
  }));

  const { data: blogData } = await supabase
    .from("blog_posts")
    .select("*")
    .order("tanggal_terbit", { ascending: false });

  const blogPosts: AdminBlogPostItem[] = (blogData || []).map((b: Record<string, unknown>) => ({
    id: Number(b.id),
    judul: String(b.judul || ""),
    slug: String(b.slug || ""),
    kategori: String(b.kategori || "Tips"),
    gambar_sampul: String(b.gambar_sampul || ""),
    ringkasan: String(b.ringkasan || ""),
    isi: String(b.isi || ""),
    perkiraan_baca: Number(b.perkiraan_baca || 5),
    tanggal_terbit: String(b.tanggal_terbit || ""),
    status: String(b.status || "Dipublikasikan"),
    dibuat_pada: String(b.dibuat_pada || ""),
  }));

  // 6. Ambil daftar usulan beserta profil pengusul
  const { data: usulanData } = await supabase
    .from("usulan")
    .select(`
      id,
      jenis,
      subjek,
      objek_dimaksud,
      isi,
      bukti,
      bagian,
      pengaju_id,
      pengaju_nama,
      pengaju_email,
      status,
      dibuat_pada,
      diselesaikan_pada,
      profiles:pengaju_id (
        id,
        nama,
        email,
        is_admin
      )
    `)
    .order("dibuat_pada", { ascending: false });

  const usulan: AdminUsulanItem[] = (usulanData || []).map((u: Record<string, unknown>) => {
    const rawProf = Array.isArray(u.profiles) ? u.profiles[0] : u.profiles;
    const prof =
      rawProf && typeof rawProf === "object"
        ? (rawProf as Record<string, unknown>)
        : null;

    return {
      id: Number(u.id),
      jenis: String(u.jenis || "usulan_website"),
      subjek: String(u.subjek || ""),
      objek_dimaksud: String(u.objek_dimaksud || ""),
      isi: String(u.isi || ""),
      bukti: String(u.bukti || ""),
      bagian: Array.isArray(u.bagian) ? u.bagian.map((b) => String(b)) : [],
      pengaju_id: u.pengaju_id ? String(u.pengaju_id) : null,
      pengaju_nama: String(u.pengaju_nama || prof?.nama || "Pengguna"),
      pengaju_email: String(u.pengaju_email || prof?.email || ""),
      pengaju_is_admin: Boolean(prof?.is_admin),
      status: String(u.status || "baru"),
      dibuat_pada: String(u.dibuat_pada || ""),
      diselesaikan_pada: u.diselesaikan_pada ? String(u.diselesaikan_pada) : null,
    };
  });

  // 7. Ambil dan agregasi data analitik dari analytics_events (zona waktu Asia/Jakarta)
  const toWibDate = (input: string | Date): string => {
    const d = typeof input === "string" ? new Date(input) : input;
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  };

  interface BucketSets {
    web: Set<string>;
    ev: Set<string>;
    km: Set<string>;
    tl: Set<string>;
    fl: Set<string>;
    kb: Set<string>;
  }

  const createEmptySets = (): BucketSets => ({
    web: new Set(),
    ev: new Set(),
    km: new Set(),
    tl: new Set(),
    fl: new Set(),
    kb: new Set(),
  });

  const getOrCreateSets = (map: Map<string, BucketSets>, key: string): BucketSets => {
    let entry = map.get(key);
    if (!entry) {
      entry = createEmptySets();
      map.set(key, entry);
    }
    return entry;
  };

  const dailySets = new Map<string, BucketSets>();
  const monthlySets = new Map<string, BucketSets>();
  const firstDayByVisitor = new Map<string, string>();
  let earliestDate: string | null = null;

  // Paginasi agar tidak terpotong batas bawaan 1000 baris Supabase
  const PAGE_SIZE = 1000;
  for (let page = 0; page < 50; page++) {
    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    const { data: analyticsChunk, error: analyticsErr } = await supabase
      .from("analytics_events")
      .select("event_name, halaman, visitor_id, created_at")
      .order("created_at", { ascending: true })
      .range(from, to);

    if (analyticsErr || !analyticsChunk || analyticsChunk.length === 0) {
      break;
    }

    for (const row of analyticsChunk) {
      const visitorId = String(row.visitor_id || "").trim();
      const eventName = String(row.event_name || "").trim();
      const halaman = String(row.halaman || "").trim();
      const createdAt = String(row.created_at || "");
      if (!visitorId || !createdAt) continue;

      const day = toWibDate(createdAt);
      const month = day.slice(0, 7);

      if (!earliestDate || day < earliestDate) {
        earliestDate = day;
      }

      if (!firstDayByVisitor.has(visitorId)) {
        firstDayByVisitor.set(visitorId, day);
      }
      const firstDay = firstDayByVisitor.get(visitorId)!;

      const dBucket = getOrCreateSets(dailySets, day);
      const mBucket = getOrCreateSets(monthlySets, month);

      if (eventName === "kunjungan") {
        dBucket.web.add(visitorId);
        mBucket.web.add(visitorId);

        if (halaman === "/event" || halaman.startsWith("/event/")) {
          dBucket.ev.add(visitorId);
          mBucket.ev.add(visitorId);
        } else if (halaman === "/komunitas" || halaman.startsWith("/komunitas/")) {
          dBucket.km.add(visitorId);
          mBucket.km.add(visitorId);
        } else if (halaman === "/tempat-lari" || halaman.startsWith("/tempat-lari/")) {
          dBucket.tl.add(visitorId);
          mBucket.tl.add(visitorId);
        }
      } else if (eventName === "filter") {
        dBucket.fl.add(visitorId);
        mBucket.fl.add(visitorId);
      }

      // Kembali ke Website = ID yang pernah tercatat di hari lebih awal dan datang lagi di hari lain
      if (day > firstDay) {
        dBucket.kb.add(visitorId);
        mBucket.kb.add(visitorId);
      }
    }

    if (analyticsChunk.length < PAGE_SIZE) {
      break;
    }
  }

  const serializeMap = (
    source: Map<string, BucketSets>
  ): Record<string, AnalyticsMetricBucket> => {
    const out: Record<string, AnalyticsMetricBucket> = {};
    source.forEach((sets, key) => {
      out[key] = {
        web: sets.web.size,
        ev: sets.ev.size,
        km: sets.km.size,
        tl: sets.tl.size,
        fl: sets.fl.size,
        kb: sets.kb.size,
      };
    });
    return out;
  };

  const analytics: AdminAnalyticsData = {
    daily: serializeMap(dailySets),
    monthly: serializeMap(monthlySets),
    earliestDate,
    todayWib: toWibDate(new Date()),
  };

  // 7b. Ambil slide Header Carousel per halaman publik (urutan 1, 2, dst.)
  const headerSlides: Record<HeaderPageKey, AdminHeaderSlideItem[]> = {
    beranda: [],
    event: [],
    komunitas: [],
    "tempat-lari": [],
    blog: [],
  };

  const { data: headerData } = await supabase
    .from("header_slides")
    .select(
      "id, halaman, urutan, poster, judul, deskripsi, tombol_teks, tombol_tautan, latar_mode, latar_gambar"
    )
    .order("urutan", { ascending: true })
    .order("id", { ascending: true });

  for (const hRow of headerData || []) {
    const key = String(hRow.halaman || "") as HeaderPageKey;
    if (!headerSlides[key]) continue;
    headerSlides[key].push({
      id: Number(hRow.id),
      halaman: key,
      urutan: Number(hRow.urutan) || 1,
      poster: String(hRow.poster || ""),
      judul: String(hRow.judul || ""),
      deskripsi: String(hRow.deskripsi || ""),
      tombol_teks: String(hRow.tombol_teks || ""),
      tombol_tautan: String(hRow.tombol_tautan || ""),
      latar_mode: hRow.latar_mode === "gambar" ? "gambar" : "warna",
      latar_gambar: String(hRow.latar_gambar || ""),
    });
  }

  // 8. Hitung jumlah untuk statistik
  const usulanBaruCount = usulan.filter((u) => u.status === "baru").length;

  const eventsTayang = events.filter((e) => e.status === "dipublikasikan").length;
  const komunitasTayang = komunitas.filter((k) => k.status === "dipublikasikan").length;
  const lokasiTayang = tempatLari.filter((l) => l.status === "dipublikasikan").length;
  const blogTayang = blogPosts.filter((b) => b.status === "dipublikasikan").length;

  const menungguReview = submissions.filter((s) => s.status === "menunggu_review").length;
  const dipublikasikan = submissions.filter((s) => s.status === "dipublikasikan").length;
  const ditolak = submissions.filter((s) => s.status === "ditolak").length;

  return {
    submissions,
    usulan,
    blockedUsers,
    adminList,
    events,
    eventJenisList,
    komunitas,
    tempatLari,
    blogPosts,
    headerSlides,
    analytics,
    counts: {
      semuaSubmissions: submissions.length,
      menungguReview,
      dipublikasikan,
      ditolak,
      usulanBaru: usulanBaruCount,
      eventsTayang,
      komunitasTayang,
      lokasiTayang,
      blogTayang,
    },
    currentUser: {
      id: currentProfile.id,
      nama: currentProfile.nama || user.email?.split("@")[0] || "Admin",
      email: currentProfile.email || user.email || "",
      foto: currentProfile.foto || "",
    },
  };
}
