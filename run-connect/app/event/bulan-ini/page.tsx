// app/event/bulan-ini/page.tsx
// Halaman Event Bulan Ini (/event/bulan-ini) hanya membaca dari Supabase tanpa cache lama

import { Suspense } from "react";
import EventList from "@/components/EventList";
import { fetchPublishedEvents } from "@/lib/supabase/queries";
import { EventData } from "@/data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function BulanIniPage() {
  let events: EventData[] = [];
  let loadError = false;
  try {
    events = await fetchPublishedEvents();
  } catch {
    loadError = true;
  }

  return (
    <Suspense fallback={<div className="w s"><div className="empty">Memuat event bulan ini...</div></div>}>
      <EventList initialEvents={events} initialError={loadError} mode="bulan-ini" />
    </Suspense>
  );
}
