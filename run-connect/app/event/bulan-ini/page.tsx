// app/event/bulan-ini/page.tsx
// Halaman Event Bulan Ini (/event/bulan-ini) membaca dari database Supabase

import { Suspense } from "react";
import EventList from "@/components/EventList";
import { fetchPublishedEvents } from "@/lib/supabase/queries";
import { getSampleEvents } from "@/data";

export default async function BulanIniPage() {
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
    <Suspense fallback={<div className="w s"><div className="empty">Memuat event bulan ini...</div></div>}>
      <EventList initialEvents={events} mode="bulan-ini" />
    </Suspense>
  );
}
