"use client";

// lib/supabase/realtime.ts
// Hook bantu untuk berlangganan perubahan tabel Supabase Realtime
// agar halaman publik dan dashboard langsung diperbarui tanpa refresh manual.

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

export type RealtimeTable =
  | "events"
  | "event_jenis"
  | "komunitas"
  | "tempat_lari"
  | "blog_posts"
  | "header_slides"
  | "submissions"
  | "usulan";

/**
 * Mendaftarkan listener perubahan Postgres (INSERT, UPDATE, DELETE) pada tabel tertentu.
 * Memanggil callback onUpdate dengan debounce singkat agar lonjakan update tetap ringan.
 */
export function useSupabaseRealtime(
  tables: RealtimeTable[],
  onUpdate: () => void,
  enabled = true
) {
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  const tablesKey = tables.join(",");

  useEffect(() => {
    if (!enabled || !tablesKey) return;

    const supabase = createClient();
    const list = tablesKey.split(",") as RealtimeTable[];
    let timer: ReturnType<typeof setTimeout> | null = null;

    const triggerUpdate = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        onUpdateRef.current();
      }, 150);
    };

    const channelName = `rc-rt-${tablesKey}-${Math.random().toString(36).slice(2, 8)}`;
    let channel = supabase.channel(channelName);

    for (const table of list) {
      channel = channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
        },
        triggerUpdate
      );
    }

    channel.subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [tablesKey, enabled]);
}
