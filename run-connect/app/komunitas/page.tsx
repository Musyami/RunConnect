"use client";

// app/komunitas/page.tsx
// Halaman Direktori Komunitas Lari sesuai PRD3 & prototype/Run_Connect.html.
// Mendukung filter area serta filter hari, jarak, dan pace yang membaca semua sesi jadwal komunitas.

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import BannerCarousel from "@/components/BannerCarousel";
import KomunitasCard from "@/components/KomunitasCard";
import Pagination, { useCardsPerPage } from "@/components/Pagination";
import { EmptyState, ErrorState } from "@/components/StateDisplay";
import { fetchPublishedKomunitas } from "@/lib/supabase/queries";
import { useSupabaseRealtime } from "@/lib/supabase/realtime";
import { KomunitasData } from "@/data";
import { trackFilter } from "@/lib/track";
import {
  formatKomunitasScheduleSummary,
  getAvailableKomunitasDays,
  getAvailableKomunitasDistances,
  getAvailableKomunitasPaces,
  matchesKomunitasScheduleFilters,
  normalizeJadwalList,
} from "@/lib/komunitas-utils";

const AREA_OPTIONS = [
  "Semua area",
  "Surabaya Barat",
  "Surabaya Timur",
  "Surabaya Pusat",
  "Surabaya Selatan",
  "Surabaya Utara",
];

export default function KomunitasPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedArea, setSelectedArea] = useState("Semua area");
  const [selectedDay, setSelectedDay] = useState("Semua hari");
  const [selectedDistance, setSelectedDistance] = useState("Semua jarak");
  const [selectedPace, setSelectedPace] = useState("Semua pace");
  const [komunitasList, setKomunitasList] = useState<KomunitasData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const perPage = useCardsPerPage();
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedArea, selectedDay, selectedDistance, selectedPace]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(false);

    try {
      const data = await fetchPublishedKomunitas();
      setKomunitasList(data || []);
    } catch {
      setLoadError(true);
      setKomunitasList([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useSupabaseRealtime(["komunitas"], loadData);

  // Catat pemakaian pencarian nama komunitas setelah pengguna berhenti mengetik 800 ms
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) return;
    const timer = setTimeout(() => {
      trackFilter("/komunitas", "cari", q);
    }, 800);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Opsi filter Hari, Jarak, dan Pace dari semua sesi jadwal komunitas yang tersedia
  const dayOptions = useMemo(() => {
    return ["Semua hari", ...getAvailableKomunitasDays(komunitasList)];
  }, [komunitasList]);

  const distanceOptions = useMemo(() => {
    return ["Semua jarak", ...getAvailableKomunitasDistances(komunitasList)];
  }, [komunitasList]);

  const paceOptions = useMemo(() => {
    return ["Semua pace", ...getAvailableKomunitasPaces(komunitasList)];
  }, [komunitasList]);

  // Filter komunitas berdasarkan nama, area, hari, jarak, dan pace di semua jadwal
  const filteredKomunitas = useMemo(() => {
    return komunitasList.filter((k) => {
      if (selectedArea !== "Semua area" && k.area !== selectedArea) {
        return false;
      }
      if (
        searchQuery.trim() !== "" &&
        !k.nama.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      const sessions = normalizeJadwalList(
        k as unknown as Record<string, unknown>
      );
      return matchesKomunitasScheduleFilters(sessions, {
        day: selectedDay,
        distance: selectedDistance,
        pace: selectedPace,
      });
    });
  }, [
    komunitasList,
    searchQuery,
    selectedArea,
    selectedDay,
    selectedDistance,
    selectedPace,
  ]);

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedArea("Semua area");
    setSelectedDay("Semua hari");
    setSelectedDistance("Semua jarak");
    setSelectedPace("Semua pace");
  };

  return (
    <main>
      {/* Banner Carousel Komunitas (membaca dari Supabase header_slides secara realtime) */}
      <BannerCarousel pageKey="komunitas" />

      <div className="w">
        <section className="s">
          <h2 style={{ marginBottom: "6px" }}>Komunitas Lari</h2>
          <p className="dsc">
            Daftar komunitas lari di Surabaya dan sekitarnya. Pilih salah satu
            kartu, lalu klik Lihat Selengkapnya untuk jadwal latihan, jarak,
            dan cara bergabung.
          </p>

          {/* Banner Galat bila gagal hubungi database */}
          {loadError && (
            <div
              style={{
                background: "#FDE7E7",
                color: "#B3261E",
                padding: "10px 16px",
                borderRadius: "10px",
                fontSize: "14px",
                marginBottom: "16px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span>Gagal memuat data komunitas dari database.</span>
              <button
                type="button"
                className="btn sm"
                style={{ background: "#B3261E" }}
                onClick={loadData}
              >
                Coba Lagi
              </button>
            </div>
          )}

          {/* Bar Pencarian & Filter (Area, Hari, Jarak, Pace membaca semua sesi jadwal) */}
          <div className="bar">
            <input
              type="text"
              className="in"
              placeholder="Cari nama komunitas"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Cari nama komunitas"
            />

            <select
              className="se"
              value={selectedArea}
              onChange={(e) => {
                setSelectedArea(e.target.value);
                trackFilter("/komunitas", "area", e.target.value);
              }}
              aria-label="Filter area komunitas"
            >
              {AREA_OPTIONS.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>

            <select
              className="se"
              value={selectedDay}
              onChange={(e) => {
                setSelectedDay(e.target.value);
                trackFilter("/komunitas", "hari", e.target.value);
              }}
              aria-label="Filter hari latihan"
            >
              {dayOptions.map((day) => (
                <option key={day} value={day}>
                  {day}
                </option>
              ))}
            </select>

            <select
              className="se"
              value={selectedDistance}
              onChange={(e) => {
                setSelectedDistance(e.target.value);
                trackFilter("/komunitas", "jarak", e.target.value);
              }}
              aria-label="Filter jarak latihan"
            >
              {distanceOptions.map((dist) => (
                <option key={dist} value={dist}>
                  {dist}
                </option>
              ))}
            </select>

            <select
              className="se"
              value={selectedPace}
              onChange={(e) => {
                setSelectedPace(e.target.value);
                trackFilter("/komunitas", "pace", e.target.value);
              }}
              aria-label="Filter pace latihan"
            >
              {paceOptions.map((pace) => (
                <option key={pace} value={pace}>
                  {pace}
                </option>
              ))}
            </select>
          </div>

          {/* Keadaan Memuat, Kosong, atau Grid Komunitas */}
          <div id="lst" />
          {loading ? (
            <div className="empty">Memuat daftar komunitas...</div>
          ) : loadError && komunitasList.length === 0 ? (
            <ErrorState
              message="Gagal memuat data komunitas dari database."
              onRetry={loadData}
            />
          ) : filteredKomunitas.length > 0 ? (() => {
            const totalPages = Math.max(1, Math.ceil(filteredKomunitas.length / perPage));
            const safePage = Math.min(currentPage, totalPages);
            const pagedKomunitas = filteredKomunitas.slice(
              (safePage - 1) * perPage,
              safePage * perPage
            );
            return (
              <>
                <div className="grid">
                  {pagedKomunitas.map((k, i) => {
                    const sessions = normalizeJadwalList(
                      k as unknown as Record<string, unknown>
                    );
                    return (
                      <KomunitasCard
                        key={k.id}
                        colorIndex={(safePage - 1) * perPage + i}
                        komunitas={{
                          id: k.id,
                          slug: k.slug,
                          name: k.nama,
                          area: k.area,
                          kecamatan: k.kecamatan,
                          memberCount: k.jumlah_anggota,
                          membershipType: k.keanggotaan,
                          scheduleSummary:
                            formatKomunitasScheduleSummary(sessions),
                          description: k.deskripsi,
                          foto: k.foto,
                        }}
                      />
                    );
                  })}
                </div>
                <Pagination
                  totalItems={filteredKomunitas.length}
                  currentPage={safePage}
                  perPage={perPage}
                  onPageChange={setCurrentPage}
                />
              </>
            );
          })() : komunitasList.length === 0 ? (
            <EmptyState
              title="Belum ada data"
              message="Belum ada komunitas di Run Connect. Punya komunitas lari atau tahu komunitasnya? Usulkan lewat tombol di bawah."
              actionText="Usulkan Komunitas"
              onAction={() => router.push("/daftar/komunitas")}
            />
          ) : (
            <EmptyState
              title="Belum ada hasil yang cocok"
              message="Coba ubah atau hapus filter."
              actionText="Reset filter"
              onAction={handleResetFilters}
            />
          )}
        </section>
      </div>
    </main>
  );
}
