"use client";

// app/tempat-lari/page.tsx
// Halaman Peta Tempat Lari di Surabaya sesuai spesifikasi PRD Halaman 14 dan prototipe reference/Run_Connect.html.
// Menggunakan Leaflet + Esri World Street Map dengan tata letak dua panel:
// Sidebar daftar di kiri dan peta dunia nyata di kanan. Card detail lengkap di bawah peta.

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import BannerCarousel from "@/components/BannerCarousel";
import { Chips } from "@/components/FilterBar";
import MultiParagraphText from "@/components/MultiParagraphText";
import { TempatLariData } from "@/data";
import { fetchPublishedTempatLari } from "@/lib/supabase/queries";
import { useSupabaseRealtime } from "@/lib/supabase/realtime";
import { useAuth } from "@/context/AuthContext";
import { trackFilter } from "@/lib/track";
import {
  HARI_7,
  formatDotsTime,
  getCurrentKeramaian,
  getTodayOpeningHoursText,
  formatParkirDetailParts,
} from "@/lib/tempat-lari-utils";

// Import peta Leaflet secara dinamis (ssr: false) agar tidak dieksekusi di server
const TempatLariMap = dynamic(() => import("@/components/TempatLariMap"), {
  ssr: false,
  loading: () => (
    <div
      style={{
        height: "100%",
        minHeight: "360px",
        display: "grid",
        placeItems: "center",
        background: "#DCEBFA",
        color: "var(--b1)",
        fontWeight: 600,
      }}
    >
      Memuat peta Surabaya...
    </div>
  ),
});

const KERAMAIAN_CHIPS = ["Semua", "Sepi", "Sedang", "Ramai"];
const AREA_CHIPS = [
  "Semua Area",
  "Surabaya Barat",
  "Surabaya Timur",
  "Surabaya Pusat",
  "Surabaya Selatan",
  "Surabaya Utara",
];

const KERAMAIAN_COLORS: Record<string, string> = {
  sepi: "#1FA85A",
  sedang: "#1D63D8",
  ramai: "#E85D04",
};

export default function TempatLariPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [places, setPlaces] = useState<TempatLariData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedKeramaian, setSelectedKeramaian] = useState("Semua");
  const [selectedArea, setSelectedArea] = useState("Semua Area");
  const [selectedPlace, setSelectedPlace] = useState<TempatLariData | null>(null);

  // Status buka/tutup sidebar (terbuka di laptop >= 1024px, tertutup di HP)
  const [sidebarOpen, setSidebarOpen] = useState(true);
  // Popup kartu putih kustom di atas peta saat pin atau tempat dipilih
  const [popupOpen, setPopupOpen] = useState(false);

  // Toast pesan notifikasi
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchPublishedTempatLari();
      setPlaces(data || []);
      setSelectedPlace((prev) => {
        if (!data || data.length === 0) return null;
        if (!prev) return data[0];
        const exists = data.find((d) => d.id === prev.id);
        return exists || data[0];
      });
    } catch (err) {
      console.error("Gagal memuat tempat lari dari database:", err);
      setPlaces([]);
      setSelectedPlace(null);
      setLoadError("Gagal memuat data tempat lari terbaru dari database.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useSupabaseRealtime(["tempat_lari"], loadData);

  useEffect(() => {
    // Pada saat pertama dimuat di client, cek lebar layar
    if (typeof window !== "undefined") {
      setSidebarOpen(window.innerWidth >= 1024);
    }
  }, []);

  // Catat pemakaian pencarian nama tempat lari setelah pengguna berhenti mengetik 800 ms
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) return;
    const timer = setTimeout(() => {
      trackFilter("/tempat-lari", "cari", q);
    }, 800);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2500);
  };

  // Filter daftar tempat lari dari state database berdasarkan keramaian waktu saat ini
  const filteredPlaces = useMemo(() => {
    return places.filter((p) => {
      // Filter Keramaian mengikuti waktu saat ini (WIB)
      if (
        selectedKeramaian !== "Semua" &&
        getCurrentKeramaian(p) !== selectedKeramaian.toLowerCase()
      ) {
        return false;
      }
      // Filter Area
      if (selectedArea !== "Semua Area" && p.area !== selectedArea) {
        return false;
      }
      // Pencarian Teks Nama
      if (
        searchQuery.trim() !== "" &&
        !p.nama.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [places, searchQuery, selectedKeramaian, selectedArea]);

  // Handler tombol "Sarankan Perubahan"
  const handleSuggestChange = (place: TempatLariData) => {
    if (user && user.role === "lari") {
      router.push(`/saran?nama=${encodeURIComponent(place.nama)}`);
    } else {
      showToast("Masuk sebagai Pengguna Lari dulu.");
      router.push(
        `/masuk?role=lari&return=${encodeURIComponent(`/saran?nama=${place.nama}`)}`
      );
    }
  };

  return (
    <main>
      {/* Toast Notifikasi */}
      {toastMessage && (
        <div className="toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}

      {/* Banner Carousel Tempat Lari (membaca dari Supabase header_slides secara realtime) */}
      <BannerCarousel pageKey="tempat-lari" />

      <div className="w">
        <section className="s tpl">
          {/* Banner Error jika database terkendala */}
          {loadError && (
            <div
              style={{
                background: "#FEF2F2",
                border: "1px solid #FCA5A5",
                borderRadius: "10px",
                padding: "10px 14px",
                marginBottom: "16px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                fontSize: "14px",
                color: "#991B1B",
              }}
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => loadData()}
                style={{
                  background: "#EF4444",
                  color: "#fff",
                  border: "none",
                  borderRadius: "6px",
                  padding: "4px 10px",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Coba lagi
              </button>
            </div>
          )}

          {/* Wadah Dua Panel: Sidebar di Kiri, Peta di Kanan */}
          <div className={`tl ${sidebarOpen ? "" : "nosb"}`}>
            {/* Sidebar Daftar Tempat Lari */}
            <aside className="sb">
              {/* Header Sidebar dengan Lencana Jumlah */}
              <div className="sbh">
                <h2>Tempat Lari di Surabaya</h2>
                <span className="bdg">{filteredPlaces.length}</span>
              </div>
              <p className="dsc">
                Peta tempat lari di Surabaya dan sekitarnya. Pilih satu tempat
                di daftar atau titik di peta, lalu buka detailnya untuk jam
                buka, parkir, dan petunjuk arah.
              </p>

              {/* Input Pencarian */}
              <input
                type="text"
                className="in"
                placeholder="Cari tempat lari..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Cari tempat lari"
              />

              {/* Chip Filter Keramaian */}
              <Chips
                items={KERAMAIAN_CHIPS}
                selectedItem={selectedKeramaian}
                onSelect={(val) => {
                  setSelectedKeramaian(val);
                  trackFilter("/tempat-lari", "keramaian", val);
                }}
              />

              {/* Chip Filter Area */}
              <Chips
                items={AREA_CHIPS}
                selectedItem={selectedArea}
                onSelect={(val) => {
                  setSelectedArea(val);
                  trackFilter("/tempat-lari", "area", val);
                }}
              />

              {/* Daftar Scroll Tempat Lari */}
              <div className="pl">
                {loading ? (
                  <div style={{ padding: "24px 16px", textAlign: "center", color: "var(--t3)" }}>
                    <div className="spin" style={{ margin: "0 auto 8px" }} />
                    <p style={{ fontSize: "13px" }}>Memuat tempat lari...</p>
                  </div>
                ) : filteredPlaces.length > 0 ? (
                  filteredPlaces.map((p) => {
                    const isSelected = selectedPlace?.id === p.id;
                    const crowd = getCurrentKeramaian(p);
                    const todayHours = getTodayOpeningHoursText(p);
                    return (
                      <div
                        key={p.id}
                        className={`pi ${isSelected ? "sel" : ""}`}
                        onClick={() => {
                          setSelectedPlace(p);
                          setPopupOpen(true);
                        }}
                        role="button"
                        tabIndex={0}
                        aria-label={`Pilih ${p.nama}`}
                      >
                        {/* Lingkaran Warna Keramaian Waktu Saat Ini */}
                        <span
                          className="ic2"
                          style={{
                            background: KERAMAIAN_COLORS[crowd] || "#9AA6BA",
                          }}
                        >
                          📍
                        </span>
                        <div>
                          <b>{p.nama}</b>
                          {p.alamat && <small>{p.alamat}</small>}
                          <div style={{ marginTop: "4px" }}>
                            <span
                              className={`lb ${
                                crowd === "sepi"
                                  ? "g"
                                  : crowd === "ramai"
                                  ? "o"
                                  : crowd === "sedang"
                                  ? ""
                                  : "x"
                              }`}
                            >
                              {crowd || "belum ada data"}
                            </span>
                            {todayHours && <span className="lb">{todayHours}</span>}
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : loadError && places.length === 0 ? (
                  <div className="empty" style={{ padding: "20px 12px" }}>
                    <h3 style={{ color: "#C62828" }}>Gagal memuat data</h3>
                    <p>{loadError}</p>
                    <button type="button" className="btn sm" onClick={loadData}>
                      Coba Lagi
                    </button>
                  </div>
                ) : places.length === 0 ? (
                  <div className="empty" style={{ padding: "20px 12px" }}>
                    <h3>Belum ada data</h3>
                    <p>
                      Belum ada tempat lari di Run Connect. Tahu tempat lari yang
                      nyaman? Usulkan lewat tombol di bawah.
                    </p>
                    <Link className="btn sm" href="/daftar/lokasi">
                      Usulkan Tempat Lari
                    </Link>
                  </div>
                ) : (
                  <div className="empty" style={{ padding: "20px 12px" }}>
                    <h3>Belum ada hasil yang cocok</h3>
                    <p>Coba ubah atau hapus filter.</p>
                  </div>
                )}
              </div>
            </aside>

            {/* Panel Peta Dunia Nyata (react-leaflet + Esri) dengan Petunjuk di Atas Peta */}
            <div className="mc">
              <p className="mhint">
                Ketuk pin di peta untuk melihat tempat, atau ketuk tempat di daftar untuk membuka rincian.
              </p>
              <div className="map">
                {/* Tombol Menu ☰ untuk Buka/Tutup Sidebar di Laptop */}
                <button
                  type="button"
                  className="mb"
                  onClick={() => setSidebarOpen((prev) => !prev)}
                  aria-label="Buka atau tutup daftar tempat lari"
                >
                  ☰
                </button>

                <TempatLariMap
                  places={filteredPlaces}
                  selectedPlace={selectedPlace}
                  onSelectPlace={(p) => {
                    setSelectedPlace(p);
                    setPopupOpen(true);
                  }}
                />

                {/* Popup Kartu Putih Bersudut Membulat Sesuai Prototipe */}
                {popupOpen && selectedPlace && (
                  <div className="pop">
                    <button
                      type="button"
                      className="x"
                      onClick={() => setPopupOpen(false)}
                      aria-label="Tutup"
                    >
                      ✕
                    </button>
                    <h3>{selectedPlace.nama}</h3>
                    {selectedPlace.alamat && (
                      <small className="mut">{selectedPlace.alamat}</small>
                    )}
                    {(() => {
                      const popupHours = getTodayOpeningHoursText(selectedPlace);
                      return popupHours ? (
                        <div className="row">
                          <b>Jam hari ini</b>
                          <span>{popupHours}</span>
                        </div>
                      ) : null;
                    })()}
                    <div
                      style={{
                        marginTop: "8px",
                        display: "flex",
                        gap: "8px",
                        flexWrap: "wrap",
                        alignItems: "center",
                      }}
                    >
                      {(selectedPlace.link_maps ||
                        (selectedPlace.lat && selectedPlace.lng)) && (
                        <a
                          className="btn sm"
                          target="_blank"
                          rel="noopener noreferrer"
                          href={
                            selectedPlace.link_maps ||
                            `https://www.google.com/maps/search/?api=1&query=${selectedPlace.lat},${selectedPlace.lng}`
                          }
                        >
                          Petunjuk Arah
                        </a>
                      )}
                      <button
                        type="button"
                        className="btn sm out"
                        onClick={() => handleSuggestChange(selectedPlace)}
                      >
                        Sarankan Perubahan
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Card Detail Tempat Lari Terpilih di Bawah Peta: Foto di atas, 2 kolom di laptop */}
          {selectedPlace && (
            <div className="box dc">
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                {/* Foto Tempat di Atas (semua tampilan) */}
                <div
                  className={`im ${selectedPlace.foto && selectedPlace.foto.startsWith("ph") ? selectedPlace.foto : "ph2"}`}
                  style={{
                    width: "100%",
                    aspectRatio: "16/9",
                    borderRadius: "12px",
                  }}
                  role="img"
                  aria-label={`Foto ${selectedPlace.nama}`}
                >
                  {selectedPlace.foto &&
                  (selectedPlace.foto.startsWith("http") ||
                    selectedPlace.foto.startsWith("/") ||
                    selectedPlace.foto.startsWith("data:")) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={selectedPlace.foto} alt={`Foto ${selectedPlace.nama}`} />
                  ) : null}
                </div>

                {/* Rincian Tempat Lari di Bawah Foto */}
                <div style={{ flex: "1", minWidth: "220px" }}>
                  <h2 style={{ fontSize: "22px", marginBottom: "6px" }}>
                    {selectedPlace.nama}
                  </h2>

                  {/* Badge Keramaian Saat Ini */}
                  {(() => {
                    const selectedCrowd = getCurrentKeramaian(selectedPlace);
                    return (
                      <div style={{ marginBottom: "10px" }}>
                        <span
                          className={`lb ${
                            selectedCrowd === "sepi"
                              ? "g"
                              : selectedCrowd === "ramai"
                              ? "o"
                              : selectedCrowd === "sedang"
                              ? ""
                              : "x"
                          }`}
                        >
                          Keramaian sekarang: {selectedCrowd || "belum ada data"}
                        </span>
                      </div>
                    );
                  })()}

                  {/* Rincian 2 Kolom di Laptop (>= 1024px), 1 Kolom di HP/Tablet */}
                  <div className="pdt">
                    {/* Kolom Kiri: Keramaian, Alamat, Area, Jam buka */}
                    <div className="pc1">
                      {selectedPlace.keramaian_jadwal &&
                        selectedPlace.keramaian_jadwal.length > 0 && (
                          <div className="row">
                            <b>Keramaian</b>
                            <div>
                              {selectedPlace.keramaian_jadwal.map((item, idx) => (
                                <div key={idx}>
                                  {item.w}: {item.k}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                      {(selectedPlace.alamat || selectedPlace.link_maps) && (
                        <div className="row">
                          <b>Alamat</b>
                          <span>
                            {selectedPlace.alamat}{" "}
                            {selectedPlace.link_maps && (
                              <a
                                target="_blank"
                                rel="noopener noreferrer"
                                href={selectedPlace.link_maps}
                              >
                                Link Google Maps
                              </a>
                            )}
                          </span>
                        </div>
                      )}

                      {(() => {
                        const areaText = [
                          selectedPlace.area,
                          selectedPlace.kecamatan ? `Kec. ${selectedPlace.kecamatan}` : "",
                          selectedPlace.kabupaten,
                        ]
                          .filter(Boolean)
                          .join(" · ");
                        if (!areaText) return null;
                        return (
                          <div className="row">
                            <b>Area</b>
                            <span>{areaText}</span>
                          </div>
                        );
                      })()}

                      {(() => {
                        const weekly = selectedPlace.jam_buka_mingguan;
                        const hasWeekly =
                          weekly &&
                          HARI_7.some((h) => weekly[h]?.x || weekly[h]?.a || weekly[h]?.z);
                        if (hasWeekly && weekly) {
                          return (
                            <div className="row">
                              <b>Jam buka</b>
                              <table className="tbl2">
                                <tbody>
                                  {HARI_7.map((h) => {
                                    const d = weekly[h];
                                    if (!d || (!d.x && !d.a && !d.z)) return null;
                                    const val = d.x
                                      ? "Tutup"
                                      : d.a && d.z
                                      ? `${formatDotsTime(d.a)}–${formatDotsTime(d.z)}`
                                      : formatDotsTime(d.a);
                                    return (
                                      <tr key={h}>
                                        <td>{h}</td>
                                        <td>:</td>
                                        <td>{val}</td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          );
                        }
                        if (selectedPlace.jam_buka && selectedPlace.jam_tutup) {
                          return (
                            <div className="row">
                              <b>Jam buka</b>
                              <span>
                                {formatDotsTime(selectedPlace.jam_buka)}–
                                {formatDotsTime(selectedPlace.jam_tutup)}
                              </span>
                            </div>
                          );
                        }
                        return null;
                      })()}
                    </div>

                    {/* Kolom Kanan: Parkir dan Fasilitas */}
                    <div className="pc2">
                      {(() => {
                        const parkirItems = (selectedPlace.parkir_list || []).filter(
                          (v) => v.n && v.av
                        );
                        if (parkirItems.length > 0) {
                          return (
                            <div className="row">
                              <b>Parkir</b>
                              <table className="tbl2">
                                <tbody>
                                  {parkirItems.map((v, idx) => {
                                    const { harga, stnk } = formatParkirDetailParts(v);
                                    return (
                                      <tr key={idx}>
                                        <td>{v.n}</td>
                                        <td>:</td>
                                        <td>{harga}</td>
                                        <td>{stnk ? ":" : ""}</td>
                                        <td>{stnk}</td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          );
                        }
                        if (selectedPlace.parkir_tipe) {
                          return (
                            <div className="row">
                              <b>Parkir</b>
                              <span>
                                {selectedPlace.parkir_tipe === "Gratis"
                                  ? "Gratis"
                                  : `Berbayar Rp ${selectedPlace.parkir_tarif.toLocaleString("id-ID")}${selectedPlace.parkir_stnk ? " · perlu STNK" : " · tanpa STNK"}`}
                              </span>
                            </div>
                          );
                        }
                        return null;
                      })()}

                      {selectedPlace.fasilitas.length > 0 && (
                        <div className="row">
                          <b>Fasilitas</b>
                          <ul style={{ margin: 0, paddingLeft: "18px", listStyle: "disc" }}>
                            {selectedPlace.fasilitas.map((f, i) => (
                              <li key={i}>{f}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Catatan selebar penuh di bawah */}
                  {selectedPlace.catatan && selectedPlace.catatan.trim() !== "" && (
                    <div className="row">
                      <b>Catatan</b>
                      <MultiParagraphText
                        text={selectedPlace.catatan}
                        style={{ flex: 1 }}
                      />
                    </div>
                  )}

                  {/* Tombol Aksi di Bawah Detail */}
                  <div
                    style={{
                      marginTop: "12px",
                      display: "flex",
                      gap: "8px",
                      flexWrap: "wrap",
                    }}
                  >
                    {(selectedPlace.link_maps ||
                      (selectedPlace.lat && selectedPlace.lng)) && (
                      <a
                        className="btn sm"
                        target="_blank"
                        rel="noopener noreferrer"
                        href={
                          selectedPlace.link_maps ||
                          `https://www.google.com/maps/search/?api=1&query=${selectedPlace.lat},${selectedPlace.lng}`
                        }
                      >
                        Petunjuk Arah
                      </a>
                    )}
                    <button
                      type="button"
                      className="btn sm out"
                      onClick={() => handleSuggestChange(selectedPlace)}
                    >
                      Sarankan Perubahan
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
