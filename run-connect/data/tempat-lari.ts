// data/tempat-lari.ts
// Definisi tipe data Tempat Lari untuk aplikasi Run Connect (sumber data utama dari Supabase).

export interface TempatJamHari {
  x: boolean; // true jika tutup pada hari tersebut
  a: string; // jam buka HH:mm
  z: string; // jam tutup HH:mm
}

export type TempatJamMingguan = Record<string, TempatJamHari>;

export interface TempatKeramaianItem {
  w: string; // Sepanjang hari | Pagi (04.00–10.00) | Siang (10.00–15.00) | Sore (15.00–19.00) | Malam (19.00–04.00)
  k: "Sepi" | "Sedang" | "Ramai" | "";
}

export interface TempatParkirItem {
  n: string; // Motor | Mobil | jenis kendaraan lain
  av: "Tersedia" | "Tidak tersedia" | "";
  pt: "Gratis" | "Berbayar" | "";
  tf: string; // tarif dalam Rupiah jika berbayar
  st: "ya" | "tidak" | ""; // perlu STNK atau tidak
}

export interface TempatLariData {
  id: number;
  nama: string;
  foto: string;
  alamat: string;
  link_maps: string;
  area: "Surabaya Barat" | "Surabaya Timur" | "Surabaya Pusat" | "Surabaya Selatan" | "Surabaya Utara";
  kecamatan: string;
  kabupaten: string;
  lat: number;
  lng: number;
  jam_buka: string;
  jam_tutup: string;
  keramaian: "sepi" | "sedang" | "ramai";
  parkir_tipe: "Gratis" | "Berbayar";
  parkir_tarif: number;
  parkir_stnk: boolean;
  jam_buka_mingguan?: TempatJamMingguan;
  keramaian_jadwal?: TempatKeramaianItem[];
  parkir_list?: TempatParkirItem[];
  fasilitas: string[];
  catatan: string;
  status: "aktif" | "terverifikasi";
}
