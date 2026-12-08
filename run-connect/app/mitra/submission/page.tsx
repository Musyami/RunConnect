"use client";

// app/mitra/submission/page.tsx
// Halaman Submission Mitra sesuai prototipe reference/Run_Connect.html baris 317 dan PRD.
// Memuat tab saringan (Semua, Event, Komunitas), daftar status pengajuan, tombol Ubah dan Laporkan Koreksi Data.

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import MitraHeader from "@/components/MitraHeader";
import { AuthGate } from "@/components/FormComponents";
import { ErrorState } from "@/components/StateDisplay";
import { useAuth } from "@/context/AuthContext";
import { fetchUserSubmissions, UserSubmissionItem } from "@/lib/supabase/queries";
import { useSupabaseRealtime } from "@/lib/supabase/realtime";

export default function MitraSubmissionPage() {
  const { user, loading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<"Semua" | "Event" | "Komunitas">("Semua");
  const [submissions, setSubmissions] = useState<UserSubmissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadSubmissions = useCallback(async () => {
    if (authLoading) return;
    if (!user) {
      setSubmissions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    try {
      const data = await fetchUserSubmissions(user.id);
      // Saring hanya jenis event dan komunitas untuk mitra
      const mitraOnly = data.filter((s) => s.jenis === "event" || s.jenis === "komunitas");
      setSubmissions(mitraOnly);
    } catch (err) {
      console.error("Gagal memuat submission mitra:", err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [user, authLoading]);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  useSupabaseRealtime(["submissions"], loadSubmissions, !!user);

  const filteredSubmissions = submissions.filter((item) => {
    if (activeTab === "Semua") return true;
    return item.jenis.toLowerCase() === activeTab.toLowerCase();
  });

  const getStatusBadge = (status: string) => {
    const s = status.toLowerCase();
    if (s === "dipublikasikan") return <span className="lb g">Dipublikasikan</span>;
    if (s === "menunggu_review" || s === "menunggu review") return <span className="lb o">Menunggu review</span>;
    return <span className="lb x">Ditolak</span>;
  };

  return (
    <main>
      <MitraHeader />

      <div className="w">
        <section className="s">
          <AuthGate requiredRole="mitra">
            <h2 style={{ marginBottom: "12px" }}>Submission</h2>

            {loadError && (
              <div style={{ marginBottom: "16px" }}>
                <ErrorState
                  message="Gagal memuat daftar submission dari database."
                  onRetry={loadSubmissions}
                />
              </div>
            )}

            {/* Chip Saringan Tab */}
            <div className="chips" style={{ marginBottom: "16px" }}>
              {(["Semua", "Event", "Komunitas"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={`chip ${activeTab === tab ? "on" : ""}`}
                  onClick={() => setActiveTab(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Daftar Pengajuan */}
            {loading ? (
              <div className="empty">Memuat daftar submission...</div>
            ) : filteredSubmissions.length > 0 ? (
              filteredSubmissions.map((sub) => {
                const title = sub.data?.judul || sub.data?.nama || `Pengajuan ${sub.jenis}`;
                const jenisLabel = sub.jenis.charAt(0).toUpperCase() + sub.jenis.slice(1);
                const editUrl =
                  sub.jenis.toLowerCase() === "event"
                    ? `/daftar/event?edit=${sub.id}`
                    : `/daftar/komunitas?edit=${sub.id}`;

                return (
                  <div
                    key={sub.id}
                    className="box"
                    style={{
                      marginBottom: "12px",
                      display: "flex",
                      justifyContent: "space-between",
                      gap: "12px",
                      alignItems: "center",
                      flexWrap: "wrap",
                    }}
                  >
                    <div>
                      <b>{title}</b> <span className="loc">{jenisLabel}</span>
                      <div style={{ marginTop: "6px" }}>
                        {getStatusBadge(sub.status)}
                        {sub.alasan_penolakan && (
                          <span className="loc" style={{ marginLeft: "8px", color: "#C62828" }}>
                            Alasan: {sub.alasan_penolakan}
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <Link className="btn out sm" href={editUrl}>
                        Ubah
                      </Link>
                      <Link className="btn out sm" href="/koreksi">
                        Laporkan Koreksi Data
                      </Link>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="empty">
                <h3>0 item ditemukan</h3>
                <p>Belum ada pengajuan {activeTab !== "Semua" ? activeTab.toLowerCase() : ""}.</p>
                <Link
                  className="btn"
                  href={activeTab === "Komunitas" ? "/daftar/komunitas" : "/daftar/event"}
                  style={{ marginTop: "12px" }}
                >
                  Kirim Pengajuan Baru
                </Link>
              </div>
            )}
          </AuthGate>
        </section>
      </div>
    </main>
  );
}
