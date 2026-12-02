"use client";

// app/akun/disimpan/page.tsx
// Halaman Event Disimpan (khusus Pengguna Lari) sesuai prototipe reference/Run_Connect.html baris 319 dan PRD.

import React, { useState, useEffect } from "react";
import Link from "next/link";
import AkunHeader from "@/components/AkunHeader";
import { AuthGate } from "@/components/FormComponents";
import EventCard from "@/components/EventCard";
import { useAuth } from "@/context/AuthContext";
import { fetchPublishedEvents } from "@/lib/supabase/queries";
import { EventData, sampleEvents } from "@/data";

export default function AkunDisimpanPage() {
  const { savedEventIds } = useAuth();
  const [allEvents, setAllEvents] = useState<EventData[]>(sampleEvents);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPublishedEvents()
      .then((data) => {
        if (data && data.length > 0) setAllEvents(data);
      })
      .catch((err) => console.error("Gagal memuat event:", err))
      .finally(() => setLoading(false));
  }, []);

  // Ambil event yang ID-nya ada di daftar tersimpan
  const savedEvents = allEvents.filter((event) =>
    savedEventIds.includes(event.id)
  );

  return (
    <main>
      <AkunHeader />

      <div className="w">
        <section className="s">
          <AuthGate requiredRole="lari">
            <h2 style={{ marginBottom: "16px" }}>Disimpan</h2>

            {loading ? (
              <div className="empty">Memuat event tersimpan...</div>
            ) : savedEvents.length > 0 ? (
              <div className="grid">
                {savedEvents.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>
            ) : (
              <div className="empty">
                <h3>Belum ada event tersimpan</h3>
                <p>Ketuk ikon simpan di halaman event.</p>
                <Link className="btn" href="/event" style={{ marginTop: "12px" }}>
                  Lihat Event
                </Link>
              </div>
            )}
          </AuthGate>
        </section>
      </div>
    </main>
  );
}
