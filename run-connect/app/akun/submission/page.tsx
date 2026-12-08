"use client";

// app/akun/submission/page.tsx
// Halaman Submission Pengguna Lari sesuai prototipe Run_Connect.html baris 331 dan PRD1.

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import AkunHeader from "@/components/AkunHeader";
import { AuthGate } from "@/components/FormComponents";
import { ErrorState } from "@/components/StateDisplay";
import { useAuth } from "@/context/AuthContext";
import { fetchUserSubmissions, fetchUserUsulan, UserSubmissionItem, UserUsulanItem } from "@/lib/supabase/queries";
import { useSupabaseRealtime } from "@/lib/supabase/realtime";

export default function SubmissionPenggunaLariPage() {
  const { user, loading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<"Semua" | "Lokasi" | "Saran Perubahan">("Semua");
  const [lokasiList, setLokasiList] = useState<UserSubmissionItem[]>([]);
  const [saranList, setSaranList] = useState<UserUsulanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadData = useCallback(async () => {
    if (authLoading) return;
    if (!user) {
      setLokasiList([]);
      setSaranList([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    try {
      const [subsData, usulanData] = await Promise.all([
        fetchUserSubmissions(user.id),
        fetchUserUsulan(user.id),
      ]);
      setLokasiList(subsData.filter((s) => s.jenis === "lokasi"));
      setSaranList(usulanData.filter((u) => u.jenis === "sarankan_perubahan"));
    } catch (err) {
      console.error("Gagal memuat submission pelari:", err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [user, authLoading]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useSupabaseRealtime(["submissions", "usulan"], loadData, !!user);

  // Format tanggal Indonesia: 10 Nov 2026
  const formatDate = (dateStr: string) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  const filteredLokasi = activeTab === "Saran Perubahan" ? [] : lokasiList;
  const filteredSaran = activeTab === "Lokasi" ? [] : saranList;
  const totalItems = filteredLokasi.length + filteredSaran.length;

  const getStatusBadge = (status: string) => {
    const s = status.toLowerCase();
    if (s === "dipublikasikan" || s === "selesai") return <span className="lb g">Dipublikasikan</span>;
    if (s === "menunggu_review" || s === "menunggu review" || s === "baru") return <span className="lb o">Menunggu review</span>;
    return <span className="lb x">Ditolak</span>;
  };

  return (
    <main>
      <AkunHeader />

      <div className="w">
        <section className="s narrow">
          <AuthGate requiredRole="lari">
            <h2 style={{ marginBottom: "12px" }}>Submission</h2>

            {loadError && (
              <div style={{ marginBottom: "16px" }}>
                <ErrorState
                  message="Gagal memuat daftar submission dari database."
                  onRetry={loadData}
                />
              </div>
            )}

            {/* Chip Filter Tab */}
            <div className="chips">
              {(["Semua", "Lokasi", "Saran Perubahan"] as const).map((tab) => (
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

            {loading ? (
              <div className="empty">Memuat daftar submission...</div>
            ) : totalItems > 0 ? (
              <div>
                {/* Daftar Lokasi */}
                {filteredLokasi.map((item) => {
                  const title = item.data?.nama || "Pengajuan Lokasi";
                  const tanggalStr = formatDate(item.dibuat_pada);
                  return (
                    <div
                      key={item.id}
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
                        <b>{title}</b>{" "}
                        <span className="loc">
                          Lokasi · {tanggalStr}
                        </span>
                        <div style={{ marginTop: "4px" }}>
                          {getStatusBadge(item.status)}
                          {item.alasan_penolakan && (
                            <span className="loc" style={{ marginLeft: "8px", color: "#C62828" }}>
                              Alasan: {item.alasan_penolakan}
                            </span>
                          )}
                        </div>
                      </div>
                      {item.status !== "dipublikasikan" && (
                        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                          <Link className="btn out sm" href={`/akun/submit?edit=${item.id}`}>
                            Ubah
                          </Link>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Daftar Saran Perubahan */}
                {filteredSaran.map((item) => {
                  const title = item.objek_dimaksud || item.subjek || "Saran Perubahan";
                  const bagianStr = item.bagian && item.bagian.length > 0 ? item.bagian.join(", ") : "Umum";
                  const tanggalStr = formatDate(item.dibuat_pada);
                  return (
                    <div key={item.id} className="box" style={{ marginBottom: "12px" }}>
                      <b>{title}</b>{" "}
                      <span className="loc">
                        Saran Perubahan · bagian: {bagianStr} · {tanggalStr}
                      </span>
                      <div style={{ marginTop: "4px" }}>
                        {getStatusBadge(item.status)}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty">
                <h3>0 item ditemukan</h3>
                <p>Belum ada pengajuan {activeTab !== "Semua" ? activeTab.toLowerCase() : ""}.</p>
                <Link className="btn" href="/akun/submit" style={{ marginTop: "12px" }}>
                  Ajukan Lokasi Baru
                </Link>
              </div>
            )}
          </AuthGate>
        </section>
      </div>
    </main>
  );
}
