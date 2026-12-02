"use client";

// app/event/[slug]/page.tsx
// Halaman Detail Event sesuai spesifikasi PRD2 dan prototipe reference/Run_Connect.html.
// Membaca data event berstatus 'dipublikasikan' dari database Supabase.

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Bookmark, Share2, MapPin } from "lucide-react";
import EventCard from "@/components/EventCard";
import SocialButton from "@/components/SocialButton";
import { fetchEventBySlug, fetchPublishedEvents } from "@/lib/supabase/queries";
import { EventData, getSampleEvents } from "@/data";
import { track } from "@/lib/track";
import { useAuth } from "@/context/AuthContext";

export default function DetailEventPage() {
  const params = useParams();
  const slug = params?.slug as string;
  const { isEventSaved, toggleSaveEvent } = useAuth();

  const [event, setEvent] = useState<EventData | null>(null);
  const [allEvents, setAllEvents] = useState<EventData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const loadEventData = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setLoadError(false);

    try {
      const [singleEvent, publishedList] = await Promise.all([
        fetchEventBySlug(slug),
        fetchPublishedEvents(),
      ]);

      if (singleEvent) {
        setEvent(singleEvent);
      } else {
        // Fallback jika database belum di-seed
        const fallbackList = getSampleEvents();
        const found = fallbackList.find((e) => e.slug === slug || String(e.id) === slug) || fallbackList[0];
        setEvent(found);
      }

      if (publishedList && publishedList.length > 0) {
        setAllEvents(publishedList);
      } else {
        setAllEvents(getSampleEvents());
      }
    } catch {
      setLoadError(true);
      const fallbackList = getSampleEvents();
      const found = fallbackList.find((e) => e.slug === slug || String(e.id) === slug) || fallbackList[0];
      setEvent(found);
      setAllEvents(fallbackList);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadEventData();
  }, [loadEventData]);

  // Catat pelacakan tampilan halaman detail
  useEffect(() => {
    if (event) {
      track("view_event_page", { slug: event.slug, title: event.judul });
    }
  }, [event]);

  // Tampilkan toast selama 2.5 detik
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2500);
  };

  // Helper ekstraksi komponen waktu zona Asia/Jakarta (WIB)
  const getWibParts = (date: Date) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);

    const map: Record<string, string> = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }

    const weekdayMap: Record<string, string> = {
      Sun: "Min",
      Mon: "Sen",
      Tue: "Sel",
      Wed: "Rab",
      Thu: "Kam",
      Fri: "Jum",
      Sat: "Sab",
    };
    const months = [
      "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
      "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
    ];

    const year = Number(map.year);
    const monthNum = Number(map.month);
    const day = Number(map.day);

    return {
      year,
      monthNum,
      monthLabel: months[monthNum - 1] || "",
      day,
      weekdayLabel: weekdayMap[map.weekday] || "",
      hour: map.hour || "00",
      minute: map.minute || "00",
      dayKey: `${year}-${String(monthNum).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    };
  };

  // Cek apakah timestamp punya jam eksplisit (data lama hanya tanggal akan tepat 00:00 UTC/WIB)
  const hasExplicitTime = (start: Date, end: Date | null): boolean => {
    const isStartMidnightUtc =
      start.getUTCHours() === 0 &&
      start.getUTCMinutes() === 0 &&
      start.getUTCSeconds() === 0;
    const sWib = getWibParts(start);
    const isStartMidnightWib = sWib.hour === "00" && sWib.minute === "00";

    if (!end || start.getTime() === end.getTime()) {
      if (isStartMidnightUtc || isStartMidnightWib) return false;
    }

    if (end) {
      const isEndMidnightUtc =
        end.getUTCHours() === 0 &&
        end.getUTCMinutes() === 0 &&
        end.getUTCSeconds() === 0;
      const eWib = getWibParts(end);
      const isEndMidnightWib = eWib.hour === "00" && eWib.minute === "00";
      if ((isStartMidnightUtc && isEndMidnightUtc) || (isStartMidnightWib && isEndMidnightWib)) {
        return false;
      }
    }

    return true;
  };

  // Format rentang pelaksanaan event (tanggal + jam WIB)
  const formatPelaksanaan = (startInput: Date | string, endInput?: Date | string | null) => {
    const start = typeof startInput === "string" ? new Date(startInput) : startInput;
    const end = endInput
      ? typeof endInput === "string"
        ? new Date(endInput)
        : endInput
      : null;

    const s = getWibParts(start);
    const e = end ? getWibParts(end) : s;

    let dateText = `${s.weekdayLabel}, ${s.day} ${s.monthLabel} ${s.year}`;
    if (end && e.dayKey !== s.dayKey) {
      if (s.year === e.year) {
        dateText = `${s.weekdayLabel}, ${s.day} ${s.monthLabel} – ${e.weekdayLabel}, ${e.day} ${e.monthLabel} ${e.year}`;
      } else {
        dateText = `${s.weekdayLabel}, ${s.day} ${s.monthLabel} ${s.year} – ${e.weekdayLabel}, ${e.day} ${e.monthLabel} ${e.year}`;
      }
    }

    let timeText: string | null = null;
    if (hasExplicitTime(start, end)) {
      const tStart = `${s.hour}.${s.minute}`;
      const tEnd = `${e.hour}.${e.minute}`;
      timeText = tStart === tEnd ? `${tStart} WIB` : `${tStart}–${tEnd} WIB`;
    }

    return { dateText, timeText };
  };

  // Format tanggal singkat untuk pendaftaran: 1 Okt 2026
  const formatShortDate = (dateStr: string): string => {
    if (!dateStr) return "";
    const d = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T06:00:00+07:00`);
    if (isNaN(d.getTime())) return dateStr;
    const p = getWibParts(d);
    return `${p.day} ${p.monthLabel} ${p.year}`;
  };

  // Format rentang pendaftaran: 1 Okt 2026 – 25 Okt 2026
  const formatPendaftaran = (bukaStr?: string, tutupStr?: string): string => {
    const buka = bukaStr ? formatShortDate(bukaStr) : "";
    const tutup = tutupStr ? formatShortDate(tutupStr) : "";
    if (buka && tutup) return `${buka} – ${tutup}`;
    if (tutup) return `s.d. ${tutup}`;
    if (buka) return `Mulai ${buka}`;
    return "Sesuai ketersediaan kuota";
  };

  // Format Rupiah
  const formatRupiah = (num: number) => {
    if (num === 0) return "Gratis";
    return `Rp ${num.toLocaleString("id-ID")}`;
  };

  // Status tersimpan dari AuthContext
  const isSaved = event ? isEventSaved(event.id) : false;

  const handleToggleSave = () => {
    if (!event) return;
    const res = toggleSaveEvent(event.id);
    if (res.success) {
      showToast(res.saved ? "Event disimpan ke daftar tersimpan" : "Event dihapus dari tersimpan");
    } else {
      showToast("Masuk dengan Google sebagai Pengguna Lari untuk menyimpan event");
    }
  };

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      showToast("Tautan event disalin ke papan klip!");
    }
  };

  const handleRegisterClick = () => {
    if (event) {
      track("click_register_link", {
        slug: event.slug,
        title: event.judul,
        link: event.link_daftar,
      });
    }
  };

  if (loading) {
    return (
      <div className="w s" style={{ textAlign: "center", padding: "80px 16px" }}>
        <div className="empty">Memuat detail event...</div>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="w s" style={{ textAlign: "center", padding: "80px 16px" }}>
        <div className="empty">
          <h3>Event tidak ditemukan</h3>
          <p className="mut">Event yang kamu cari mungkin sudah tidak aktif atau tautannya salah.</p>
          <Link href="/event" className="btn out" style={{ marginTop: "16px" }}>
            Kembali ke Daftar Event
          </Link>
        </div>
      </div>
    );
  }

  // Filter event serupa di area yang sama
  const similarEvents = allEvents
    .filter((e) => e.id !== event.id && (e.area === event.area || e.jenis === event.jenis))
    .slice(0, 3);

  const pelaksanaan = formatPelaksanaan(event.tgl_mulai, event.tgl_selesai);
  const pendaftaranText = formatPendaftaran(
    event.tgl_buka_daftar,
    event.tgl_tutup_daftar
  );

  return (
    <main>
      {/* Toast Notifikasi */}
      {toastMessage && (
        <div className="toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}

      {/* Banner Galat bila database gagal dihubungi */}
      {loadError && (
        <div className="w" style={{ marginTop: "16px" }}>
          <div
            style={{
              background: "#FDE7E7",
              color: "#B3261E",
              padding: "10px 16px",
              borderRadius: "10px",
              fontSize: "14px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span>Memuat data cadangan. Gagal terhubung ke database.</span>
            <button
              type="button"
              className="btn sm"
              style={{ background: "#B3261E" }}
              onClick={loadEventData}
            >
              Coba Lagi
            </button>
          </div>
        </div>
      )}

      <div className="w">
        {/* Remah Roti (Breadcrumb) */}
        <div className="bc">
          <Link href="/">Beranda</Link> / <Link href="/event">Event</Link> /{" "}
          <span>{event.judul}</span>
        </div>

        {/* Tata Letak 2 Kolom (Konten Kiri 2fr, Panel Kanan 1fr) */}
        <div className="dg">
          {/* Kolom Kiri: Poster, Judul, Tanggal, Benefit, Deskripsi, Rincian, Tombol Aksi */}
          <div>
            {/* Poster Event (tampil sesuai ukuran dan rasio asli bila berkas gambar riil) */}
            {event.poster && (event.poster.startsWith("http") || event.poster.startsWith("/")) ? (
              <div
                style={{
                  borderRadius: "16px",
                  overflow: "hidden",
                  background: "#F6F9FF",
                  border: "1.5px solid var(--ln)",
                  textAlign: "center",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={event.poster}
                  alt={`Poster ${event.judul}`}
                  style={{
                    maxWidth: "100%",
                    maxHeight: "680px",
                    width: "auto",
                    height: "auto",
                    objectFit: "contain",
                    display: "block",
                    margin: "0 auto",
                    borderRadius: "14px",
                  }}
                />
              </div>
            ) : (
              <div
                className={`im ${event.poster}`}
                style={{
                  borderRadius: "16px",
                  aspectRatio: "16/9",
                }}
                role="img"
                aria-label={`Poster ${event.judul}`}
              >
                🏃‍♂️
              </div>
            )}

            {/* Kotak Informasi Utama Event */}
            <div className="box" style={{ marginTop: "20px" }}>
              {/* Lencana Status dan Kategori Jarak */}
              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  alignItems: "center",
                  flexWrap: "wrap",
                  marginBottom: "8px",
                }}
              >
                {event.status === "buka" && (
                  <span className="lb g">Pendaftaran Buka</span>
                )}
                {event.status === "tutup" && (
                  <span className="lb o">Pendaftaran Tutup</span>
                )}
                {event.status === "selesai" && (
                  <span className="lb x">Event Selesai</span>
                )}
                <span className="lb b">{event.jenis}</span>
                {event.kategori_jarak.map((k) => (
                  <span key={k} className="lb x">
                    {k}
                  </span>
                ))}
              </div>

              {/* Judul Besar */}
              <h1 style={{ fontSize: "28px", margin: "12px 0 8px" }}>
                {event.judul}
              </h1>

              {/* Penyelenggara & Tanggal Pelaksanaan */}
              <p className="mut" style={{ margin: "0 0 16px" }}>
                Diselenggarakan oleh <b>{event.organizer}</b> · Pelaksanaan:{" "}
                <b style={{ color: "var(--tx)" }}>
                  {pelaksanaan.dateText}
                  {pelaksanaan.timeText ? `, ${pelaksanaan.timeText}` : ""}
                </b>
              </p>

              {/* Lokasi dengan Ikon */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  color: "var(--tx2)",
                  fontSize: "15px",
                  marginBottom: "20px",
                }}
              >
                <MapPin size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                <span>
                  {event.alamat}, {event.kecamatan}, {event.kabupaten} (
                  <b>{event.area}</b>)
                </span>
              </div>

              {/* Garis Pembatas */}
              <hr style={{ border: 0, borderTop: "1px solid var(--ln)", margin: "20px 0" }} />

              {/* Fasilitas dan benefit */}
              {event.benefit && event.benefit.length > 0 && (
                <div style={{ marginBottom: "24px" }}>
                  <h3 style={{ fontSize: "18px", marginBottom: "8px" }}>
                    Fasilitas dan benefit
                  </h3>
                  <ul className="mv">
                    {event.benefit.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Deskripsi Event */}
              <div style={{ marginBottom: "24px" }}>
                <h3 style={{ fontSize: "18px", marginBottom: "10px" }}>
                  Tentang Event Ini
                </h3>
                <p style={{ lineHeight: 1.7, color: "var(--tx)" }}>
                  {event.deskripsi}
                </p>
              </div>

              {/* Tabel Rincian Biaya Pendaftaran */}
              <div style={{ marginBottom: "28px" }}>
                <h3 style={{ fontSize: "18px", marginBottom: "12px" }}>
                  Kategori Jarak & Biaya
                </h3>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ background: "var(--bg)", textAlign: "left" }}>
                        <th style={{ padding: "10px 14px", borderRadius: "8px 0 0 8px" }}>
                          Kategori
                        </th>
                        <th style={{ padding: "10px 14px", borderRadius: "0 8px 8px 0" }}>
                          Biaya Pendaftaran
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {event.biaya.map((b, idx) => (
                        <tr key={idx} style={{ borderBottom: "1px solid var(--ln)" }}>
                          <td style={{ padding: "12px 14px", fontWeight: 600 }}>
                            {b.kategori}
                          </td>
                          <td style={{ padding: "12px 14px", color: b.nominal === 0 ? "var(--g0)" : "var(--tx)" }}>
                            {formatRupiah(b.nominal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Baris Tombol Aksi */}
              <div
                style={{
                  display: "flex",
                  gap: "12px",
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                {/* Tombol Daftar */}
                {event.link_daftar ? (
                  <a
                    href={event.link_daftar}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn"
                    onClick={handleRegisterClick}
                  >
                    Daftar Sekarang ↗
                  </a>
                ) : (
                  <button type="button" className="btn" disabled style={{ opacity: 0.6 }}>
                    Pendaftaran Ditutup
                  </button>
                )}

                {/* Tombol Guidebook */}
                {event.link_guidebook && (
                  <a
                    href={event.link_guidebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn out"
                  >
                    Unduh Guidebook ↗
                  </a>
                )}

                {/* Tombol Simpan Event */}
                <button
                  type="button"
                  className={`btn out ${isSaved ? "gr" : ""}`}
                  onClick={handleToggleSave}
                  aria-pressed={isSaved}
                  title={isSaved ? "Hapus dari tersimpan" : "Simpan event ini"}
                >
                  <Bookmark size={18} fill={isSaved ? "currentColor" : "none"} aria-hidden="true" />
                  {isSaved ? "Disimpan" : "Simpan"}
                </button>

                {/* Tombol Bagikan */}
                <button
                  type="button"
                  className="btn out"
                  onClick={handleShare}
                  title="Salin tautan event"
                >
                  <Share2 size={18} aria-hidden="true" />
                  Bagikan
                </button>
              </div>
            </div>
          </div>

          {/* Kolom Kanan (Panel Info Samping) */}
          <div>
            <div className="box" style={{ position: "sticky", top: "84px" }}>
              <h3 style={{ fontSize: "18px", marginBottom: "16px" }}>
                Informasi Penting
              </h3>

              <div style={{ display: "flex", flexDirection: "column", gap: "14px", fontSize: "14px" }}>
                <div>
                  <span className="mut" style={{ display: "block" }}>
                    Pelaksanaan Event
                  </span>
                  <b>{pelaksanaan.dateText}</b>
                  {pelaksanaan.timeText && (
                    <b style={{ display: "block" }}>{pelaksanaan.timeText}</b>
                  )}
                </div>

                <div>
                  <span className="mut" style={{ display: "block" }}>
                    Pendaftaran
                  </span>
                  <b>{pendaftaranText}</b>
                </div>

                <div>
                  <span className="mut" style={{ display: "block" }}>
                    Area Lokasi
                  </span>
                  <b>{event.area}</b>
                </div>

                <div>
                  <span className="mut" style={{ display: "block" }}>
                    Titik Kumpul / Start
                  </span>
                  <b>{event.alamat}</b>
                  {event.link_maps && (
                    <a
                      href={event.link_maps}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ display: "block", marginTop: "4px", fontSize: "13px" }}
                    >
                      Buka di Google Maps ↗
                    </a>
                  )}
                </div>

                {/* Kontak Media Sosial Penyelenggara */}
                {(event.kontak.whatsapp || event.kontak.instagram) && (
                  <div>
                    <span className="mut" style={{ display: "block", marginBottom: "8px" }}>
                      Kontak Penyelenggara
                    </span>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      {event.kontak.whatsapp && (
                        <SocialButton
                          type="whatsapp"
                          url={event.kontak.whatsapp}
                          label="WhatsApp"
                        />
                      )}
                      {event.kontak.instagram && (
                        <SocialButton
                          type="instagram"
                          url={event.kontak.instagram}
                          label="Instagram"
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Seksi Event Serupa */}
        {similarEvents.length > 0 && (
          <section className="s" style={{ marginTop: "24px" }}>
            <h2 style={{ marginBottom: "16px" }}>Event Serupa di Surabaya</h2>
            <div className="grid">
              {similarEvents.map((ev, i) => (
                <EventCard
                  key={ev.id}
                  colorIndex={i}
                  event={{
                    id: ev.id,
                    slug: ev.slug,
                    title: ev.judul,
                    date: ev.tgl_mulai,
                    category: ev.jenis,
                    location: ev.alamat,
                    area: ev.area,
                    distances: ev.kategori_jarak.join(" · "),
                    price: ev.biaya[0]?.nominal ?? 0,
                    isOpen: ev.status === "buka",
                  }}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
