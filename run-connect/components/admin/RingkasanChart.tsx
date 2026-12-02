"use client";

// components/admin/RingkasanChart.tsx
// Komponen grafik garis SVG buatan sendiri (tanpa library grafik) persis prototype/Run_Connect_Admin.html.
// Menampilkan garis tegak dan angka di atas titik puncak saat kursor atau jari digerakkan.

import React, { useState, useRef } from "react";

interface RingkasanChartProps {
  values: number[];
  labels: string[];
  color: string;
}

export default function RingkasanChart({
  values,
  labels,
  color,
}: RingkasanChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const w = 300;
  const h = 110;
  const count = values.length;
  const denom = Math.max(count - 1, 1);
  const maxVal = Math.max(...values, 1);

  const points = values
    .map((x, i) => {
      const px = count === 1 ? w / 2 : (i / denom) * w;
      const py = h - 8 - (x / maxVal) * (h - 18);
      return `${px.toFixed(1)},${py.toFixed(1)}`;
    })
    .join(" ");

  const updateHover = (clientX: number) => {
    const el = containerRef.current;
    if (!el || count === 0) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const xRatio = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
    const idx = Math.round(xRatio * denom);
    setHoverIdx(Math.min(Math.max(idx, 0), count - 1));
  };

  const activePx =
    hoverIdx !== null ? (count === 1 ? 0.5 : hoverIdx / denom) : 0;
  const activePy =
    hoverIdx !== null ? (102 - (values[hoverIdx] / maxVal) * 92) / 110 : 0;

  return (
    <div
      ref={containerRef}
      className="cw"
      style={{ color }}
      onPointerMove={(e) => updateHover(e.clientX)}
      onPointerDown={(e) => updateHover(e.clientX)}
      onPointerLeave={() => setHoverIdx(null)}
      onPointerCancel={() => setHoverIdx(null)}
    >
      <svg
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
        role="img"
        aria-label="Grafik garis"
      >
        <polygon points={`0,${h} ${points} ${w},${h}`} fill={color} opacity={0.16} />
        <polyline
          points={points}
          fill="none"
          stroke={color}
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      <div
        className="vl"
        style={
          hoverIdx !== null
            ? { left: `${activePx * 100}%`, display: "block" }
            : undefined
        }
      />
      <div
        className="tp"
        style={
          hoverIdx !== null
            ? {
                left: `${Math.min(Math.max(activePx * 100, 14), 86)}%`,
                top: `${activePy * 100}%`,
                display: "block",
              }
            : undefined
        }
      >
        {hoverIdx !== null ? `${labels[hoverIdx]}: ${values[hoverIdx]}` : ""}
      </div>
    </div>
  );
}
