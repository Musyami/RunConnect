// components/EventCard.tsx
// Kartu event lari sesuai prototype/Run_Connect.html & PRD3
// Menampilkan poster, tanggal, tag jenis & status otomatis, judul, harga mulai dari / gratis, lokasi, dan tombol selengkapnya.

import React from "react";
import Link from "next/link";
import { Calendar } from "lucide-react";
import { EventData } from "@/data/events";
import {
  EventStatusTag,
  getEventDateBounds,
  getEventDistances,
  getEventMinPrice,
  getEventStatusTag,
  isEventRegistrationOpen,
  normalizeJenisList,
} from "@/lib/event-utils";

export interface EventItem {
  id?: number | string;
  slug?: string;
  href?: string;
  title: string;
  date: string | Date | null; // ISO string, Date object, atau null bila jadwal belum diumumkan
  category: string; // Kategori utama (kompatibilitas)
  categories?: string[]; // Banyak jenis event (PRD3)
  location: string;
  area: string;
  distances: string; // Mis. '5K · 10K'
  price: number; // Harga tiket termurah; 0 jika gratis
  isOpen: boolean; // Apakah pendaftaran masih dibuka
  isPast?: boolean; // Apakah event sudah lewat
  statusTag?: EventStatusTag; // Tag status otomatis PRD3
  statusLabel?: string; // Label status opsional (mis. Menunggu review / Ditolak di Dashboard Mitra)
  statusTone?: "g" | "o" | "x";
  description?: string;
  poster?: string;
}

export function formatEventToItem(ev: EventData): EventItem {
  const categories = normalizeJenisList(ev);
  const { startDate } = getEventDateBounds(ev);
  const distances = getEventDistances(ev);
  const minPrice = getEventMinPrice(ev);
  const statusTag = getEventStatusTag(ev);

  return {
    id: ev.id,
    slug: ev.slug,
    title: ev.judul,
    date: startDate,
    category: categories[0] || ev.jenis || "Event",
    categories,
    location: ev.alamat,
    area: ev.area,
    distances: distances.join(" · "),
    price: minPrice,
    isOpen: isEventRegistrationOpen(ev),
    isPast: statusTag.label === "Selesai",
    statusTag,
    description: ev.deskripsi,
    poster: ev.poster,
  };
}

interface EventCardProps {
  event: EventItem | EventData;
  colorIndex?: number;
}

const BG_GRADIENTS = ["ph1", "ph2", "ph3"];

export default function EventCard({
  event: rawEvent,
  colorIndex = 0,
}: EventCardProps) {
  const event: EventItem =
    "judul" in rawEvent ? formatEventToItem(rawEvent) : rawEvent;

  // Format tanggal WIB: Min, 24 Nov 2026 (atau "Jadwal belum diumumkan" bila kosong)
  const dateObj =
    event.date instanceof Date
      ? event.date
      : event.date
      ? new Date(event.date)
      : null;

  const formattedDate = (() => {
    if (!dateObj || isNaN(dateObj.getTime())) {
      return "Jadwal belum diumumkan";
    }
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      weekday: "short",
    }).formatToParts(dateObj);
    const map: Record<string, string> = {};
    for (const p of parts) map[p.type] = p.value;
    const daysMap: Record<string, string> = {
      Sun: "Min",
      Mon: "Sen",
      Tue: "Sel",
      Wed: "Rab",
      Thu: "Kam",
      Fri: "Jum",
      Sat: "Sab",
    };
    const monthsShort = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "Mei",
      "Jun",
      "Jul",
      "Agu",
      "Sep",
      "Okt",
      "Nov",
      "Des",
    ];
    return `${daysMap[map.weekday] || ""}, ${Number(map.day)} ${
      monthsShort[Number(map.month) - 1] || ""
    } ${map.year}`;
  })();

  const href =
    event.href || (event.slug ? `/event/${event.slug}` : `/event/${event.id ?? 1}`);
  const bgClass = BG_GRADIENTS[colorIndex % BG_GRADIENTS.length];
  const hasRealPoster =
    !!event.poster &&
    (event.poster.startsWith("http") ||
      event.poster.startsWith("/") ||
      event.poster.startsWith("data:"));

  const categories =
    event.categories && event.categories.length > 0
      ? event.categories
      : event.category
      ? [event.category]
      : [];

  return (
    <article className="card">
      <Link href={href} style={{ color: "inherit", display: "contents" }}>
        {/* Poster Event (rasio 4:5) atau blok warna gradient tanpa emoji/ikon */}
        <div
          className={`poster ${bgClass}`}
          role="img"
          aria-label={`Poster ${event.title}`}
        >
          {hasRealPoster ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={event.poster} alt={`Poster ${event.title}`} />
          ) : null}
        </div>

        {/* Konten Kartu */}
        <div className="cb">
          {/* Badge Tanggal */}
          <span className="dp">
            <Calendar size={14} aria-hidden="true" />
            {formattedDate}
          </span>

          {/* Label Jenis Event, Harga Gratis, & Status */}
          <div>
            {categories.map((cat) => (
              <span key={cat} className="lb">
                {cat}
              </span>
            ))}
            {event.price === 0 && <span className="lb g">Gratis</span>}
            {event.statusLabel ? (
              <span className={`lb ${event.statusTone || "o"}`}>
                {event.statusLabel}
              </span>
            ) : event.statusTag ? (
              <span className={`lb ${event.statusTag.tone}`}>
                {event.statusTag.label}
              </span>
            ) : event.isPast ? (
              <span className="lb x">Selesai</span>
            ) : event.isOpen ? (
              <span className="lb g">Pendaftaran Buka</span>
            ) : (
              <span className="lb x">Pendaftaran Tutup</span>
            )}
          </div>

          {/* Judul Event */}
          <h3>{event.title}</h3>

          {/* Harga mulai dari atau Gratis */}
          <span className="loc">
            <b>
              {event.price > 0
                ? `Mulai dari Rp${event.price.toLocaleString("id-ID")}`
                : "Gratis"}
            </b>
          </span>

          {/* Lokasi & Deskripsi Singkat */}
          <p>
            {event.location ? `${event.location}, ` : ""}
            {event.area ? `${event.area}. ` : ""}
            {event.description || ""}
          </p>

          {/* Tombol Aksi */}
          <span className="btn sm">Lihat Selengkapnya</span>
        </div>
      </Link>
    </article>
  );
}
