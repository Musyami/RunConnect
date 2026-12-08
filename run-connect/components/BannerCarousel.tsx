"use client";

// components/BannerCarousel.tsx
// Banner Carousel menggunakan embla-carousel-react.
// Membaca slide dari tabel public.header_slides Supabase secara realtime berdasarkan pageKey;
// bila halaman belum punya slide di database, memakai header bawaan (sampleBanners[pageKey]).
// Mendukung poster sisi kiri (opsional, tidak ditampilkan jika kosong) serta latar warna atau gambar.

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import useEmblaCarousel from "embla-carousel-react";
import Link from "next/link";
import {
  BannerSlide,
  HeaderPageKey,
  sampleBanners,
} from "@/data/banners";
import { fetchHeaderSlides } from "@/lib/supabase/queries";
import { useSupabaseRealtime } from "@/lib/supabase/realtime";

export type { BannerSlide };

interface BannerCarouselProps {
  pageKey?: HeaderPageKey;
  slides?: BannerSlide[];
  big?: boolean; // Varian ukuran besar (misalnya di beranda)
}

// 4 variasi warna gradasi latar belakang slide
const BG_CLASSES = ["ph1", "ph2", "ph3", "ph4"];

function resolveSlideHref(rawHref: string): string {
  const clean = (rawHref || "").trim();
  if (!clean) return "/";
  const hashMap: Record<string, string> = {
    "#beranda": "/",
    "#event": "/event",
    "#komunitas": "/komunitas",
    "#tempat-lari": "/tempat-lari",
    "#blog": "/blog",
    "#tentang": "/tentang",
  };
  if (hashMap[clean]) return hashMap[clean];
  return clean;
}

export default function BannerCarousel({
  pageKey,
  slides: propSlides,
  big = false,
}: BannerCarouselProps) {
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true });
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [dbSlides, setDbSlides] = useState<BannerSlide[] | null>(
    pageKey ? null : propSlides || []
  );
  const autoplayTimerRef = useRef<NodeJS.Timeout | null>(null);

  const loadSlides = useCallback(async () => {
    if (!pageKey) return;
    try {
      const rows = await fetchHeaderSlides(pageKey);
      setDbSlides(rows);
    } catch {
      setDbSlides([]);
    }
  }, [pageKey]);

  useEffect(() => {
    if (pageKey) {
      loadSlides();
    }
  }, [pageKey, loadSlides]);

  useSupabaseRealtime(["header_slides"], loadSlides, Boolean(pageKey));

  // Sumber slide aktif: hanya dari Supabase; bila kosong di DB pakai header bawaan halaman
  const activeSlides = useMemo<BannerSlide[]>(() => {
    if (!pageKey) return propSlides || [];
    if (dbSlides === null) return [];
    if (dbSlides.length > 0) return dbSlides;
    return sampleBanners[pageKey] || [];
  }, [pageKey, propSlides, dbSlides]);

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setSelectedIndex(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    onSelect();
    emblaApi.on("select", onSelect);
    emblaApi.on("reInit", onSelect);

    return () => {
      emblaApi.off("select", onSelect);
      emblaApi.off("reInit", onSelect);
    };
  }, [emblaApi, onSelect]);

  // Sinkronkan ulang Embla setiap kali daftar slide dari database berubah
  useEffect(() => {
    if (!emblaApi) return;
    emblaApi.reInit();
    emblaApi.scrollTo(0, true);
  }, [emblaApi, activeSlides]);

  // Autoplay 6 detik (pause saat hover atau touch)
  useEffect(() => {
    if (!emblaApi || isPaused || activeSlides.length < 2) return;

    autoplayTimerRef.current = setInterval(() => {
      emblaApi.scrollNext();
    }, 6000);

    return () => {
      if (autoplayTimerRef.current) {
        clearInterval(autoplayTimerRef.current);
      }
    };
  }, [emblaApi, isPaused, activeSlides.length]);

  const scrollPrev = useCallback(() => {
    if (emblaApi) emblaApi.scrollPrev();
  }, [emblaApi]);

  const scrollNext = useCallback(() => {
    if (emblaApi) emblaApi.scrollNext();
  }, [emblaApi]);

  const scrollTo = useCallback(
    (index: number) => {
      if (emblaApi) emblaApi.scrollTo(index);
    },
    [emblaApi]
  );

  // Placeholder rangka carousel selama pengambilan awal dari Supabase
  if (pageKey && dbSlides === null) {
    return (
      <div className={`bn ${big ? "big" : ""}`} aria-busy="true">
        <div
          className="ph ph1"
          style={{ position: "absolute", inset: 0, zIndex: -2 }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(120deg, rgba(11,46,122,0.88), rgba(29,99,216,0.35))",
            zIndex: -1,
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`bn ${big ? "big" : ""}`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={() => setIsPaused(true)}
      onTouchEnd={() => setIsPaused(false)}
      style={{ userSelect: "none" }}
    >
      {/* Container Viewport Embla */}
      <div
        ref={emblaRef}
        style={{
          overflow: "hidden",
          height: "100%",
          width: "100%",
          position: "relative",
        }}
      >
        <div style={{ display: "flex", height: "100%" }}>
          {activeSlides.map((slide, i) => {
            const hasBgImg =
              slide.bgMode === "gambar" &&
              Boolean(slide.bgImage) &&
              (slide.bgImage!.startsWith("http") ||
                slide.bgImage!.startsWith("/"));
            const hasPoster =
              Boolean(slide.poster) &&
              (slide.poster!.startsWith("http") ||
                slide.poster!.startsWith("/"));
            const href = resolveSlideHref(slide.buttonHref);
            const isExternal = href.startsWith("https://");

            return (
              <div
                key={slide.id ?? i}
                className="sl"
                style={{
                  flex: "0 0 100%",
                  minWidth: 0,
                  position: "relative",
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  opacity: 1,
                  pointerEvents: "auto",
                }}
              >
                {/* Latar gradasi atau gambar unggahan + overlay biru */}
                <div
                  className={`ph ${hasBgImg ? "" : BG_CLASSES[i % BG_CLASSES.length]}`}
                  style={
                    hasBgImg
                      ? {
                          position: "absolute",
                          inset: 0,
                          zIndex: -2,
                          backgroundImage: `url("${slide.bgImage}")`,
                          backgroundPosition: "center",
                          backgroundSize: "cover",
                        }
                      : { position: "absolute", inset: 0, zIndex: -2 }
                  }
                />
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    background:
                      "linear-gradient(120deg, rgba(11,46,122,0.88), rgba(29,99,216,0.35))",
                    zIndex: -1,
                  }}
                />

                {/* Konten slide: poster opsional di kiri + teks & tombol di kanan */}
                <div
                  className="w sw"
                  style={{ position: "relative", zIndex: 1 }}
                >
                  {hasPoster ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      className="sp"
                      src={slide.poster}
                      alt={slide.title ? `Poster ${slide.title}` : "Poster header"}
                    />
                  ) : null}
                  <div className="st">
                    {slide.title ? <h2>{slide.title}</h2> : null}
                    {slide.description ? <p>{slide.description}</p> : null}
                    {slide.buttonText ? (
                      isExternal ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn"
                        >
                          {slide.buttonText}
                        </a>
                      ) : (
                        <Link href={href} className="btn">
                          {slide.buttonText}
                        </Link>
                      )
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tombol Panah & Dots */}
      <button
        type="button"
        className="ar l"
        onClick={scrollPrev}
        aria-label="Slide sebelumnya"
      >
        ‹
      </button>

      <button
        type="button"
        className="ar r"
        onClick={scrollNext}
        aria-label="Slide berikutnya"
      >
        ›
      </button>

      <div className="dots">
        {activeSlides.map((_, i) => (
          <b
            key={i}
            className={selectedIndex === i ? "on" : ""}
            onClick={() => scrollTo(i)}
            role="button"
            tabIndex={0}
            aria-label={`Pindah ke slide ${i + 1}`}
          />
        ))}
      </div>
    </div>
  );
}
