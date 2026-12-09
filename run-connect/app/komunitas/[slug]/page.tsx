"use client";

// app/komunitas/[slug]/page.tsx
// Halaman Detail Komunitas sesuai PRD3 & prototype/Run_Connect.html.
// Menampilkan seluruh sesi jadwal latihan per hari, jumlah anggota (termasuk 1000+), dan menyembunyikan isian yang kosong.

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import EventCard from "@/components/EventCard";
import MultiParagraphText from "@/components/MultiParagraphText";
import SocialButton from "@/components/SocialButton";
import { fetchKomunitasBySlug, fetchPublishedEvents } from "@/lib/supabase/queries";
import { useSupabaseRealtime } from "@/lib/supabase/realtime";
import { KomunitasData, EventData } from "@/data";
import { isEventRegistrationOpen } from "@/lib/event-utils";
import {
  formatSessionTime,
  getSessionDistanceLabel,
  getSessionPaceLabel,
  normalizeJadwalList,
} from "@/lib/komunitas-utils";

export default function DetailKomunitasPage() {
  const params = useParams();
  const slug = params?.slug as string;

  const [komunitas, setKomunitas] = useState<KomunitasData | null>(null);
  const [upcomingEvents, setUpcomingEvents] = useState<EventData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadKomunitasData = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setLoadError(false);

    try {
      const [singleKomunitas, allEvents] = await Promise.all([
        fetchKomunitasBySlug(slug),
        fetchPublishedEvents(),
      ]);

      setKomunitas(singleKomunitas || null);
      setUpcomingEvents(
        (allEvents || []).filter((e) => isEventRegistrationOpen(e)).slice(0, 3)
      );
    } catch {
      setLoadError(true);
      setKomunitas(null);
      setUpcomingEvents([]);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadKomunitasData();
  }, [loadKomunitasData]);

  useSupabaseRealtime(["komunitas", "events"], loadKomunitasData);

  if (loading) {
    return (
      <div className="w s" style={{ textAlign: "center", padding: "80px 16px" }}>
        <div className="empty">Memuat detail komunitas...</div>
      </div>
    );
  }

  if (!komunitas) {
    return (
      <div className="w s" style={{ textAlign: "center", padding: "80px 16px" }}>
        <div className="empty">
          <h3>Komunitas tidak ditemukan</h3>
          <p className="mut">
            Komunitas yang kamu cari mungkin belum terdaftar atau tautannya salah.
          </p>
          <Link href="/komunitas" className="btn out" style={{ marginTop: "16px" }}>
            Kembali ke Direktori Komunitas
          </Link>
        </div>
      </div>
    );
  }

  const sessions = normalizeJadwalList(
    komunitas as unknown as Record<string, unknown>
  );
  const lokasiBaris = [
    komunitas.kecamatan ? `Kec. ${komunitas.kecamatan}` : "",
    komunitas.area,
  ]
    .filter(Boolean)
    .join(", ");

  const memberText = String(komunitas.jumlah_anggota ?? "").trim();
  const showMembers = memberText !== "" && memberText !== "0";

  return (
    <main>
      <div className="w">
        {loadError && (
          <div
            style={{
              background: "#FDE7E7",
              color: "#B3261E",
              padding: "10px 16px",
              borderRadius: "10px",
              fontSize: "14px",
              marginTop: "16px",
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
              onClick={loadKomunitasData}
            >
              Coba Lagi
            </button>
          </div>
        )}

        {/* Remah Roti (Breadcrumb) */}
        <div className="bc">
          <Link href="/">Beranda</Link> / <Link href="/komunitas">Komunitas</Link> /{" "}
          <span>{komunitas.nama}</span>
        </div>

        {/* Tata Letak 2 Kolom */}
        <div className="dg">
          {/* Kolom Kiri */}
          <div>
            {komunitas.foto &&
            (komunitas.foto.startsWith("http") ||
              komunitas.foto.startsWith("/")) ? (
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
                  src={komunitas.foto}
                  alt={`Foto bersama ${komunitas.nama}`}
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
                  komunitas.foto && komunitas.foto.startsWith("ph")
                    ? komunitas.foto
                    : "ph1"
                }`}
                style={{
                  borderRadius: "16px",
                  aspectRatio: "16/9",
                }}
                role="img"
                aria-label={`Foto bersama ${komunitas.nama}`}
              />
            )}

            <div className="box" style={{ marginTop: "20px" }}>
              <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                <span
                  style={{
                    width: "56px",
                    height: "56px",
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #1D63D8, #2F8BFF)",
                    color: "#fff",
                    display: "grid",
                    placeItems: "center",
                    fontSize: "24px",
                    flexShrink: 0,
                    overflow: "hidden",
                  }}
                  aria-hidden="true"
                >
                  {komunitas.logo &&
                  (komunitas.logo.startsWith("http") ||
                    komunitas.logo.startsWith("/")) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={komunitas.logo}
                      alt={komunitas.nama}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : null}
                </span>
                <div>
                  <h1 style={{ fontSize: "30px" }}>{komunitas.nama}</h1>
                  {lokasiBaris && (
                    <span style={{ fontSize: "20px", fontWeight: 600 }}>
                      {lokasiBaris}
                    </span>
                  )}
                </div>
              </div>

              {komunitas.deskripsi && (
                <MultiParagraphText
                  text={komunitas.deskripsi}
                  className="mut"
                  style={{ margin: "14px 0" }}
                />
              )}

              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                {showMembers && (
                  <span className="lb b">{memberText} anggota</span>
                )}
                <span className="lb o">
                  {komunitas.keanggotaan === "umum"
                    ? "Terbuka untuk umum"
                    : "Khusus"}
                </span>
              </div>

              {(komunitas.keanggotaan === "umum" || komunitas.keanggotaan_ket) && (
                <p className="mut" style={{ margin: "12px 0 0" }}>
                  {komunitas.keanggotaan === "umum"
                    ? komunitas.keanggotaan_ket ||
                      "Terbuka untuk umum: siapa pun boleh bergabung."
                    : komunitas.keanggotaan_ket}
                </p>
              )}
            </div>
          </div>

          {/* Kolom Kanan: Seluruh Sesi Jadwal Latihan & Kontak */}
          <aside className="box" style={{ alignSelf: "start" }}>
            <h3 style={{ marginBottom: "6px" }}>Jadwal latihan rutin</h3>

            {sessions.length > 0 ? (
              sessions.map((s, idx) => {
                const timeStr = formatSessionTime(s);
                const jarakStr = getSessionDistanceLabel(s);
                const paceStr = getSessionPaceLabel(s);
                const hasDetails = Boolean(jarakStr || paceStr || s.k);
                return (
                  <div
                    key={idx}
                    style={{
                      padding: "10px 0",
                      borderTop: "1px solid var(--ln)",
                    }}
                  >
                    <b>
                      {[s.h, timeStr ? `${timeStr} WIB` : ""]
                        .filter(Boolean)
                        .join(", ")}
                    </b>
                    {hasDetails && (
                      <table className="tbl2">
                        <tbody>
                          {jarakStr && (
                            <tr>
                              <td>Jarak</td>
                              <td>:</td>
                              <td>{jarakStr}</td>
                            </tr>
                          )}
                          {paceStr && (
                            <tr>
                              <td>Pace</td>
                              <td>:</td>
                              <td>{paceStr}</td>
                            </tr>
                          )}
                          {s.k && (
                            <tr>
                              <td>Titik kumpul</td>
                              <td>:</td>
                              <td>
                                {s.k}
                                {s.km && (
                                  <>
                                    <br />
                                    <a
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      href={s.km}
                                    >
                                      Google Maps
                                    </a>
                                  </>
                                )}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>
                );
              })
            ) : (
              <p className="mut" style={{ margin: "8px 0" }}>
                Jadwal latihan belum dicantumkan.
              </p>
            )}

            {(komunitas.kontak.instagram ||
              komunitas.kontak.whatsapp ||
              komunitas.kontak.email ||
              komunitas.kontak.website ||
              (komunitas.kontak.sosmed_lain &&
                komunitas.kontak.sosmed_lain.length > 0)) && (
              <div className="sbr">
                {komunitas.kontak.instagram && (
                  <SocialButton
                    type="instagram"
                    url={komunitas.kontak.instagram}
                    label="Instagram"
                  />
                )}
                {komunitas.kontak.whatsapp && (
                  <SocialButton
                    type="whatsapp"
                    url={komunitas.kontak.whatsapp}
                    label="WhatsApp"
                  />
                )}
                {komunitas.kontak.email && (
                  <SocialButton
                    type="email"
                    url={`mailto:${komunitas.kontak.email}`}
                    label="Email"
                  />
                )}
                {komunitas.kontak.website && (
                  <SocialButton
                    type="website"
                    url={komunitas.kontak.website}
                    label="Website"
                  />
                )}
                {komunitas.kontak.sosmed_lain?.map((soc, i) => {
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
            )}
          </aside>
        </div>

        {/* Seksi Event yang akan datang */}
        {upcomingEvents.length > 0 && (
          <section className="s">
            <h2 style={{ marginBottom: "16px" }}>Event yang akan datang</h2>
            <div className="grid">
              {upcomingEvents.map((ev, i) => (
                <EventCard key={ev.id} colorIndex={i} event={ev} />
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
