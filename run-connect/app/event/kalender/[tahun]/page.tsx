// app/event/kalender/[tahun]/page.tsx
// Halaman Kalender per tahun (/event/kalender/[tahun]) hanya membaca dari Supabase tanpa cache lama

import { Suspense } from "react";
import EventList from "@/components/EventList";
import { fetchPublishedEvents } from "@/lib/supabase/queries";
import { EventData } from "@/data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface Props {
  params: Promise<{ tahun: string }>;
}

export function generateStaticParams() {
  return [{ tahun: "2026" }, { tahun: "2027" }];
}

export default async function KalenderTahunanPage({ params }: Props) {
  const { tahun } = await params;
  const yearNumber = parseInt(tahun, 10) || 2026;

  let events: EventData[] = [];
  let loadError = false;
  try {
    events = await fetchPublishedEvents();
  } catch {
    loadError = true;
  }

  return (
    <Suspense fallback={<div className="w s"><div className="empty">Memuat kalender...</div></div>}>
      <EventList
        initialEvents={events}
        initialError={loadError}
        mode="kalender"
        year={yearNumber}
      />
    </Suspense>
  );
}
