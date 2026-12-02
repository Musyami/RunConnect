// app/api/track/route.ts
// Route Handler server untuk mencatat pelacakan pengunjung anonim ke tabel analytics_events.
// Menerapkan validasi input, sanitasi metadata tanpa data pribadi, dan pembatasan laju (rate limit) per visitor_id.

import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/lib/supabase/server";

const ALLOWED_EVENTS = new Set(["kunjungan", "filter"]);
const MAX_EVENTS_PER_HOUR_PER_VISITOR = 60;
const SAME_PAGE_DEDUPE_MINUTES = 30;
const PII_KEY_PATTERN = /(email|nama|name|phone|telp|hp|user|alamat|password)/i;

// Buat klien Supabase server (utamakan service role agar bisa cek rate limit analytics_events yang hanya boleh dibaca admin)
function getAnalyticsServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && serviceKey) {
    return {
      client: createSupabaseClient(url, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
      canReadForRateLimit: true,
    };
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const eventName = typeof body.event_name === "string" ? body.event_name.trim() : "";
    const halaman = typeof body.halaman === "string" ? body.halaman.trim() : "";
    const visitorId = typeof body.visitor_id === "string" ? body.visitor_id.trim() : "";

    // 1. Validasi jenis event, halaman, dan visitor_id
    if (!ALLOWED_EVENTS.has(eventName)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    if (
      !halaman ||
      !halaman.startsWith("/") ||
      halaman.length > 200 ||
      halaman.startsWith("/admin") ||
      halaman.startsWith("/auth") ||
      halaman.startsWith("/api")
    ) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    if (!/^[a-zA-Z0-9_-]{6,80}$/.test(visitorId)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    // 2. Sanitasi metadata agar ringkas dan tidak memuat data pribadi
    const cleanMetadata: Record<string, string | boolean | number> = {};
    if (body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata)) {
      for (const [k, v] of Object.entries(body.metadata as Record<string, unknown>)) {
        if (PII_KEY_PATTERN.test(k)) continue;
        if (typeof v === "string") {
          cleanMetadata[k.slice(0, 40)] = v.slice(0, 100);
        } else if (typeof v === "number" || typeof v === "boolean") {
          cleanMetadata[k.slice(0, 40)] = v;
        }
      }
    }

    const serviceSetup = getAnalyticsServerClient();

    if (serviceSetup) {
      const { client } = serviceSetup;
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

      // 3. Pembatasan pencatatan per pengunjung (rate limit per visitor_id)
      const { count } = await client
        .from("analytics_events")
        .select("id", { count: "exact", head: true })
        .eq("visitor_id", visitorId)
        .gte("created_at", oneHourAgo);

      if ((count || 0) >= MAX_EVENTS_PER_HOUR_PER_VISITOR) {
        return NextResponse.json({ ok: true, limited: true });
      }

      // 4. Deduplikasi kunjungan pada halaman yang sama dalam rentang sesi singkat (30 menit)
      if (eventName === "kunjungan") {
        const windowStart = new Date(
          Date.now() - SAME_PAGE_DEDUPE_MINUTES * 60 * 1000
        ).toISOString();

        const { count: dupCount } = await client
          .from("analytics_events")
          .select("id", { count: "exact", head: true })
          .eq("visitor_id", visitorId)
          .eq("event_name", "kunjungan")
          .eq("halaman", halaman)
          .gte("created_at", windowStart);

        if ((dupCount || 0) > 0) {
          return NextResponse.json({ ok: true, deduped: true });
        }
      }

      const { error } = await client.from("analytics_events").insert({
        event_name: eventName,
        halaman,
        visitor_id: visitorId,
        user_id: null,
        metadata: cleanMetadata,
      });

      if (error) {
        console.error("Gagal mencatat analytics_events:", error.message);
        return NextResponse.json({ ok: false }, { status: 500 });
      }

      return NextResponse.json({ ok: true });
    }

    // Fallback bila service key belum diisi di env lokal: pakai anon client (insert diizinkan oleh RLS)
    const anonClient = await createServerClient();
    const { error } = await anonClient.from("analytics_events").insert({
      event_name: eventName,
      halaman,
      visitor_id: visitorId,
      user_id: null,
      metadata: cleanMetadata,
    });

    if (error) {
      console.error("Gagal mencatat analytics_events (anon):", error.message);
      return NextResponse.json({ ok: false }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
