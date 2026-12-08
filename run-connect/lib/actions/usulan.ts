"use server";

// lib/actions/usulan.ts
// Server Action untuk menyimpan:
// 1. Usulan Website (dari Beranda)
// 2. Sarankan Perubahan Tempat Lari (/saran)
// 3. Laporkan Koreksi Data (/koreksi)
// Menerapkan aturan keamanan PRD2 dan pesan error spesifik per kolom (PRD3 Error 5).

import { createClient } from "@/lib/supabase/server";
import { sanitizeText, isOptionalHttpsUrl } from "@/lib/validations";

export type UsulanJenis = "usulan_website" | "sarankan_perubahan" | "koreksi_data";

export interface CreateUsulanInput {
  jenis: UsulanJenis;
  subjek?: string;
  objekDimaksud?: string;
  isi: string;
  bukti?: string;
  bagian?: string[];
}

export interface CreateUsulanResult {
  success: boolean;
  id?: number;
  error?: string;
  fieldErrors?: Record<string, string>;
}

// Helper periksa rate limit (maks 5 usulan dalam 1 jam terakhir)
async function checkUsulanRateLimit(
  supabase: ReturnType<typeof createClient> extends Promise<infer T> ? T : never,
  userId: string
): Promise<boolean> {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error } = await supabase
    .from("usulan")
    .select("id", { count: "exact", head: true })
    .eq("pengaju_id", userId)
    .gte("dibuat_pada", oneHourAgo);

  if (error) {
    console.error("Gagal memeriksa rate limit usulan:", error);
    return false;
  }

  return (count || 0) < 5;
}

export async function createUsulan(input: CreateUsulanInput): Promise<CreateUsulanResult> {
  const supabase = await createClient();

  // 1. Verifikasi Sesi Pengguna (Wajib login sesuai RLS usulan)
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      success: false,
      error: "Anda harus masuk terlebih dahulu untuk mengirim masukan.",
    };
  }

  // 2. Periksa Status Blokir Pengguna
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

  // 3. Batas Kirim (Rate Limit): Maksimal 5 usulan per jam
  const rateLimitAllowed = await checkUsulanRateLimit(supabase, user.id);
  if (!rateLimitAllowed) {
    return {
      success: false,
      error:
        "Batas pengiriman tercapai (maksimal 5 kali per jam). Silakan coba lagi nanti.",
    };
  }

  // 4. Validasi & Sanitasi Data
  const cleanIsi = sanitizeText(input.isi);
  const cleanSubjek = sanitizeText(input.subjek);
  const cleanObjek = sanitizeText(input.objekDimaksud);
  const cleanBukti = sanitizeText(input.bukti);
  const cleanBagian = Array.isArray(input.bagian) ? input.bagian.map(sanitizeText).filter(Boolean) : [];

  const fieldErrors: Record<string, string> = {};
  const labelIsi =
    input.jenis === "sarankan_perubahan"
      ? "Penjelasan perubahan"
      : input.jenis === "koreksi_data"
      ? "Isi yang benar"
      : "Usulan";

  if ((input.jenis === "sarankan_perubahan" || input.jenis === "koreksi_data") && cleanBagian.length === 0) {
    fieldErrors.bagian =
      input.jenis === "sarankan_perubahan"
        ? "Bagian yang perlu diubah wajib dipilih minimal satu."
        : "Bagian yang salah wajib dipilih.";
  }

  if (!cleanIsi || cleanIsi.length < 5) {
    fieldErrors.isi = `${labelIsi} wajib diisi minimal 5 karakter.`;
  } else if (cleanIsi.length > 3000) {
    fieldErrors.isi = `${labelIsi} maksimal 3000 karakter.`;
  }

  if (cleanBukti && !isOptionalHttpsUrl(cleanBukti)) {
    fieldErrors.bukti = "Bukti tautan wajib berawalan https://.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    const firstMsg = Object.values(fieldErrors)[0];
    return {
      success: false,
      error: firstMsg,
      fieldErrors,
    };
  }

  // 5. Simpan ke Tabel usulan
  const { data: newUsulan, error: insertError } = await supabase
    .from("usulan")
    .insert({
      jenis: input.jenis,
      subjek: cleanSubjek,
      objek_dimaksud: cleanObjek,
      isi: cleanIsi,
      bukti: cleanBukti,
      bagian: cleanBagian,
      pengaju_id: user.id,
      pengaju_nama: profile?.nama || user.email?.split("@")[0] || "Pengguna",
      pengaju_email: profile?.email || user.email || "",
      status: "baru",
    })
    .select("id")
    .single();

  if (insertError) {
    console.error("Gagal menyimpan usulan:", insertError);
    return {
      success: false,
      error: "Gagal mengirim masukan ke server: " + insertError.message,
    };
  }

  return {
    success: true,
    id: newUsulan.id,
  };
}
