// lib/supabase/server.ts
// Klien Supabase untuk Server Components, Server Actions, dan Route Handlers
// Menggunakan createServerClient dari @supabase/ssr dengan pembacaan cookie

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Pengabaian normal jika dipanggil dari Server Component
          }
        },
      },
    }
  );
}
