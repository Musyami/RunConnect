"use client";

// app/akun/page.tsx
// Halaman Dashboard Pengguna Lari sesuai prototipe Run_Connect.html baris 329 dan PRD1.

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import AkunHeader from "@/components/AkunHeader";
import { AuthGate } from "@/components/FormComponents";
import { useAuth } from "@/context/AuthContext";
import { fetchUserSubmissions, UserSubmissionItem } from "@/lib/supabase/queries";

export default function DashboardPenggunaLariPage() {
  const { user } = useAuth();
  const firstName = user?.name ? user.name.split(" ")[0] : "Pelari";

  const [lokasiSaya, setLokasiSaya] = useState<UserSubmissionItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const subs = await fetchUserSubmissions(user.id);
      setLokasiSaya(subs.filter((s) => s.jenis === "lokasi"));
    } catch (err) {
      console.error("Gagal memuat lokasi pengguna:", err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Format tanggal Indonesia: 10 Nov 2026
  const formatDate = (dateStr: string) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  const totalPengajuan = lokasiSaya.length;
  const menungguReview = lokasiSaya.filter(
    (x) => x.status.toLowerCase() === "menunggu_review" || x.status.toLowerCase() === "menunggu review"
  ).length;
  const dipublikasikan = lokasiSaya.filter(
    (x) => x.status.toLowerCase() === "dipublikasikan"
  ).length;

  const getStatusBadge = (status: string) => {
    const s = status.toLowerCase();
    if (s === "dipublikasikan") return <span className="lb g">Dipublikasikan</span>;
    if (s === "menunggu_review" || s === "menunggu review") return <span className="lb o">Menunggu review</span>;
    return <span className="lb x">Ditolak</span>;
  };

  return (
    <main>
      <AkunHeader />

      <div className="w">
        <section className="s">
          <AuthGate requiredRole="lari">
            {/* Header Sapaan dan Tombol Ajukan Lokasi Baru */}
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
              <Link className="btn" href="/akun/submit">
                Ajukan Lokasi Baru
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

            {/* Daftar Lokasi Saya */}
            <h3 style={{ margin: "28px 0 12px" }}>Lokasi Saya</h3>
            {loading ? (
              <div className="empty">Memuat lokasi...</div>
            ) : lokasiSaya.length > 0 ? (
              lokasiSaya.map((item) => {
                const title = item.data?.nama || "Pengajuan Lokasi";
                const tanggalStr = formatDate(item.dibuat_pada);
                return (
                  <div key={item.id} className="box" style={{ marginBottom: "12px" }}>
                    <b>{title}</b> <span className="loc">{tanggalStr}</span>
                    <div style={{ marginTop: "4px" }}>
                      {getStatusBadge(item.status)}
                      {item.alasan_penolakan && (
                        <span className="loc" style={{ marginLeft: "8px", color: "#C62828" }}>
                          Alasan: {item.alasan_penolakan}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="empty">
                <h3>Belum ada lokasi. Ajukan lokasi lari pertamamu sekarang</h3>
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
