"use client";

// components/admin/AdminLocationPickerMap.tsx
// Komponen Peta Leaflet + Esri World Street Map untuk Formulir Lokasi Lari Admin
// Mendukung:
// - Pencarian alamat via Nominatim (hanya dipicu tombol "Cari" atau tombol Enter, maks 1 request per detik)
// - Klik peta untuk menaruh pin
// - Pin bisa digeser (draggable) dengan koordinat langsung terupdate
// - Sinkronisasi dua arah dengan nilai lat dan lng formulir

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
// leaflet/dist/leaflet.css diimpor di app/admin/page.tsx agar terjamin dimuat di semua browser

interface Props {
  lat: number | null;
  lng: number | null;
  onChange: (lat: number, lng: number) => void;
  onToast?: (msg: string) => void;
}

// Marker Pin Oranye khas Run Connect
const adminPinIcon = L.divIcon({
  className: "custom-admin-marker",
  iconSize: [28, 28],
  iconAnchor: [14, 14],
  html: `<div style="
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: #E85D04;
    border: 3.5px solid #ffffff;
    box-shadow: 0 4px 10px rgba(0,0,0,0.4);
    cursor: grab;
    transition: transform 0.2s;
  "></div>`,
});

// Helper untuk menangani klik peta
function MapClickHandler({
  onLocationPick,
}: {
  onLocationPick: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      onLocationPick(
        Number(e.latlng.lat.toFixed(5)),
        Number(e.latlng.lng.toFixed(5))
      );
    },
  });
  return null;
}

// Helper untuk animasi flyTo saat koordinat berubah dari luar peta (manual/Nominatim)
// Hanya flyTo saat center benar-benar berubah nilainya, bukan tiap render
function MapController({ center }: { center: [number, number] }) {
  const map = useMap();
  const prevCenter = useRef<[number, number] | null>(null);

  useEffect(() => {
    // Paksa peta menghitung ulang ukurannya (berguna saat formulir muncul kondisional)
    map.invalidateSize();

    // Hindari flyTo jika koordinat sama persis (mencegah loop peta bergerak terus)
    if (
      prevCenter.current &&
      prevCenter.current[0] === center[0] &&
      prevCenter.current[1] === center[1]
    ) {
      return;
    }
    prevCenter.current = center;
    map.flyTo(center, Math.max(map.getZoom(), 14), { duration: 0.8 });
  }, [center, map]);

  return null;
}

export default function AdminLocationPickerMap({
  lat,
  lng,
  onChange,
  onToast,
}: Props) {
  // Koordinat Surabaya default bila belum ada koordinat
  const currentLat = lat != null && !isNaN(lat) ? lat : -7.2756;
  const currentLng = lng != null && !isNaN(lng) ? lng : 112.7378;

  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const lastRequestTimeRef = useRef<number>(0);

  // Batas wilayah Surabaya agar navigasi tetap terfokus
  const surabayaBounds = useMemo(() => {
    return L.latLngBounds(
      L.latLng(-7.45, 112.55),
      L.latLng(-7.15, 112.95)
    );
  }, []);

  // Fungsi pencarian alamat Nominatim (OpenStreetMap)
  // Aturan: Hanya dipicu tombol/Enter, throttled maks 1 req / detik
  const handleNominatimSearch = async () => {
    const q = searchQuery.trim();
    if (!q) return;

    const now = Date.now();
    if (now - lastRequestTimeRef.current < 1000) {
      if (onToast) onToast("Tunggu 1 detik sebelum mencari alamat lagi.");
      return;
    }
    lastRequestTimeRef.current = now;

    setSearching(true);
    try {
      // Prioritaskan pencarian di lingkup Surabaya
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
        q + ", Surabaya"
      )}&limit=1`;

      const res = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "RunConnect-Admin/1.0 (runconnect.id@gmail.com)",
        },
      });

      if (!res.ok) {
        throw new Error("Gagal menghubungi server pencarian alamat.");
      }

      const results = await res.json();
      if (results && results.length > 0) {
        const foundLat = Number(parseFloat(results[0].lat).toFixed(5));
        const foundLng = Number(parseFloat(results[0].lon).toFixed(5));
        onChange(foundLat, foundLng);
        if (onToast) onToast(`Peta bergeser ke: ${results[0].display_name.split(",")[0]}`);
      } else {
        if (onToast) onToast("Alamat tidak ditemukan di Surabaya.");
      }
    } catch (err) {
      console.error("Nominatim search error:", err);
      if (onToast) onToast("Gagal mencari alamat. Silakan geser pin manual.");
    } finally {
      setSearching(false);
    }
  };

  const markerRef = useRef<L.Marker | null>(null);

  const eventHandlers = useMemo(
    () => ({
      dragend() {
        const marker = markerRef.current;
        if (marker != null) {
          const pos = marker.getLatLng();
          onChange(Number(pos.lat.toFixed(5)), Number(pos.lng.toFixed(5)));
        }
      },
    }),
    [onChange]
  );

  return (
    <div style={{ marginTop: "4px" }}>
      {/* Kolom Pencarian Alamat Nominatim */}
      <div className="bar" style={{ marginBottom: "8px" }}>
        <input
          style={{ flex: 1, minWidth: "200px" }}
          placeholder="Cari alamat di Surabaya (contoh: Taman Bungkul, Kampus ITS)…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleNominatimSearch();
            }
          }}
          disabled={searching}
          aria-label="Cari alamat"
        />
        <button
          type="button"
          className="btn sc s"
          onClick={handleNominatimSearch}
          disabled={searching}
        >
          {searching ? "Mencari…" : "Cari"}
        </button>
      </div>

      {/* Kontainer Peta Leaflet */}
      <div
        className="admin-map-wrap"
        style={{
          height: "320px",
          position: "relative",
          borderRadius: "12px",
          overflow: "hidden",
          border: "1.5px solid var(--ln)",
        }}
      >
        <MapContainer
          center={[currentLat, currentLng]}
          zoom={14}
          minZoom={11}
          maxZoom={18}
          maxBounds={surabayaBounds}
          maxBoundsViscosity={0.8}
          scrollWheelZoom={true}
          style={{ width: "100%", height: "100%", zIndex: 1 }}
        >
          {/* Tile Esri World Street Map */}
          <TileLayer
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"
            attribution="Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ, USGS, Intermap, iPC, NRCAN, METI, TomTom"
          />

          <MapController center={[currentLat, currentLng]} />
          <MapClickHandler
            onLocationPick={(pickLat, pickLng) => onChange(pickLat, pickLng)}
          />

          <Marker
            draggable={true}
            eventHandlers={eventHandlers}
            position={[currentLat, currentLng]}
            ref={markerRef}
            icon={adminPinIcon}
          />
        </MapContainer>
      </div>

      <p className="mut sm" style={{ margin: "6px 0 10px" }}>
        Klik peta untuk menaruh pin, atau geser pin bulat oranye ke titik yang tepat.
      </p>
    </div>
  );
}
