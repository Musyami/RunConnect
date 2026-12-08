// components/KomunitasCard.tsx
// Kartu komunitas lari sesuai prototype/Run_Connect.html & PRD3
// Menampilkan foto bersama (atau gradasi tanpa emoji), nama, lokasi, ringkasan jadwal, anggota ("1000+"), keterbukaan, dan deskripsi.

import React from "react";
import Link from "next/link";

export interface KomunitasItem {
  id?: number | string;
  slug?: string;
  href?: string;
  name: string;
  area: string;
  kecamatan: string;
  memberCount: string | number;
  membershipType: "umum" | "khusus";
  scheduleSummary?: string;
  description: string;
  foto?: string;
  statusLabel?: string;
  statusTone?: "g" | "o" | "x";
}

interface KomunitasCardProps {
  komunitas: KomunitasItem;
  colorIndex?: number;
}

const BG_GRADIENTS = ["ph1", "ph2", "ph3"];

export default function KomunitasCard({
  komunitas,
  colorIndex = 0,
}: KomunitasCardProps) {
  const href =
    komunitas.href ||
    (komunitas.slug
      ? `/komunitas/${komunitas.slug}`
      : `/komunitas/${komunitas.id ?? 1}`);
  const bgClass = BG_GRADIENTS[colorIndex % BG_GRADIENTS.length];
  const hasRealPhoto =
    !!komunitas.foto &&
    (komunitas.foto.startsWith("http") ||
      komunitas.foto.startsWith("/") ||
      komunitas.foto.startsWith("data:"));

  const locationLine = [
    komunitas.kecamatan ? `Kec. ${komunitas.kecamatan}` : "",
    komunitas.area,
  ]
    .filter(Boolean)
    .join(" · ");

  const memberText = String(komunitas.memberCount ?? "").trim();
  const showMemberBadge = memberText !== "" && memberText !== "0";

  return (
    <article className="card">
      <Link href={href} style={{ color: "inherit", display: "contents" }}>
        {/* Gambar Komunitas (rasio 4:3) atau blok gradient tanpa emoji */}
        <div
          className={`im ${bgClass}`}
          role="img"
          aria-label={`Foto bersama ${komunitas.name}`}
        >
          {hasRealPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={komunitas.foto}
              alt={`Foto bersama ${komunitas.name}`}
            />
          ) : null}
        </div>

        {/* Konten Kartu */}
        <div className="cb">
          <h3>{komunitas.name}</h3>

          {locationLine && <span className="loc">{locationLine}</span>}

          {komunitas.scheduleSummary && (
            <span className="loc">Latihan: {komunitas.scheduleSummary}</span>
          )}

          <div>
            {showMemberBadge && (
              <span className="lb">{memberText} anggota</span>
            )}
            {komunitas.membershipType === "umum" ? (
              <span className="lb g">Terbuka untuk umum</span>
            ) : (
              <span className="lb o">Khusus</span>
            )}
            {komunitas.statusLabel && (
              <span className={`lb ${komunitas.statusTone || "o"}`}>
                {komunitas.statusLabel}
              </span>
            )}
          </div>

          {komunitas.description && <p>{komunitas.description}</p>}

          <span className="btn sm">Lihat Selengkapnya</span>
        </div>
      </Link>
    </article>
  );
}
