// app/event/kalender/[tahun]/page.tsx
// Halaman Kalender per tahun (/event/kalender/[tahun]) membaca dari database Supabase

import { Suspense } from "react";
import EventList from "@/components/EventList";
import { fetchPublishedEvents } from "@/lib/supabase/queries";
import { getSampleEvents } from "@/data";

interface Props {
  params: Promise<{ tahun: string }>;
}

export function generateStaticParams() {
  return [{ tahun: "2026" }, { tahun: "2027" }];
}

export default async function KalenderTahunanPage({ params }: Props) {
  const { tahun } = await params;
  const yearNumber = parseInt(tahun, 10) || 2026;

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
    <Suspense fallback={<div className="w s"><div className="empty">Memuat kalender...</div></div>}>
      <EventList
        initialEvents={events}
        mode="kalender"
        year={yearNumber}
      />
    </Suspense>
  );
}
