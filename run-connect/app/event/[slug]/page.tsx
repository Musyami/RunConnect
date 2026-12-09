"use client";

// app/event/[slug]/page.tsx
// Halaman Detail Event sesuai spesifikasi PRD3 dan prototype/Run_Connect.html.
// Membaca data event berstatus 'dipublikasikan' dari database Supabase (termasuk kategori, jadwal, & tiket).

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Bookmark, Share2, MapPin } from "lucide-react";
import EventCard from "@/components/EventCard";
import MultiParagraphText from "@/components/MultiParagraphText";
import SocialButton from "@/components/SocialButton";
import { fetchEventBySlug, fetchPublishedEvents } from "@/lib/supabase/queries";
import { useSupabaseRealtime } from "@/lib/supabase/realtime";
import { EventData } from "@/data";
import { track } from "@/lib/track";
import { useAuth } from "@/context/AuthContext";
import {
  areAllTicketsSoldOut,
  formatCategoryEnd,
  formatCategoryStart,
  formatShortIdDate,
  getEventDistances,
  getEventStatusTag,
  isEventRegistrationOpen,
  normalizeJenisList,
  normalizeKategoriDetail,
} from "@/lib/event-utils";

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

      setEvent(singleEvent || null);
      setAllEvents(publishedList || []);
    } catch {
      setLoadError(true);
      setEvent(null);
      setAllEvents([]);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadEventData();
  }, [loadEventData]);

  useSupabaseRealtime(["events"], loadEventData);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2500);
  };

  // Format Rupiah
  const formatRupiah = (num: number) => {
    if (num === 0) return "Gratis";
    return `Rp${num.toLocaleString("id-ID")}`;
  };

  // Status tersimpan dari AuthContext
  const isSaved = event ? isEventSaved(event.id) : false;

  const handleToggleSave = () => {
    if (!event) return;
    const res = toggleSaveEvent(event.id);
    if (res.success) {
      showToast(
        res.saved
          ? "Event disimpan ke daftar tersimpan"
          : "Event dihapus dari tersimpan"
      );
    } else {
      showToast(
        "Masuk dengan Google sebagai Pengguna Lari untuk menyimpan event"
      );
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
          <p className="mut">
            Event yang kamu cari mungkin sudah tidak aktif atau tautannya salah.
          </p>
          <Link href="/event" className="btn out" style={{ marginTop: "16px" }}>
            Kembali ke Daftar Event
          </Link>
        </div>
      </div>
    );
  }

  const jenisList = normalizeJenisList(event);
  const kategoriDetail = normalizeKategoriDetail(event);
  const distances = getEventDistances(event);
  const statusTag = getEventStatusTag(event);
  const allSoldOut = areAllTicketsSoldOut(event);
  const regOpen = isEventRegistrationOpen(event);

  const bukaText = event.tgl_buka_daftar
    ? formatShortIdDate(event.tgl_buka_daftar)
    : "";
  const tutupText =
    (event.pendaftaran_mode === "kuota"
      ? "Sampai kuota habis"
      : event.tgl_tutup_daftar
      ? formatShortIdDate(event.tgl_tutup_daftar)
      : "Belum diumumkan") + (allSoldOut ? " · Semua tiket habis" : "");

  // Filter event serupa berdasarkan area atau irisan jenis event
  const similarEvents = allEvents
    .filter((e) => {
      if (e.id === event.id) return false;
      if (e.area && event.area && e.area === event.area) return true;
      const otherJenis = normalizeJenisList(e);
      return jenisList.some((j) => otherJenis.includes(j));
    })
    .slice(0, 3);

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
            <span>Gagal terhubung ke database.</span>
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

        {/* Tata Letak 2 Kolom */}
        <div className="dg">
          {/* Kolom Kiri: Poster, Detail Utama, Benefit, Kontak */}
          <div>
            {event.poster &&
            (event.poster.startsWith("http") ||
              event.poster.startsWith("/")) ? (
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
                className={`im ${
                  event.poster && event.poster.startsWith("ph")
                    ? event.poster
                    : "ph1"
                }`}
                style={{
                  borderRadius: "16px",
                  aspectRatio: "16/9",
                }}
                role="img"
                aria-label={`Poster ${event.judul}`}
              />
            )}

            {/* Kotak Informasi Utama Event */}
            <div className="box" style={{ marginTop: "20px" }}>
              {/* Lencana Jenis Event, Status Otomatis, dan Jarak */}
              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  alignItems: "center",
                  flexWrap: "wrap",
                  marginBottom: "8px",
                }}
              >
                <span className={`lb ${statusTag.tone}`}>{statusTag.label}</span>
                {jenisList.map((jn) => (
                  <span key={jn} className="lb b">
                    {jn}
                  </span>
                ))}
                {distances.map((k) => (
                  <span key={k} className="lb x">
                    {k}
                  </span>
                ))}
              </div>

              <h1 style={{ fontSize: "28px", margin: "12px 0 8px" }}>
                {event.judul}
              </h1>

              {event.organizer && (
                <p className="mut" style={{ margin: "0 0 12px" }}>
                  Diselenggarakan oleh <b>{event.organizer}</b>
                </p>
              )}

              {(event.alamat || event.area) && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    color: "var(--tx2)",
                    fontSize: "15px",
                    marginBottom: "16px",
                  }}
                >
                  <MapPin size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                  <span>
                    {[event.alamat, event.kecamatan, event.kabupaten]
                      .filter(Boolean)
                      .join(", ")}
                    {event.area ? (
                      <>
                        {" "}
                        (<b>{event.area}</b>)
                      </>
                    ) : null}
                  </span>
                </div>
              )}

              {event.deskripsi && (
                <>
                  <hr
                    style={{
                      border: 0,
                      borderTop: "1px solid var(--ln)",
                      margin: "16px 0",
                    }}
                  />
                  <div style={{ marginBottom: "20px" }}>
                    <h3 style={{ fontSize: "18px", marginBottom: "8px" }}>
                      Tentang Event Ini
                    </h3>
                    <MultiParagraphText
                      text={event.deskripsi}
                      style={{ color: "var(--tx)" }}
                    />
                  </div>
                </>
              )}

              {event.benefit && event.benefit.length > 0 && (
                <div style={{ marginBottom: "20px" }}>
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

              {(event.kontak.whatsapp ||
                event.kontak.instagram ||
                (event.kontak.sosmed_lain &&
                  event.kontak.sosmed_lain.length > 0)) && (
                <div>
                  <h3 style={{ fontSize: "18px", marginBottom: "10px" }}>
                    Kontak dan media sosial
                  </h3>
                  <div className="sbr">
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
                    {event.kontak.sosmed_lain?.map((soc, i) => {
                      const item = soc as {
                        name?: string;
                        nama?: string;
                        url?: string;
                        link?: string;
                      };
                      const href = item.url || item.link || "";
                      const label = item.name || item.nama || "Media Sosial";
                      return href ? (
                        <SocialButton
                          key={i}
                          type="wb"
                          url={href}
                          label={label}
                        />
                      ) : null;
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Kolom Kanan: Pendaftaran (Buka & Tutup), Lokasi, Kategori Jarak & Tiket, Tombol Daftar */}
          <div>
            <aside className="box" style={{ position: "sticky", top: "84px" }}>
              {bukaText && (
                <div className="row">
                  <b>Buka</b>
                  <span>{bukaText}</span>
                </div>
              )}
              <div className="row">
                <b>Tutup</b>
                <span>{tutupText}</span>
              </div>

              {(event.alamat || event.link_maps) && (
                <div className="row">
                  <b>Lokasi</b>
                  <span>
                    {event.alamat}
                    {event.alamat && event.link_maps ? <br /> : null}
                    {event.link_maps && (
                      <a
                        href={event.link_maps}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Buka di Google Maps
                      </a>
                    )}
                  </span>
                </div>
              )}

              {(event.area || event.kecamatan || event.kabupaten) && (
                <div className="row">
                  <b>Area</b>
                  <span>
                    {[
                      event.area,
                      event.kecamatan ? `Kec. ${event.kecamatan}` : "",
                      event.kabupaten,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
              )}

              {event.organizer && (
                <div className="row">
                  <b>Organizer</b>
                  <span>{event.organizer}</span>
                </div>
              )}

              {/* Daftar Kategori Jarak, Jadwal, dan Tiket */}
              <div style={{ margin: "12px 0" }}>
                {kategoriDetail.length > 0 ? (
                  kategoriDetail.map((kat, idx) => (
                    <div
                      key={idx}
                      style={{
                        borderTop: "1px solid var(--ln)",
                        padding: "10px 0",
                      }}
                    >
                      <b>Kategori {kat.j || "-"}</b>
                      <div className="loc">
                        Mulai: {formatCategoryStart(kat) || "Belum diumumkan"}
                      </div>
                      <div className="loc">
                        Selesai: {formatCategoryEnd(kat) || "Belum diumumkan"}
                      </div>
                      {kat.tk.map((t, tkIdx) => (
                        <div
                          key={tkIdx}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            gap: "10px",
                            fontSize: "14px",
                            paddingTop: "4px",
                          }}
                        >
                          <span>
                            {t.n || "Tiket"}
                            {t.p ? ` (${t.p} pax)` : ""}{" "}
                            {t.hb ? <span className="lb x">Habis</span> : null}
                          </span>
                          <b
                            style={
                              t.hb
                                ? {
                                    textDecoration: "line-through",
                                    opacity: 0.6,
                                  }
                                : undefined
                            }
                          >
                            {formatRupiah(Number(t.h) || 0)}
                          </b>
                        </div>
                      ))}
                    </div>
                  ))
                ) : (
                  <div
                    style={{
                      borderTop: "1px solid var(--ln)",
                      padding: "10px 0",
                    }}
                  >
                    <div className="loc">Jadwal belum diumumkan</div>
                  </div>
                )}
              </div>

              {/* Tombol Daftar / Pendaftaran Ditutup */}
              {!regOpen || !event.link_daftar ? (
                <button
                  type="button"
                  className="btn"
                  disabled
                  style={{ width: "100%", opacity: 0.6 }}
                >
                  Pendaftaran ditutup
                </button>
              ) : (
                <a
                  href={event.link_daftar}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn"
                  style={{ width: "100%" }}
                  onClick={handleRegisterClick}
                >
                  Daftar di situs penyelenggara
                </a>
              )}

              {event.link_guidebook && (
                <a
                  href={event.link_guidebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn out"
                  style={{ width: "100%", marginTop: "8px" }}
                >
                  Lihat Guidebook / Ketentuan
                </a>
              )}

              {/* Simpan & Bagikan */}
              <div className="act">
                <button
                  type="button"
                  className={`bmb ${isSaved ? "on" : ""}`}
                  onClick={handleToggleSave}
                  aria-pressed={isSaved}
                  aria-label={isSaved ? "Hapus dari disimpan" : "Simpan event"}
                >
                  <Bookmark
                    size={18}
                    fill={isSaved ? "currentColor" : "none"}
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  className="btn bl"
                  onClick={handleShare}
                  title="Salin tautan event"
                >
                  <Share2 size={18} aria-hidden="true" />
                  Bagikan
                </button>
              </div>
            </aside>
          </div>
        </div>

        {/* Seksi Event Serupa */}
        {similarEvents.length > 0 && (
          <section className="s" style={{ marginTop: "24px" }}>
            <h2 style={{ marginBottom: "16px" }}>Event serupa</h2>
            <div className="grid">
              {similarEvents.map((ev, i) => (
                <EventCard key={ev.id} colorIndex={i} event={ev} />
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
