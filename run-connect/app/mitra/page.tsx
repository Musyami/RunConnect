"use client";

// app/mitra/page.tsx
// Halaman Dashboard Mitra sesuai prototipe Run_Connect.html dan PRD3:
// Menampilkan angka pengajuan dan daftar Event Saya & Komunitas Saya berdasarkan akun pembuat,
// diperbarui otomatis secara realtime saat pengajuan baru, perubahan status, atau penghapusan.

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import MitraHeader from "@/components/MitraHeader";
import { AuthGate } from "@/components/FormComponents";
import EventCard, { EventItem, formatEventToItem } from "@/components/EventCard";
import KomunitasCard, { KomunitasItem } from "@/components/KomunitasCard";
import { ErrorState } from "@/components/StateDisplay";
import { useAuth } from "@/context/AuthContext";
import {
  fetchUserSubmissions,
  fetchUserEvents,
  fetchUserKomunitas,
  UserSubmissionItem,
} from "@/lib/supabase/queries";
import { useSupabaseRealtime } from "@/lib/supabase/realtime";
import { EventData, KomunitasData } from "@/data";
import {
  getEventDateBounds,
  getEventDistances,
  getEventMinPrice,
  normalizeJenisList,
  normalizeKategoriDetail,
} from "@/lib/event-utils";
import {
  formatKomunitasScheduleSummary,
  normalizeJadwalList,
  normalizeJumlahAnggota,
} from "@/lib/komunitas-utils";

function mapSubmissionStatusLabel(status: string): {
  label: string;
  tone: "g" | "o" | "x";
} {
  const s = status.toLowerCase();
  if (s === "dipublikasikan") return { label: "Dipublikasikan", tone: "g" };
  if (s === "ditolak") return { label: "Ditolak", tone: "x" };
  return { label: "Menunggu review", tone: "o" };
}

export default function DashboardMitraPage() {
  const { user, loading: authLoading } = useAuth();
  const firstName = user?.name ? user.name.split(" ")[0] : "Mitra";

  const [submissions, setSubmissions] = useState<UserSubmissionItem[]>([]);
  const [ownedEvents, setOwnedEvents] = useState<EventData[]>([]);
  const [ownedKomunitas, setOwnedKomunitas] = useState<KomunitasData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadData = useCallback(async () => {
    if (authLoading) return;
    if (!user) {
      setSubmissions([]);
      setOwnedEvents([]);
      setOwnedKomunitas([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(false);
    try {
      const [subsData, eventsData, komunitasData] = await Promise.all([
        fetchUserSubmissions(user.id),
        fetchUserEvents(user.id),
        fetchUserKomunitas(user.id),
      ]);
      const mitraOnly = subsData.filter(
        (s) => s.jenis === "event" || s.jenis === "komunitas"
      );
      setSubmissions(mitraOnly);
      setOwnedEvents(eventsData);
      setOwnedKomunitas(komunitasData);
    } catch (err) {
      console.error("Gagal memuat data dashboard mitra:", err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [user, authLoading]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Pembaruan realtime saat ada pengajuan baru, perubahan status oleh admin, atau penghapusan
  useSupabaseRealtime(
    ["submissions", "events", "komunitas"],
    loadData,
    !!user
  );

  // Hitung statistik tanpa menggandakan pengajuan yang sudah dipublikasikan
  const subEventPublished = submissions.filter(
    (s) => s.jenis === "event" && s.status.toLowerCase() === "dipublikasikan"
  ).length;
  const subKomPublished = submissions.filter(
    (s) => s.jenis === "komunitas" && s.status.toLowerCase() === "dipublikasikan"
  ).length;
  const extraDirectEvents = Math.max(0, ownedEvents.length - subEventPublished);
  const extraDirectKom = Math.max(0, ownedKomunitas.length - subKomPublished);

  const totalPengajuan =
    submissions.length + extraDirectEvents + extraDirectKom;
  const menungguReview = submissions.filter((s) => {
    const st = s.status.toLowerCase();
    return st === "menunggu_review" || st === "menunggu review";
  }).length;
  const dipublikasikan =
    submissions.filter((s) => s.status.toLowerCase() === "dipublikasikan")
      .length +
    extraDirectEvents +
    extraDirectKom;

  // Gabungkan Event milik pembuat dari tabel events + pengajuan event yang masih menunggu review / ditolak
  const myEventCards = useMemo<EventItem[]>(() => {
    const fromTable = ownedEvents.map((ev) => formatEventToItem(ev));
    const pendingOrRejected = submissions
      .filter(
        (s) => s.jenis === "event" && s.status.toLowerCase() !== "dipublikasikan"
      )
      .map((sub): EventItem => {
        const d = sub.data || {};
        const st = mapSubmissionStatusLabel(sub.status);
        const categories = normalizeJenisList(d);
        const katDetail = normalizeKategoriDetail(d);
        const distances = getEventDistances({
          kategori_detail: katDetail,
          kategori_jarak: Array.isArray(d.kategori_jarak || d.kategoriJarak)
            ? (d.kategori_jarak || d.kategoriJarak)
            : [],
        });
        const minPrice = getEventMinPrice({
          kategori_detail: katDetail,
          biaya: d.biaya,
        });
        const { startDate } = getEventDateBounds({
          kategori_detail: katDetail,
          tgl_mulai: d.tgl_mulai || d.tglMulai || sub.dibuat_pada,
        });

        return {
          id: `sub-${sub.id}`,
          href: `/daftar/event?edit=${sub.id}`,
          title: String(d.judul || "Pengajuan Event"),
          date: startDate,
          category: categories[0] || "Event",
          categories,
          location: String(d.alamat || ""),
          area: String(d.area || ""),
          distances: distances.join(" · "),
          price: minPrice,
          isOpen: false,
          statusLabel: st.label,
          statusTone: st.tone,
          description: String(d.deskripsi || ""),
          poster: String(d.poster || ""),
        };
      });

    return [...fromTable, ...pendingOrRejected];
  }, [ownedEvents, submissions]);

  // Gabungkan Komunitas milik pembuat dari tabel komunitas + pengajuan komunitas menunggu review / ditolak
  const myKomunitasCards = useMemo<KomunitasItem[]>(() => {
    const fromTable: KomunitasItem[] = ownedKomunitas.map((k) => ({
      id: k.id,
      slug: k.slug,
      name: k.nama,
      area: k.area,
      kecamatan: k.kecamatan,
      memberCount: String(k.jumlah_anggota || "0"),
      membershipType: k.keanggotaan,
      scheduleSummary: formatKomunitasScheduleSummary(
        normalizeJadwalList(k as unknown as Record<string, unknown>)
      ),
      description: k.deskripsi,
      foto: k.foto,
    }));

    const pendingOrRejected = submissions
      .filter(
        (s) =>
          s.jenis === "komunitas" && s.status.toLowerCase() !== "dipublikasikan"
      )
      .map((sub): KomunitasItem => {
        const d = sub.data || {};
        const st = mapSubmissionStatusLabel(sub.status);
        const sessions = normalizeJadwalList(d);
        return {
          id: `sub-${sub.id}`,
          href: `/daftar/komunitas?edit=${sub.id}`,
          name: String(d.nama || "Pengajuan Komunitas"),
          area: String(d.area || ""),
          kecamatan: String(d.kecamatan || ""),
          memberCount:
            normalizeJumlahAnggota(
              d.jumlah_anggota ?? d.jumlahAnggota ?? d.anggota
            ) || "0",
          membershipType:
            String(d.keanggotaan || "").toLowerCase() === "khusus"
              ? "khusus"
              : "umum",
          scheduleSummary: formatKomunitasScheduleSummary(sessions),
          description: String(d.deskripsi || ""),
          foto: String(d.foto || ""),
          statusLabel: st.label,
          statusTone: st.tone,
        };
      });

    return [...fromTable, ...pendingOrRejected];
  }, [ownedKomunitas, submissions]);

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

            {loadError && (
              <div style={{ marginBottom: "20px" }}>
                <ErrorState
                  message="Gagal memuat statistik dan daftar pengajuan dari database."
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

            {/* Daftar Event Saya */}
            <h3 style={{ margin: "28px 0 12px" }}>Event Saya</h3>

            {loading ? (
              <div className="empty">Memuat data...</div>
            ) : myEventCards.length > 0 ? (
              <div className="grid">
                {myEventCards.map((event, idx) => (
                  <EventCard key={event.id} colorIndex={idx} event={event} />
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

            {/* Daftar Komunitas Saya (bila mitra memiliki/mengajukan komunitas) */}
            {myKomunitasCards.length > 0 && (
              <>
                <h3 style={{ margin: "28px 0 12px" }}>Komunitas Saya</h3>
                <div className="grid">
                  {myKomunitasCards.map((kom, idx) => (
                    <KomunitasCard
                      key={kom.id}
                      colorIndex={idx}
                      komunitas={kom}
                    />
                  ))}
                </div>
              </>
            )}
          </AuthGate>
        </section>
      </div>
    </main>
  );
}
