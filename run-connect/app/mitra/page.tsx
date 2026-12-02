"use client";

// app/mitra/page.tsx
// Halaman Dashboard Mitra sesuai prototipe reference/Run_Connect.html baris 315 dan PRD.

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import MitraHeader from "@/components/MitraHeader";
import { AuthGate } from "@/components/FormComponents";
import EventCard from "@/components/EventCard";
import { useAuth } from "@/context/AuthContext";
import { fetchUserSubmissions, fetchUserEvents, UserSubmissionItem } from "@/lib/supabase/queries";
import { EventData } from "@/data";

export default function DashboardMitraPage() {
  const { user } = useAuth();
  const firstName = user?.name ? user.name.split(" ")[0] : "Mitra";

  const [submissions, setSubmissions] = useState<UserSubmissionItem[]>([]);
  const [myEvents, setMyEvents] = useState<EventData[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [subsData, eventsData] = await Promise.all([
        fetchUserSubmissions(user.id),
        fetchUserEvents(user.id),
      ]);
      const mitraOnly = subsData.filter((s) => s.jenis === "event" || s.jenis === "komunitas");
      setSubmissions(mitraOnly);
      setMyEvents(eventsData);
    } catch (err) {
      console.error("Gagal memuat data dashboard mitra:", err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalPengajuan = submissions.length;
  const menungguReview = submissions.filter(
    (s) => s.status.toLowerCase() === "menunggu_review" || s.status.toLowerCase() === "menunggu review"
  ).length;
  const dipublikasikan = submissions.filter(
    (s) => s.status.toLowerCase() === "dipublikasikan"
  ).length;

  return (
    <main>
      <MitraHeader />

      <div className="w">
        <section className="s">
          <AuthGate requiredRole="mitra">
            {/* Header Sapaan dan Tombol Kirim Event Baru */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px",
                marginBottom: "20px",
              }}
            >
              <h2>Selamat datang kembali, {firstName}</h2>
              <Link className="btn" href="/daftar/event">
                Kirim Event Baru
              </Link>
            </div>

            {/* Statistik Ringkas */}
            <div className="sc">
              <div>
                <b>{totalPengajuan}</b>
                <span>Total pengajuan</span>
              </div>
              <div>
                <b>{menungguReview}</b>
                <span>Menunggu review</span>
              </div>
              <div>
                <b>{dipublikasikan}</b>
                <span>Dipublikasikan</span>
              </div>
            </div>

            {/* Daftar Event Saya */}
            <h3 style={{ margin: "28px 0 12px" }}>Event Saya</h3>

            {loading ? (
              <div className="empty">Memuat data...</div>
            ) : myEvents.length > 0 ? (
              <div className="grid">
                {myEvents.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>
            ) : (
              <div className="empty">
                <h3>Belum ada event. Kirim event pertamamu sekarang</h3>
                <Link className="btn" href="/daftar/event" style={{ marginTop: "12px" }}>
                  Kirim Event Baru
                </Link>
              </div>
            )}
          </AuthGate>
        </section>
      </div>
    </main>
  );
}
