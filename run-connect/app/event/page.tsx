// app/event/page.tsx
// Halaman Semua Event (/event) membaca data event dipublikasikan dari Supabase

import { Suspense } from "react";
import EventList from "@/components/EventList";
import { fetchPublishedEvents } from "@/lib/supabase/queries";
import { getSampleEvents } from "@/data";

export default async function SemuaEventPage() {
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
    <Suspense fallback={<div className="w s"><div className="empty">Memuat event...</div></div>}>
      <EventList initialEvents={events} mode="semua" />
    </Suspense>
  );
}
