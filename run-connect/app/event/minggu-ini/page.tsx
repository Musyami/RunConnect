// app/event/minggu-ini/page.tsx
// Halaman Event Minggu Ini (/event/minggu-ini) hanya membaca dari Supabase tanpa cache lama

import { Suspense } from "react";
import EventList from "@/components/EventList";
import { fetchPublishedEvents } from "@/lib/supabase/queries";
import { EventData } from "@/data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function MingguIniPage() {
  let events: EventData[] = [];
  let loadError = false;
  try {
    events = await fetchPublishedEvents();
  } catch {
    loadError = true;
  }

  return (
    <Suspense fallback={<div className="w s"><div className="empty">Memuat event minggu ini...</div></div>}>
      <EventList initialEvents={events} initialError={loadError} mode="minggu-ini" />
    </Suspense>
  );
}
