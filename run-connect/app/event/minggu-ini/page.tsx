// app/event/minggu-ini/page.tsx
// Halaman Event Minggu Ini (/event/minggu-ini) membaca dari database Supabase

import { Suspense } from "react";
import EventList from "@/components/EventList";
import { fetchPublishedEvents } from "@/lib/supabase/queries";
import { getSampleEvents } from "@/data";

export default async function MingguIniPage() {
  let events = [];
  try {
    events = await fetchPublishedEvents();
    if (!events || events.length === 0) {
      events = getSampleEvents();
    }
  } catch {
    events = getSampleEvents();
  }

  return (
    <Suspense fallback={<div className="w s"><div className="empty">Memuat event minggu ini...</div></div>}>
      <EventList initialEvents={events} mode="minggu-ini" />
    </Suspense>
  );
}
