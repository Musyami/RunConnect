"use client";

// components/EventList.tsx
// Satu komponen daftar terpadu untuk semua variasi halaman daftar event:
// 1. /event (Semua Event)
// 2. /event/minggu-ini (Event Minggu Ini - dikelompokkan per hari)
// 3. /event/bulan-ini (Event Bulan Ini - kalender tanpa navigasi bulan)
// 4. /event/kalender/[tahun] (Kalender tahunan dengan navigasi bulan Januari–Desember)
// Mendukung filter jenis event dinamis & filter jarak otomatis dari data (PRD3).

import React, { useState, useMemo, useCallback, useEffect } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import BannerCarousel from "@/components/BannerCarousel";
import FilterBar, { AREA_OPTIONS } from "@/components/FilterBar";
import EventCard from "@/components/EventCard";
import CalendarGrid from "@/components/CalendarGrid";
import Pagination, { useCardsPerPage } from "@/components/Pagination";
import { EmptyState, ErrorState } from "@/components/StateDisplay";
import { EventData } from "@/data";
import { fetchEventJenis, fetchPublishedEvents } from "@/lib/supabase/queries";
import { useSupabaseRealtime } from "@/lib/supabase/realtime";
import { trackFilter } from "@/lib/track";
import {
  STANDARD_EVENT_JENIS,
  getAvailableEventDistances,
  getEventDateBounds,
  getEventDistances,
  getEventMinPrice,
  isEventRegistrationOpen,
  normalizeJenisList,
} from "@/lib/event-utils";

export type EventListMode = "semua" | "minggu-ini" | "bulan-ini" | "kalender";

interface EventListProps {
  initialEvents: EventData[];
  initialError?: boolean;
  mode: EventListMode;
  year?: number;
}

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export default function EventList({
  initialEvents,
  initialError = false,
  mode,
  year: propYear,
}: EventListProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [events, setEvents] = useState<EventData[]>(initialEvents);
  const [jenisFromDb, setJenisFromDb] = useState<string[]>([
    ...STANDARD_EVENT_JENIS,
  ]);
  const [loadError, setLoadError] = useState<boolean>(initialError);

  useEffect(() => {
    setEvents(initialEvents);
  }, [initialEvents]);

  useEffect(() => {
    setLoadError(initialError);
  }, [initialError]);

  const refreshEvents = useCallback(async () => {
    try {
      const [fresh, freshJenis] = await Promise.all([
        fetchPublishedEvents(),
        fetchEventJenis().catch(() => [...STANDARD_EVENT_JENIS]),
      ]);
      setEvents(fresh);
      setJenisFromDb(freshJenis);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    fetchEventJenis()
      .then((list) => setJenisFromDb(list))
      .catch(() => {
        // Pakai bawaan jika query jenis gagal
      });
  }, []);

  useSupabaseRealtime(["events", "event_jenis"], refreshEvents);

  // Ambil nilai filter dari URL Search Params
  const paramJenis = searchParams.get("jenis") || "Semua";
  const paramArea = searchParams.get("area") || "Semua lokasi";
  const paramGratis = searchParams.get("gratis") === "true";
  const paramBuka = searchParams.get("buka") === "true";
  const paramJarak = searchParams.get("jarak") || "Semua jarak";

  // Kategori jenis event dinamis (bawaan + database + yang sedang dipakai event aktif)
  const categoryOptions = useMemo(() => {
    const seen = new Set<string>();
    const merged: string[] = ["Semua"];
    const addIfMissing = (val: string) => {
      const clean = val.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key) && key !== "semua") {
        seen.add(key);
        merged.push(clean);
      }
    };
    jenisFromDb.forEach(addIfMissing);
    events.forEach((ev) => normalizeJenisList(ev).forEach(addIfMissing));
    return merged;
  }, [jenisFromDb, events]);

  // Jarak unik otomatis dari data event (tiket berbeda di jarak yang sama tetap terhitung satu jarak)
  const distanceOptions = useMemo(() => {
    return ["Semua jarak", ...getAvailableEventDistances(events)];
  }, [events]);

  // State kalender & pagination
  const today = useMemo(() => new Date(), []);
  const initialYear = propYear || today.getFullYear();
  const calYear = initialYear;
  const [calMonth, setCalMonth] = useState(
    mode === "kalender" && propYear === 2027 ? 0 : today.getMonth()
  );
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const perPage = useCardsPerPage();
  const [currentPage, setCurrentPage] = useState(1);

  // Kembali ke halaman 1 setiap kali filter berubah
  useEffect(() => {
    setCurrentPage(1);
  }, [paramJenis, paramArea, paramGratis, paramBuka, paramJarak]);

  // Catat penggunaan filter saat parameter diubah oleh pengguna
  const updateParams = useCallback(
    (key: string, value: string | boolean) => {
      const current = new URLSearchParams(Array.from(searchParams.entries()));
      if (
        !value ||
        value === "Semua" ||
        value === "Semua lokasi" ||
        value === "Semua jarak"
      ) {
        current.delete(key);
      } else {
        current.set(key, String(value));
      }
      const search = current.toString();
      const query = search ? `?${search}` : "";
      router.replace(`${pathname}${query}`, { scroll: false });

      trackFilter(pathname || "/event", key, value);
    },
    [searchParams, pathname, router]
  );

  // Filter event sesuai kriteria aktif
  const filteredEvents = useMemo(() => {
    return events
      .filter((ev) => {
        // 1. Filter Jenis Event (banyak jenis per event)
        if (paramJenis !== "Semua") {
          const evJenis = normalizeJenisList(ev);
          const matchJenis = evJenis.some(
            (j) => j.toLowerCase() === paramJenis.toLowerCase()
          );
          if (!matchJenis) return false;
        }
        // 2. Filter Area / Lokasi
        if (paramArea !== "Semua lokasi") {
          if (paramArea === "Kampus ITS") {
            if (
              !ev.alamat.toLowerCase().includes("its") &&
              ev.area !== "Kampus ITS"
            ) {
              return false;
            }
          } else if (ev.area !== paramArea) {
            return false;
          }
        }
        // 3. Filter Gratis
        if (paramGratis) {
          const minPrice = getEventMinPrice(ev);
          const hasFreeTier =
            minPrice === 0 || ev.biaya.some((b) => b.nominal === 0);
          if (!hasFreeTier) return false;
        }
        // 4. Filter Pendaftaran Dibuka
        if (paramBuka && !isEventRegistrationOpen(ev)) {
          return false;
        }
        // 5. Filter Jarak
        if (paramJarak !== "Semua jarak") {
          const evDistances = getEventDistances(ev);
          const hasDistance = evDistances.some(
            (d) => d.trim().toUpperCase() === paramJarak.trim().toUpperCase()
          );
          if (!hasDistance) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const da = getEventDateBounds(a).startDate;
        const db = getEventDateBounds(b).startDate;
        const ta = da ? da.getTime() : Number.MAX_SAFE_INTEGER;
        const tb = db ? db.getTime() : Number.MAX_SAFE_INTEGER;
        return ta - tb;
      });
  }, [events, paramJenis, paramArea, paramGratis, paramBuka, paramJarak]);

  // Reset semua filter
  const handleResetFilter = () => {
    router.replace(pathname, { scroll: false });
    setSelectedDay(null);
  };

  // Helper rentang tanggal minggu berjalan
  const { monday, sunday, fullWeekString } = useMemo(() => {
    const dayOfWeek = (today.getDay() + 6) % 7; // 0 = Senin, 6 = Minggu
    const mon = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - dayOfWeek
    );
    const sun = new Date(
      mon.getFullYear(),
      mon.getMonth(),
      mon.getDate() + 6
    );

    const fmt = (d: Date) =>
      d.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
      });

    return {
      monday: mon,
      sunday: sun,
      fullWeekString: `${fmt(mon)} – ${fmt(sun)} ${sun.getFullYear()}`,
    };
  }, [today]);

  // Event khusus minggu ini (untuk mode minggu-ini)
  const weekEvents = useMemo(() => {
    const endOfWeek = new Date(
      sunday.getFullYear(),
      sunday.getMonth(),
      sunday.getDate(),
      23,
      59,
      59
    );
    return filteredEvents.filter((ev) => {
      const { startDate } = getEventDateBounds(ev);
      if (!startDate) return false;
      return startDate >= monday && startDate <= endOfWeek;
    });
  }, [filteredEvents, monday, sunday]);

  // Kelompokkan per hari untuk mode minggu-ini
  const groupedWeekEvents = useMemo(() => {
    const groups: { dateString: string; dateObj: Date; items: EventData[] }[] =
      [];
    weekEvents.forEach((ev) => {
      const { startDate } = getEventDateBounds(ev);
      if (!startDate) return;
      const ds = startDate.toDateString();
      let grp = groups.find((g) => g.dateString === ds);
      if (!grp) {
        grp = { dateString: ds, dateObj: startDate, items: [] };
        groups.push(grp);
      }
      grp.items.push(ev);
    });
    return groups;
  }, [weekEvents]);

  // Event untuk mode bulan-ini atau kalender
  const monthEvents = useMemo(() => {
    const targetY = mode === "bulan-ini" ? today.getFullYear() : calYear;
    const targetM = mode === "bulan-ini" ? today.getMonth() : calMonth;
    return filteredEvents.filter((ev) => {
      const { startDate } = getEventDateBounds(ev);
      if (!startDate) return false;
      return (
        startDate.getFullYear() === targetY && startDate.getMonth() === targetM
      );
    });
  }, [filteredEvents, mode, today, calYear, calMonth]);

  // Event untuk tanggal terpilih di kalender
  const selectedDayEvents = useMemo(() => {
    if (selectedDay === null) return [];
    return monthEvents.filter((ev) => {
      const { startDate } = getEventDateBounds(ev);
      return startDate ? startDate.getDate() === selectedDay : false;
    });
  }, [monthEvents, selectedDay]);

  return (
    <main>
      {/* Banner Carousel Event (membaca dari Supabase header_slides secara realtime) */}
      <BannerCarousel pageKey="event" />

      <div className="w">
        <section className="s">
          {/* Header Judul Halaman */}
          {mode === "semua" && (
            <>
              <h2 style={{ marginBottom: "6px" }}>Semua Event</h2>
              <p className="dsc">
                Semua event lari di Surabaya dan sekitarnya. Pilih salah satu
                kartu, lalu klik Lihat Selengkapnya untuk jarak, biaya, dan
                cara daftar.
              </p>
            </>
          )}

          {mode === "minggu-ini" && (
            <>
              <h2>Jadwal event minggu ini</h2>
              <p className="mut" style={{ margin: "6px 0 14px" }}>
                {fullWeekString} · {weekEvents.length} event
              </p>
            </>
          )}

          {mode === "bulan-ini" && (
            <h2 style={{ marginBottom: "12px" }}>
              Event {MONTH_NAMES[today.getMonth()]} {today.getFullYear()}
            </h2>
          )}

          {mode === "kalender" && (
            <h2 style={{ marginBottom: "12px" }}>Kalender {calYear}</h2>
          )}

          {loadError && (
            <div style={{ marginBottom: "16px" }}>
              <ErrorState
                message="Gagal memuat data event dari database."
                onRetry={refreshEvents}
              />
            </div>
          )}

          {/* Bar Filter & Chip (Kategori & Jarak Otomatis dari Data) */}
          <FilterBar
            categories={categoryOptions}
            selectedCategory={paramJenis}
            onSelectCategory={(cat) => updateParams("jenis", cat)}
            isFree={paramGratis}
            onToggleFree={(f) => updateParams("gratis", f)}
            isOpen={paramBuka}
            onToggleOpen={(o) => updateParams("buka", o)}
            locations={AREA_OPTIONS}
            selectedLocation={paramArea}
            onSelectLocation={(l) => updateParams("area", l)}
            distances={distanceOptions}
            selectedDistance={paramJarak}
            onSelectDistance={(d) => updateParams("jarak", d)}
          />

          {/* Konten Mode: Minggu Ini */}
          {mode === "minggu-ini" && (
            <>
              {groupedWeekEvents.length > 0 ? (
                groupedWeekEvents.map((grp) => (
                  <div key={grp.dateString}>
                    <h3 className="dh">
                      {grp.dateObj.toLocaleDateString("id-ID", {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                      })}
                    </h3>
                    <div className="grid">
                      {grp.items.map((ev, i) => (
                        <EventCard key={ev.id} colorIndex={i} event={ev} />
                      ))}
                    </div>
                  </div>
                ))
              ) : events.length === 0 ? (
                <EmptyState
                  title="Belum ada data"
                  message="Belum ada event di Run Connect. Punya info event lari? Usulkan lewat tombol di bawah."
                  actionText="Usulkan Event"
                  onAction={() => router.push("/daftar/event")}
                />
              ) : (
                <EmptyState
                  title="Belum ada event minggu ini"
                  message="Coba lihat event di bulan ini atau hapus filter yang dipilih."
                  actionText="Lihat Bulan Ini"
                  onAction={() => router.push("/event/bulan-ini")}
                />
              )}
            </>
          )}

          {/* Konten Mode: Bulan Ini & Kalender Tahunan */}
          {(mode === "bulan-ini" || mode === "kalender") && (
            <>
              <CalendarGrid
                year={mode === "bulan-ini" ? today.getFullYear() : calYear}
                month={mode === "bulan-ini" ? today.getMonth() : calMonth}
                events={filteredEvents}
                selectedDay={selectedDay}
                onSelectDay={setSelectedDay}
                allowMonthChange={mode === "kalender"}
                onPrevMonth={() => {
                  setSelectedDay(null);
                  setCalMonth((m) => Math.max(0, m - 1));
                }}
                onNextMonth={() => {
                  setSelectedDay(null);
                  setCalMonth((m) => Math.min(11, m + 1));
                }}
              />

              {selectedDay !== null ? (
                <>
                  <h3 className="dh">
                    Event tanggal {selectedDay}{" "}
                    {MONTH_NAMES[mode === "bulan-ini" ? today.getMonth() : calMonth]}{" "}
                    {mode === "bulan-ini" ? today.getFullYear() : calYear}
                  </h3>
                  {selectedDayEvents.length > 0 ? (
                    <div className="grid">
                      {selectedDayEvents.map((ev, i) => (
                        <EventCard key={ev.id} colorIndex={i} event={ev} />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      title="Tidak ada event di tanggal ini"
                      message="Silakan pilih tanggal lain yang memiliki lencana angka event."
                    />
                  )}
                </>
              ) : (
                <>
                  {monthEvents.length > 0 ? (
                    <div className="grid">
                      {monthEvents.map((ev, i) => (
                        <EventCard key={ev.id} colorIndex={i} event={ev} />
                      ))}
                    </div>
                  ) : events.length === 0 ? (
                    <EmptyState
                      title="Belum ada data"
                      message="Belum ada event di Run Connect. Punya info event lari? Usulkan lewat tombol di bawah."
                      actionText="Usulkan Event"
                      onAction={() => router.push("/daftar/event")}
                    />
                  ) : (
                    <EmptyState
                      title="Belum ada event di bulan ini"
                      message="Coba ubah atau reset filter untuk melihat event lainnya."
                      actionText="Reset Filter"
                      onAction={handleResetFilter}
                    />
                  )}
                </>
              )}
            </>
          )}

          {/* Konten Mode: Semua Event */}
          {mode === "semua" && (() => {
            const totalPages = Math.max(1, Math.ceil(filteredEvents.length / perPage));
            const safePage = Math.min(currentPage, totalPages);
            const pagedEvents = filteredEvents.slice(
              (safePage - 1) * perPage,
              safePage * perPage
            );
            return (
              <>
                <div id="lst" />
                {filteredEvents.length > 0 ? (
                  <>
                    <div className="grid">
                      {pagedEvents.map((ev, i) => (
                        <EventCard
                          key={ev.id}
                          colorIndex={(safePage - 1) * perPage + i}
                          event={ev}
                        />
                      ))}
                    </div>
                    <Pagination
                      totalItems={filteredEvents.length}
                      currentPage={safePage}
                      perPage={perPage}
                      onPageChange={setCurrentPage}
                    />
                  </>
                ) : events.length === 0 ? (
                  <EmptyState
                    title="Belum ada data"
                    message="Belum ada event di Run Connect. Punya info event lari? Usulkan lewat tombol di bawah."
                    actionText="Usulkan Event"
                    onAction={() => router.push("/daftar/event")}
                  />
                ) : (
                  <EmptyState
                    title="Belum ada hasil yang cocok"
                    message="Coba ubah atau hapus filter untuk menemukan event lari."
                    actionText="Reset filter"
                    onAction={handleResetFilter}
                  />
                )}
              </>
            );
          })()}
        </section>
      </div>
    </main>
  );
}
