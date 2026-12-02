// lib/supabase/queries.ts
// Modul data fetching terpusat yang membaca dari tabel Supabase Database (hanya baris berstatus 'dipublikasikan')
// Dilengkapi caching Next.js (revalidate 60s) dan penanganan keadaan memuat, kosong, serta gagal.

import { createClient } from "./client";
import { EventData, KomunitasData, TempatLariData, ArticleData } from "@/data";

// ==============================================================================
// 1. EVENT QUERIES
// ==============================================================================

// Helper mapping baris database events ke format interface EventData
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapEventRow(row: any): EventData {
  return {
    id: Number(row.id),
    slug: row.slug,
    judul: row.judul,
    deskripsi: row.deskripsi || "",
    poster: row.poster || "ph1",
    organizer: row.organizer || "",
    jenis: row.jenis || "Fun Run",
    benefit: row.benefit || [],
    kontak: {
      whatsapp: row.kontak_whatsapp || undefined,
      instagram: row.kontak_instagram || undefined,
      sosmed_lain: row.kontak_sosmed_lain || [],
    },
    tgl_buka_daftar: row.tgl_buka_daftar || "",
    tgl_tutup_daftar: row.tgl_tutup_daftar || "",
    tgl_mulai: new Date(row.tgl_mulai),
    tgl_selesai: row.tgl_selesai ? new Date(row.tgl_selesai) : new Date(row.tgl_mulai),
    alamat: row.alamat,
    link_maps: row.link_maps || "",
    area: row.area,
    kecamatan: row.kecamatan || "",
    kabupaten: row.kabupaten || "Kota Surabaya",
    lat: Number(row.lat) || -7.2819,
    lng: Number(row.lng) || 112.7948,
    kategori_jarak: row.kategori_jarak || [],
    biaya: row.biaya || [],
    link_daftar: row.link_daftar || "",
    link_guidebook: row.link_guidebook || null,
    status: (function () {
      const now = new Date();
      if (row.tgl_selesai && new Date(row.tgl_selesai) < now) return "selesai";
      if (row.tgl_tutup_daftar && new Date(row.tgl_tutup_daftar) < now) return "tutup";
      return "buka";
    })(),
  };
}

// Mengambil seluruh event dipublikasikan
export async function fetchPublishedEvents(): Promise<EventData[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .eq("status", "dipublikasikan")
    .order("tgl_mulai", { ascending: true });

  if (error) {
    console.error("Gagal mengambil event dari database:", error);
    throw error;
  }

  return (data || []).map(mapEventRow);
}

// Mengambil detail 1 event berdasarkan slug
export async function fetchEventBySlug(slug: string): Promise<EventData | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .eq("slug", slug)
    .eq("status", "dipublikasikan")
    .single();

  if (error) {
    if (error.code === "PGRST116") return null;
    console.error("Gagal mengambil event slug:", error);
    throw error;
  }

  return data ? mapEventRow(data) : null;
}

// ==============================================================================
// 2. KOMUNITAS QUERIES
// ==============================================================================

// Helper mapping baris database komunitas ke KomunitasData
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapKomunitasRow(row: any): KomunitasData {
  return {
    id: Number(row.id),
    slug: row.slug,
    nama: row.nama,
    deskripsi: row.deskripsi || "",
    foto: row.foto || "ph1",
    logo: row.logo || "ph1",
    area: row.area,
    kecamatan: row.kecamatan || "",
    kabupaten: row.kabupaten || "Kota Surabaya",
    jumlah_anggota: Number(row.jumlah_anggota) || 0,
    keanggotaan: row.keanggotaan || "umum",
    keanggotaan_ket: row.keanggotaan_ket || "",
    jadwal: {
      hari_dari: row.jadwal_hari || "Fleksibel",
      hari_sampai: row.jadwal_hari || "Fleksibel",
      jam_mulai: row.jadwal_jam?.split(" - ")[0] || "Fleksibel",
      jam_selesai: row.jadwal_jam?.split(" - ")[1] || "Fleksibel",
      jarak_km: row.jadwal_jarak || "Fleksibel",
      pace: row.jadwal_pace || "Fleksibel",
    },
    lokasi_kumpul_alamat: row.lokasi_kumpul || "",
    lokasi_kumpul_maps: row.lokasi_kumpul_maps || "",
    kontak: {
      whatsapp: row.kontak_whatsapp || undefined,
      instagram: row.kontak_instagram || undefined,
      email: row.kontak_email || undefined,
      website: row.kontak_website || undefined,
    },
    status: "terverifikasi",
  };
}

export async function fetchPublishedKomunitas(): Promise<KomunitasData[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("komunitas")
    .select("*")
    .eq("status", "dipublikasikan")
    .order("jumlah_anggota", { ascending: false });

  if (error) {
    console.error("Gagal mengambil komunitas dari database:", error);
    throw error;
  }

  return (data || []).map(mapKomunitasRow);
}

export async function fetchKomunitasBySlug(slug: string): Promise<KomunitasData | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("komunitas")
    .select("*")
    .eq("slug", slug)
    .eq("status", "dipublikasikan")
    .single();

  if (error) {
    if (error.code === "PGRST116") return null;
    console.error("Gagal mengambil detail komunitas:", error);
    throw error;
  }

  return data ? mapKomunitasRow(data) : null;
}

// ==============================================================================
// 3. TEMPAT LARI QUERIES
// ==============================================================================

// Helper mapping baris database tempat_lari ke TempatLariData
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapTempatLariRow(row: any): TempatLariData {
  return {
    id: Number(row.id),
    nama: row.nama,
    foto: row.foto || "ph1",
    alamat: row.alamat,
    link_maps: row.link_maps || "",
    area: row.area,
    kecamatan: row.kecamatan || "",
    kabupaten: row.kabupaten || "Kota Surabaya",
    lat: Number(row.lat),
    lng: Number(row.lng),
    jam_buka: row.jam_buka || "05.00",
    jam_tutup: row.jam_tutup || "21.00",
    keramaian: row.keramaian || "sedang",
    parkir_tipe: row.parkir_tipe || "Gratis",
    parkir_tarif: Number(row.parkir_tarif) || 0,
    parkir_stnk: !!row.parkir_stnk,
    fasilitas: row.fasilitas || [],
    catatan: row.catatan || "",
    status: "terverifikasi",
  };
}

export async function fetchPublishedTempatLari(): Promise<TempatLariData[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("tempat_lari")
    .select("*")
    .eq("status", "dipublikasikan")
    .order("nama", { ascending: true });

  if (error) {
    console.error("Gagal mengambil tempat lari dari database:", error);
    throw error;
  }

  return (data || []).map(mapTempatLariRow);
}

// ==============================================================================
// 4. BLOG POSTS QUERIES
// ==============================================================================

// Helper mapping baris blog_posts ke ArticleData
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapBlogPostRow(row: any): ArticleData {
  const paragraphs = (row.isi || "")
    .split("\n\n")
    .map((p: string) => p.trim())
    .filter(Boolean);

  return {
    id: Number(row.id),
    slug: row.slug,
    judul: row.judul,
    ringkasan: row.ringkasan || "",
    gambar: row.gambar_sampul || "ph1",
    kategori: row.kategori || "Panduan",
    tanggal_publikasi: row.tanggal_terbit || "",
    perkiraan_baca: Number(row.perkiraan_baca) || 5,
    isi: paragraphs.length > 0 ? paragraphs : [row.isi || ""],
  };
}

export async function fetchPublishedBlogPosts(): Promise<ArticleData[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("blog_posts")
    .select("*")
    .eq("status", "dipublikasikan")
    .order("tanggal_terbit", { ascending: false });

  if (error) {
    console.error("Gagal mengambil blog posts dari database:", error);
    throw error;
  }

  return (data || []).map(mapBlogPostRow);
}

export async function fetchBlogPostBySlug(slug: string): Promise<ArticleData | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("blog_posts")
    .select("*")
    .eq("slug", slug)
    .eq("status", "dipublikasikan")
    .single();

  if (error) {
    if (error.code === "PGRST116") return null;
    console.error("Gagal mengambil artikel blog:", error);
    throw error;
  }

  return data ? mapBlogPostRow(data) : null;
}

// ==============================================================================
// 5. STATISTIK PERSIS (COUNT QUERIES) UNTUK TIGA KARTU ANGKA BERANDA
// ==============================================================================

export interface PublishedCounts {
  events: number;
  komunitas: number;
  tempatLari: number;
}

export async function fetchPublishedCounts(): Promise<PublishedCounts> {
  const supabase = createClient();

  const [
    { count: eventsCount },
    { count: komunitasCount },
    { count: tempatLariCount },
  ] = await Promise.all([
    supabase
      .from("events")
      .select("*", { count: "exact", head: true })
      .eq("status", "dipublikasikan"),
    supabase
      .from("komunitas")
      .select("*", { count: "exact", head: true })
      .eq("status", "dipublikasikan"),
    supabase
      .from("tempat_lari")
      .select("*", { count: "exact", head: true })
      .eq("status", "dipublikasikan"),
  ]);

  return {
    events: eventsCount ?? 0,
    komunitas: komunitasCount ?? 0,
    tempatLari: tempatLariCount ?? 0,
  };
}

// ==============================================================================
// 6. USER SUBMISSIONS & USULAN QUERIES
// ==============================================================================

export interface UserSubmissionItem {
  id: number;
  jenis: "event" | "komunitas" | "lokasi";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: Record<string, any>;
  status: "menunggu_review" | "dipublikasikan" | "ditolak";
  alasan_penolakan?: string;
  dibuat_pada: string;
}

export interface UserUsulanItem {
  id: number;
  jenis: "usulan_website" | "sarankan_perubahan" | "koreksi_data";
  subjek?: string;
  objek_dimaksud?: string;
  isi: string;
  bukti?: string;
  bagian: string[];
  status: "baru" | "selesai";
  dibuat_pada: string;
}

export async function fetchUserSubmissions(userId: string): Promise<UserSubmissionItem[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("submissions")
    .select("id, jenis, data, status, alasan_penolakan, dibuat_pada")
    .eq("pengaju_id", userId)
    .order("dibuat_pada", { ascending: false });

  if (error) {
    console.error("Gagal mengambil submissions pengguna:", error);
    throw error;
  }

  return (data || []) as UserSubmissionItem[];
}

export async function fetchUserUsulan(userId: string): Promise<UserUsulanItem[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("usulan")
    .select("id, jenis, subjek, objek_dimaksud, isi, bukti, bagian, status, dibuat_pada")
    .eq("pengaju_id", userId)
    .order("dibuat_pada", { ascending: false });

  if (error) {
    console.error("Gagal mengambil usulan pengguna:", error);
    throw error;
  }

  return (data || []) as UserUsulanItem[];
}

export async function fetchUserEvents(userId: string): Promise<EventData[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .eq("pengaju_id", userId)
    .order("tgl_mulai", { ascending: true });

  if (error) {
    console.error("Gagal mengambil event milik user:", error);
    return [];
  }

  return (data || []).map(mapEventRow);
}
