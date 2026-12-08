// lib/supabase/storage.ts
// Pembantu unggahan gambar ke Supabase Storage bucket 'media'
// Sesuai aturan PRD2 dan 04_storage.sql:
// - Format diizinkan: PNG, JPG, JPEG, WEBP
// - Ukuran maksimal: 5 MB (5.242.880 bytes)
// - Jalur terisolasi per folder dan ID pengguna

import { createClient } from "@/lib/supabase/client";
import { validateImageFile } from "@/lib/validations";

export type MediaFolder =
  | "posters"
  | "community-photos"
  | "venue-photos"
  | "evidence"
  | "headers";

export interface UploadMediaResult {
  success: boolean;
  url?: string;
  path?: string;
  error?: string;
}

export async function uploadMedia(
  file: File,
  folder: MediaFolder,
  userId: string
): Promise<UploadMediaResult> {
  // 1. Validasi Ukuran dan Tipe File
  const validation = validateImageFile({ size: file.size, type: file.type });
  if (!validation.valid) {
    return {
      success: false,
      error: validation.error,
    };
  }

  const supabase = createClient();

  // 2. Buat nama file unik dan aman
  const sanitizedName = file.name
    .replace(/[^a-zA-Z0-9.-]/g, "_")
    .toLowerCase();
  const filePath = `${folder}/${userId}/${Date.now()}_${sanitizedName}`;

  try {
    const { data, error } = await supabase.storage
      .from("media")
      .upload(filePath, file, {
        cacheControl: "3600",
        upsert: false,
      });

    if (error) {
      console.error("Gagal mengunggah berkas ke Supabase Storage:", error);
      return {
        success: false,
        error: "Gagal mengunggah berkas: " + error.message,
      };
    }

    // 3. Ambil URL Publik dari bucket 'media'
    const { data: urlData } = supabase.storage
      .from("media")
      .getPublicUrl(data.path);

    return {
      success: true,
      url: urlData.publicUrl,
      path: data.path,
    };
  } catch (err: unknown) {
    console.error("Kesalahan jaringan saat mengunggah berkas:", err);
    return {
      success: false,
      error: "Terjadi kesalahan saat mengunggah berkas. Coba lagi.",
    };
  }
}
