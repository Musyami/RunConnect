// data/articles.ts
// Definisi tipe data Artikel Blog untuk aplikasi Run Connect (sumber data utama dari Supabase).

export interface ArticleData {
  id: number;
  slug: string;
  judul: string;
  ringkasan: string;
  gambar: string; // URL gambar dari Supabase Storage atau kosong untuk blok gradasi
  kategori: "Panduan" | "Tips" | "Cerita";
  tanggal_publikasi: string; // YYYY-MM-DD
  perkiraan_baca: number; // menit
  isi: string[];
}
