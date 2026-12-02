// lib/supabase/middleware.ts
// Middleware untuk menyegarkan sesi auth cookie dan menjaga keamanan rute /admin

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Ambil data user yang sedang login secara aman di server
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  // Proteksi rute admin (/admin dan seluruh sub-rutenya)
  if (pathname.startsWith("/admin")) {
    // 1. Tambahkan header anti-index mesin pencari sesuai PRD2
    supabaseResponse.headers.set("X-Robots-Tag", "noindex, nofollow");

    // 2. Wajib login: jika belum login, alihkan ke Beranda
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      const res = NextResponse.redirect(url);
      res.headers.set("X-Robots-Tag", "noindex, nofollow");
      return res;
    }

    // 3. Wajib is_admin = true di profiles dan tidak diblokir
    const { data: profile } = await supabase
      .from("profiles")
      .select("is_admin, diblokir")
      .eq("id", user.id)
      .single();

    if (!profile || !profile.is_admin || profile.diblokir) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      const res = NextResponse.redirect(url);
      res.headers.set("X-Robots-Tag", "noindex, nofollow");
      return res;
    }
  }

  return supabaseResponse;
}
