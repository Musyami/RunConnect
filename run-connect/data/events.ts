// data/events.ts
// Definisi tipe data Event Lari untuk aplikasi Run Connect (sumber data utama dari Supabase).

export interface EventTiket {
  n: string; // Nama tiket, mis. Early Bird, Regular
  h: number | string; // Harga dalam Rupiah (0 jika gratis)
  p?: string; // Jumlah orang per tiket / pax (opsional)
  hb?: boolean; // Penanda tiket habis
}

export interface EventKategoriDetail {
  j: string; // Jarak kategori, mis. 5K, 2.5K
  ds: string; // Tanggal mulai (YYYY-MM-DD, boleh kosong)
  js: string; // Jam mulai (HH:mm, boleh kosong)
  de: string; // Tanggal selesai (YYYY-MM-DD, boleh kosong)
  jm: "" | "jam" | "durasi"; // Mode waktu selesai
  je: string; // Jam selesai (HH:mm)
  du: string; // Durasi angka
  dun: "menit" | "jam"; // Satuan durasi
  tk: EventTiket[];
}

export interface EventData {
  id: number;
  slug: string;
  judul: string;
  deskripsi: string;
  poster: string; // URL gambar dari Supabase Storage atau kosong untuk blok gradasi
  organizer: string;
  jenis: string; // Nama jenis utama / gabungan
  jenis_list?: string[]; // Daftar jenis event (boleh lebih dari satu + jenis baru)
  pendaftaran_mode?: "tanggal" | "kuota";
  benefit: string[];
  kontak: {
    whatsapp?: string;
    instagram?: string;
    tiktok?: string;
    sosmed_lain?: { name: string; url: string }[];
  };
  tgl_buka_daftar: string; // YYYY-MM-DD (opsional)
  tgl_tutup_daftar: string; // YYYY-MM-DD (opsional bila mode kuota)
  tgl_mulai: Date | null;
  tgl_selesai: Date | null;
  alamat: string;
  link_maps: string;
  area: string;
  kecamatan: string;
  kabupaten: string;
  lat: number;
  lng: number;
  kategori_jarak: string[];
  biaya: { kategori: string; nominal: number }[];
  kategori_detail?: EventKategoriDetail[];
  link_daftar: string;
  link_guidebook: string | null;
  status: "buka" | "tutup" | "selesai";
}
