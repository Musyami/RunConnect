// lib/supabase/client.ts
// Klien Supabase untuk Komponen Client ("use client")
// Menggunakan createBrowserClient dari @supabase/ssr

import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
