// components/MultiParagraphText.tsx
// Merender teks biasa multi-paragraf (menjaga baris kosong & enter) secara aman tanpa HTML mentah.

import React from "react";

interface MultiParagraphTextProps {
  text: string;
  className?: string;
  style?: React.CSSProperties;
}

export default function MultiParagraphText({
  text,
  className,
  style,
}: MultiParagraphTextProps) {
  const normalized = String(text || "").replace(/\r\n?/g, "\n").trim();
  if (!normalized) return null;

  // Pisahkan paragraf berdasarkan baris kosong; pertahankan enter tunggal sebagai <br />
  const paragraphs = normalized
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (paragraphs.length === 0) return null;

  return (
    <div className={className} style={style}>
      {paragraphs.map((paragraph, pIdx) => {
        const lines = paragraph.split("\n");
        const isLast = pIdx === paragraphs.length - 1;
        return (
          <p
            key={pIdx}
            style={{
              margin: isLast ? 0 : "0 0 12px",
              lineHeight: 1.7,
            }}
          >
            {lines.map((line, lIdx) => (
              <React.Fragment key={lIdx}>
                {lIdx > 0 && <br />}
                {line}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
