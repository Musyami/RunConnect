// data/submissions.ts
// Definisi tipe data Pengajuan (Submission) untuk aplikasi Run Connect.

export interface SubmissionData {
  id: number;
  judul: string;
  jenis: "Event" | "Komunitas" | "Lokasi";
  status: "Menunggu review" | "Dipublikasikan" | "Ditolak";
  alasan?: string;
  tanggal_pengajuan: string;
}
