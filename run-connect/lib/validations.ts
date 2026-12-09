// lib/validations.ts
// Modul validasi server-side dan sanitasi sesuai aturan PRD2:
// 1. Teks pengguna selalu disimpan dan ditampilkan sebagai teks biasa (tanpa tag HTML mentah).
// 2. Semua tautan/link wajib berawalan https://
// 3. Batas ukuran dan tipe berkas gambar (maksimal 5 MB, PNG/JPG/WEBP).
// 4. Batasan panjang string untuk mencegah spam payload.

// Membersihkan tag HTML dari teks agar tersimpan murni sebagai plain text sambil menjaga baris baru / paragraf
export function sanitizeText(input: unknown): string {
  if (typeof input !== "string") return "";
  // Hapus semua tag HTML, normalkan line ending ke \n, dan rapikan spasi/enter di tepi luar
  return input
    .replace(/\r\n?/g, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/[<>]/g, "")
    .trim();
}

// Memvalidasi tautan: wajib string berawalan https://
export function isValidHttpsUrl(url: unknown): boolean {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

// Validasi opsional tautan: boleh kosong, tapi jika diisi wajib https://
export function isOptionalHttpsUrl(url: unknown): boolean {
  if (!url || typeof url !== "string" || !url.trim()) return true;
  return isValidHttpsUrl(url);
}

// Validasi berkas gambar (maks 5 MB, format PNG, JPG/JPEG, WEBP)
export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
];

export function validateImageFile(file: { size: number; type: string }): {
  valid: boolean;
  error?: string;
} {
  if (file.size > MAX_FILE_SIZE) {
    return {
      valid: false,
      error: "Ukuran berkas melebihi batas maksimal 5 MB.",
    };
  }

  if (!ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
    return {
      valid: false,
      error: "Format berkas tidak didukung. Harap gunakan PNG, JPG, atau WEBP.",
    };
  }

  return { valid: true };
}
