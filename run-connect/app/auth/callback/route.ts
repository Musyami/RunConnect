// app/auth/callback/route.ts
// Route handler untuk menukar kode otorisasi OAuth Google dengan sesi Supabase

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const role = searchParams.get("role") || "lari";
  const next = searchParams.get("next") || (role === "mitra" ? "/mitra" : "/akun");

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error && data?.user) {
      // 1. Cek apakah akun berstatus diblokir di tabel profiles
      const { data: profile } = await supabase
        .from("profiles")
        .select("diblokir, is_admin")
        .eq("id", data.user.id)
        .single();

      if (profile?.diblokir) {
        // Segera batalkan sesi jika akun diblokir
        await supabase.auth.signOut();
        return NextResponse.redirect(`${origin}/masuk?error=diblokir`);
      }

      // 2. Berhasil login, siapkan redirect dan simpan peran aktif ke cookie
      const targetUrl = next.startsWith("/") ? `${origin}${next}` : `${origin}/${next}`;
      const response = NextResponse.redirect(targetUrl);

      // Simpan peran aktif di cookie agar persisten antar sesi
      response.cookies.set("rc-role", role, {
        path: "/",
        sameSite: "lax",
        httpOnly: false, // dapat dibaca client component
        maxAge: 60 * 60 * 24 * 30, // 30 hari
      });

      return response;
    }
  }

  // Jika gagal otentikasi
  return NextResponse.redirect(`${origin}/masuk?error=gagal`);
}
