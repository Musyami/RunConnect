"use client";

// app/akun/disimpan/page.tsx
// Halaman Event Disimpan (khusus Pengguna Lari) sesuai prototipe dan PRD.

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import AkunHeader from "@/components/AkunHeader";
import { AuthGate } from "@/components/FormComponents";
import EventCard from "@/components/EventCard";
import { ErrorState } from "@/components/StateDisplay";
import { useAuth } from "@/context/AuthContext";
import { fetchPublishedEvents } from "@/lib/supabase/queries";
import { useSupabaseRealtime } from "@/lib/supabase/realtime";
import { EventData } from "@/data";

export default function AkunDisimpanPage() {
  const { savedEventIds } = useAuth();
  const [allEvents, setAllEvents] = useState<EventData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const data = await fetchPublishedEvents();
      setAllEvents(data || []);
    } catch (err) {
      console.error("Gagal memuat event:", err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  // Sinkronisasi realtime saat data event berubah dari admin
  useSupabaseRealtime(["events"], loadEvents);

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
            ) : loadError ? (
              <ErrorState
                message="Gagal memuat event tersimpan dari database."
                onRetry={loadEvents}
              />
            ) : savedEvents.length > 0 ? (
              <div className="grid">
                {savedEvents.map((event, i) => (
                  <EventCard key={event.id} colorIndex={i} event={event} />
                ))}
              </div>
            ) : (
              <div className="empty">
                <h3>Belum ada event tersimpan</h3>
                <p>Ketuk ikon simpan di halaman event.</p>
                <Link className="btn" href="/event">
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
