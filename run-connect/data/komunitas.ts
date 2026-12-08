// data/komunitas.ts
// Definisi tipe data Komunitas Lari untuk aplikasi Run Connect (sumber data utama dari Supabase).

export interface KomunitasJadwalSession {
  h: string; // Hari latihan (Senin..Minggu)
  m: string; // Jam mulai (HH:mm)
  s: string; // Jam selesai (HH:mm)
  sf: boolean; // Jam selesai fleksibel
  jr: string; // Jarak dalam km
  jf: boolean; // Jarak fleksibel
  pc: string; // Pace, mis. 6:30
  pf: boolean; // Pace fleksibel
  k: string; // Lokasi kumpul alamat lengkap
  km: string; // Link Google Maps lokasi kumpul (opsional)
}

export interface KomunitasData {
  id: number;
  slug: string;
  nama: string;
  deskripsi: string;
  foto: string;
  logo: string;
  area: "Surabaya Barat" | "Surabaya Timur" | "Surabaya Pusat" | "Surabaya Selatan" | "Surabaya Utara";
  kecamatan: string;
  kabupaten: string;
  jumlah_anggota: string | number;
  keanggotaan: "umum" | "khusus";
  keanggotaan_ket: string;
  jadwal: {
    hari_dari: string;
    hari_sampai: string;
    jam_mulai: string;
    jam_selesai: string;
    jarak_km: string;
    pace: string;
  };
  jadwal_list?: KomunitasJadwalSession[];
  lokasi_kumpul_alamat: string;
  lokasi_kumpul_maps: string;
  kontak: {
    whatsapp?: string;
    instagram?: string;
    email?: string;
    website?: string;
    tiktok?: string;
    sosmed_lain?: { name: string; url: string }[];
  };
  status: "aktif" | "terverifikasi";
}
