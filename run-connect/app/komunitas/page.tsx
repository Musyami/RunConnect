"use client";

// app/komunitas/page.tsx
// Halaman Direktori Komunitas Lari sesuai spesifikasi PRD2 dan prototipe reference/Run_Connect.html.
// Membaca data komunitas berstatus 'dipublikasikan' dari database Supabase.

import React, { useState, useEffect, useMemo, useCallback } from "react";
import BannerCarousel from "@/components/BannerCarousel";
import KomunitasCard from "@/components/KomunitasCard";
import { EmptyState } from "@/components/StateDisplay";
import { fetchPublishedKomunitas } from "@/lib/supabase/queries";
import { KomunitasData, sampleKomunitas, sampleBanners } from "@/data";
import { trackFilter } from "@/lib/track";

const AREA_OPTIONS = [
  "Semua area",
  "Surabaya Barat",
  "Surabaya Timur",
  "Surabaya Pusat",
  "Surabaya Selatan",
  "Surabaya Utara",
];

export default function KomunitasPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedArea, setSelectedArea] = useState("Semua area");
  const [komunitasList, setKomunitasList] = useState<KomunitasData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(false);

    try {
      const data = await fetchPublishedKomunitas();
      if (data && data.length > 0) {
        setKomunitasList(data);
      } else {
        setKomunitasList(sampleKomunitas);
      }
    } catch {
      setLoadError(true);
      setKomunitasList(sampleKomunitas);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Catat pemakaian pencarian nama komunitas setelah pengguna berhenti mengetik 800 ms
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) return;
    const timer = setTimeout(() => {
      trackFilter("/komunitas", "cari", q);
    }, 800);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Filter komunitas berdasarkan nama dan area
  const filteredKomunitas = useMemo(() => {
    return komunitasList.filter((k) => {
      // Filter Area
      if (selectedArea !== "Semua area" && k.area !== selectedArea) {
        return false;
      }
      // Filter Pencarian Nama
      if (
        searchQuery.trim() !== "" &&
        !k.nama.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [komunitasList, searchQuery, selectedArea]);

  return (
    <main>
      {/* Banner Carousel Komunitas */}
      <BannerCarousel slides={sampleBanners.komunitas} />

      <div className="w">
        <section className="s">
          <h2 style={{ marginBottom: "12px" }}>Komunitas Lari</h2>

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
              <span>Gagal memuat dari database. Menampilkan data cadangan.</span>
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

          {/* Bar Pencarian Nama & Satu Filter Area */}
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
          </div>

          {/* Keadaan Memuat, Kosong, atau Grid Komunitas */}
          {loading ? (
            <div className="empty">Memuat daftar komunitas...</div>
          ) : filteredKomunitas.length > 0 ? (
            <div className="grid">
              {filteredKomunitas.map((k, i) => (
                <KomunitasCard
                  key={k.id}
                  colorIndex={i}
                  komunitas={{
                    id: k.id,
                    slug: k.slug,
                    name: k.nama,
                    area: k.area,
                    kecamatan: k.kecamatan,
                    memberCount: k.jumlah_anggota,
                    membershipType: k.keanggotaan,
                    description: k.deskripsi,
                  }}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title="Tidak ada komunitas ditemukan"
              message="Coba ubah kata kunci pencarian atau pilih area lain di Surabaya."
              actionText="Reset Pencarian"
              onAction={() => {
                setSearchQuery("");
                setSelectedArea("Semua area");
              }}
            />
          )}
        </section>
      </div>
    </main>
  );
}
