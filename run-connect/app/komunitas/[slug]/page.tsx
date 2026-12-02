"use client";

// app/komunitas/[slug]/page.tsx
// Halaman Detail Komunitas sesuai prototype/Run_Connect.html baris 315-316.
// Membaca data detail komunitas berstatus 'dipublikasikan' dari database Supabase.

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import EventCard from "@/components/EventCard";
import SocialButton from "@/components/SocialButton";
import { fetchKomunitasBySlug, fetchPublishedEvents } from "@/lib/supabase/queries";
import { KomunitasData, EventData, sampleKomunitas, getSampleEvents } from "@/data";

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

      if (singleKomunitas) {
        setKomunitas(singleKomunitas);
      } else {
        const fallback =
          sampleKomunitas.find((k) => k.slug === slug || String(k.id) === slug) ||
          sampleKomunitas[0];
        setKomunitas(fallback);
      }

      const eventsList = allEvents && allEvents.length > 0 ? allEvents : getSampleEvents();
      setUpcomingEvents(eventsList.filter((e) => e.status === "buka").slice(0, 3));
    } catch {
      setLoadError(true);
      const fallback =
        sampleKomunitas.find((k) => k.slug === slug || String(k.id) === slug) ||
        sampleKomunitas[0];
      setKomunitas(fallback);
      setUpcomingEvents(getSampleEvents().filter((e) => e.status === "buka").slice(0, 3));
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadKomunitasData();
  }, [loadKomunitasData]);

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
          <p className="mut">Komunitas yang kamu cari mungkin belum terdaftar atau tautannya salah.</p>
          <Link href="/komunitas" className="btn out" style={{ marginTop: "16px" }}>
            Kembali ke Direktori Komunitas
          </Link>
        </div>
      </div>
    );
  }

  const formatRange = (start: string, end: string) => {
    if (!start || start === "Fleksibel") return "Fleksibel";
    if (!end || end === "Fleksibel" || end === start || /[–-]/.test(start)) {
      return start;
    }
    return `${start}–${end}`;
  };

  const hariText = formatRange(komunitas.jadwal.hari_dari, komunitas.jadwal.hari_sampai);
  const jamText = formatRange(komunitas.jadwal.jam_mulai, komunitas.jadwal.jam_selesai);
  const lokasiBaris = komunitas.kecamatan
    ? `📍 Kec. ${komunitas.kecamatan}, ${komunitas.area}`
    : `📍 ${komunitas.area}`;

  return (
    <main>
      <div className="w">
        {/* Banner Galat bila gagal hubungi database */}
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
            <span>Memuat data cadangan. Gagal terhubung ke database.</span>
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

        {/* Tata Letak 2 Kolom sesuai prototipe */}
        <div className="dg">
          {/* Kolom Kiri: Gambar besar + satu kartu putih identitas komunitas */}
          <div>
            {komunitas.foto && (komunitas.foto.startsWith("http") || komunitas.foto.startsWith("/")) ? (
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
                className={`im ${komunitas.foto}`}
                style={{
                  borderRadius: "16px",
                  aspectRatio: "16/9",
                }}
                role="img"
                aria-label={`Foto bersama ${komunitas.nama}`}
              >
                👥
              </div>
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
                  {komunitas.logo && (komunitas.logo.startsWith("http") || komunitas.logo.startsWith("/")) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={komunitas.logo}
                      alt={komunitas.nama}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : (
                    "👟"
                  )}
                </span>
                <div>
                  <h1 style={{ fontSize: "30px" }}>{komunitas.nama}</h1>
                  <span style={{ fontSize: "20px", fontWeight: 600 }}>
                    {lokasiBaris}
                  </span>
                </div>
              </div>

              <p className="mut" style={{ margin: "14px 0" }}>
                {komunitas.deskripsi}
              </p>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                <span className="lb b">{komunitas.jumlah_anggota} anggota</span>
                <span className="lb o">
                  {komunitas.keanggotaan === "umum" ? "Umum" : "Khusus"}
                </span>
              </div>

              <p className="mut" style={{ margin: "12px 0 0" }}>
                {komunitas.keanggotaan === "umum"
                  ? komunitas.keanggotaan_ket || "Terbuka untuk umum: siapa pun boleh bergabung."
                  : komunitas.keanggotaan_ket}
              </p>
            </div>
          </div>

          {/* Kolom Kanan: Satu kartu Jadwal latihan rutin + Kumpul + Tombol Sosial */}
          <aside className="box" style={{ alignSelf: "start" }}>
            <h3 style={{ marginBottom: "6px" }}>Jadwal latihan rutin</h3>
            <div className="row">
              <b>Hari</b>
              <span>{hariText}</span>
            </div>
            <div className="row">
              <b>Jam</b>
              <span>{jamText}</span>
            </div>
            <div className="row">
              <b>Jarak</b>
              <span>{komunitas.jadwal.jarak_km}</span>
            </div>
            <div className="row">
              <b>Pace</b>
              <span>{komunitas.jadwal.pace}</span>
            </div>
            <div className="row">
              <b>Kumpul</b>
              <span>
                {komunitas.lokasi_kumpul_alamat}
                {komunitas.lokasi_kumpul_maps && (
                  <>
                    <br />
                    <a
                      target="_blank"
                      rel="noopener noreferrer"
                      href={komunitas.lokasi_kumpul_maps}
                    >
                      Buka di Google Maps
                    </a>
                  </>
                )}
              </span>
            </div>

            {(komunitas.kontak.instagram ||
              komunitas.kontak.whatsapp ||
              komunitas.kontak.email ||
              komunitas.kontak.website) && (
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
              </div>
            )}
          </aside>
        </div>

        {/* Bagian Event yang akan datang sesuai prototipe */}
        {upcomingEvents.length > 0 && (
          <section className="s">
            <h2 style={{ marginBottom: "16px" }}>Event yang akan datang</h2>
            <div className="grid">
              {upcomingEvents.map((ev, i) => (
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
