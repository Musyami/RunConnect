"use client";

// app/akun/page.tsx
// Halaman Dashboard Pengguna Lari sesuai prototipe Run_Connect.html dan PRD3:
// Membaca pengajuan dan lokasi milik akun pembuat serta ikut diperbarui secara realtime.

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import AkunHeader from "@/components/AkunHeader";
import { AuthGate } from "@/components/FormComponents";
import { ErrorState } from "@/components/StateDisplay";
import { useAuth } from "@/context/AuthContext";
import {
  fetchUserSubmissions,
  fetchUserTempatLari,
  UserSubmissionItem,
} from "@/lib/supabase/queries";
import { useSupabaseRealtime } from "@/lib/supabase/realtime";
import { TempatLariData } from "@/data";

export default function DashboardPenggunaLariPage() {
  const { user, loading: authLoading } = useAuth();
  const firstName = user?.name ? user.name.split(" ")[0] : "Pelari";

  const [lokasiSubs, setLokasiSubs] = useState<UserSubmissionItem[]>([]);
  const [ownedTempatLari, setOwnedTempatLari] = useState<TempatLariData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadData = useCallback(async () => {
    if (authLoading) return;
    if (!user) {
      setLokasiSubs([]);
      setOwnedTempatLari([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    try {
      const [subs, tempatRows] = await Promise.all([
        fetchUserSubmissions(user.id),
        fetchUserTempatLari(user.id),
      ]);
      setLokasiSubs(subs.filter((s) => s.jenis === "lokasi"));
      setOwnedTempatLari(tempatRows);
    } catch (err) {
      console.error("Gagal memuat lokasi pengguna:", err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [user, authLoading]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useSupabaseRealtime(["submissions", "tempat_lari"], loadData, !!user);

  // Format tanggal Indonesia: 10 Nov 2026
  const formatDate = (dateStr: string) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    const months = [
      "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
      "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
    ];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  const subPublishedLokasi = lokasiSubs.filter(
    (x) => x.status.toLowerCase() === "dipublikasikan"
  ).length;
  const extraDirectLokasi = Math.max(
    0,
    ownedTempatLari.length - subPublishedLokasi
  );

  const totalPengajuan = lokasiSubs.length + extraDirectLokasi;
  const menungguReview = lokasiSubs.filter(
    (x) =>
      x.status.toLowerCase() === "menunggu_review" ||
      x.status.toLowerCase() === "menunggu review"
  ).length;
  const dipublikasikan = subPublishedLokasi + extraDirectLokasi;

  const extraPlaces = useMemo(() => {
    if (extraDirectLokasi === 0) return [];
    const subNames = new Set(
      lokasiSubs
        .filter((s) => s.status.toLowerCase() === "dipublikasikan")
        .map((s) => String(s.data?.nama || "").toLowerCase().trim())
    );
    return ownedTempatLari.filter(
      (t) => !subNames.has(t.nama.toLowerCase().trim())
    );
  }, [ownedTempatLari, lokasiSubs, extraDirectLokasi]);

  const getStatusBadge = (status: string) => {
    const s = status.toLowerCase();
    if (s === "dipublikasikan") return <span className="lb g">Dipublikasikan</span>;
    if (s === "menunggu_review" || s === "menunggu review")
      return <span className="lb o">Menunggu review</span>;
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

            {loadError && (
              <div style={{ marginBottom: "20px" }}>
                <ErrorState
                  message="Gagal memuat statistik dan daftar lokasi dari database."
                  onRetry={loadData}
                />
              </div>
            )}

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
            ) : lokasiSubs.length > 0 || extraPlaces.length > 0 ? (
              <>
                {lokasiSubs.map((item) => {
                  const title = item.data?.nama || "Pengajuan Lokasi";
                  const tanggalStr = formatDate(item.dibuat_pada);
                  return (
                    <div key={`sub-${item.id}`} className="box" style={{ marginBottom: "12px" }}>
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
                })}
                {extraPlaces.map((place) => (
                  <div key={`tl-${place.id}`} className="box" style={{ marginBottom: "12px" }}>
                    <b>{place.nama}</b> <span className="loc">{place.area}</span>
                    <div style={{ marginTop: "4px" }}>
                      {getStatusBadge("dipublikasikan")}
                    </div>
                  </div>
                ))}
              </>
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
