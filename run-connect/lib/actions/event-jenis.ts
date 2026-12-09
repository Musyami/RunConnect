"use server";

// lib/actions/event-jenis.ts
// Server Action untuk menyimpan jenis event baru ke tabel event_jenis agar bisa dipakai event lain.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { sanitizeText } from "@/lib/validations";

export interface AddEventJenisResult {
  success: boolean;
  nama?: string;
  error?: string;
}

export async function addCustomEventJenis(rawNama: string): Promise<AddEventJenisResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Anda harus masuk terlebih dahulu untuk menambah jenis event." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("diblokir")
    .eq("id", user.id)
    .single();

  if (profile?.diblokir) {
    return { success: false, error: "Akun Anda sedang diblokir." };
  }

  const nama = sanitizeText(rawNama);
  if (!nama || nama.length < 2) {
    return { success: false, error: "Jenis Event baru minimal 2 karakter." };
  }
  if (nama.length > 60) {
    return { success: false, error: "Jenis Event baru maksimal 60 karakter." };
  }

  // Simpan hanya jika belum ada (case-insensitive check)
  const { data: existing } = await supabase
    .from("event_jenis")
    .select("nama")
    .ilike("nama", nama)
    .maybeSingle();

  if (existing?.nama) {
    return { success: true, nama: existing.nama };
  }

  const { error } = await supabase
    .from("event_jenis")
    .insert({ nama });

  if (error) {
    // Jika bentrok unik dari balapan request, anggap sudah tersedia
    if (error.code === "23505") {
      return { success: true, nama };
    }
    return { success: false, error: "Gagal menyimpan jenis event baru: " + error.message };
  }

  revalidatePath("/");
  revalidatePath("/event");
  revalidatePath("/event/minggu-ini");
  revalidatePath("/event/bulan-ini");
  revalidatePath("/event/kalender/2026");
  revalidatePath("/event/kalender/2027");
  revalidatePath("/daftar/event");
  revalidatePath("/admin");

  return { success: true, nama };
}
