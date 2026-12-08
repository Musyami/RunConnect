"use client";

// components/MobileLoopCarousel.tsx
// Carousel geser samping berputar terus (loop) khusus tampilan HP (< 640px) di Beranda.
// Pada layar >= 640px (tablet dan laptop) tetap memakai tata letak grid seperti sebelumnya.
// Mengikuti prototype/Run_Connect.html baris 196-197 dan 497.

import React, { useEffect, useRef, useState } from "react";

interface MobileLoopCarouselProps {
  children: React.ReactNode;
  className?: string;
}

export default function MobileLoopCarousel({
  children,
  className = "grid cr",
}: MobileLoopCarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [isMobile, setIsMobile] = useState(false);

  const items = React.Children.toArray(children);
  const count = items.length;
  const shouldLoop = isMobile && count >= 2;

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const container = trackRef.current;
    if (!container || !shouldLoop) return;

    const getSegmentWidth = () => {
      const first = container.children[0] as HTMLElement | undefined;
      const middleStart = container.children[count] as HTMLElement | undefined;
      if (!first || !middleStart) return 0;
      return middleStart.offsetLeft - first.offsetLeft;
    };

    const setSnapDisabled = (disabled: boolean) => {
      container.style.scrollSnapType = disabled ? "none" : "";
    };

    const seg = getSegmentWidth();
    if (seg > 0) {
      setSnapDisabled(true);
      container.scrollLeft = seg;
      requestAnimationFrame(() => setSnapDisabled(false));
    }

    let scrollTimer: ReturnType<typeof setTimeout> | undefined;
    const handleScroll = () => {
      if (scrollTimer) clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        const w = getSegmentWidth();
        if (w <= 0) return;
        if (container.scrollLeft < w * 0.5 || container.scrollLeft >= w * 1.5) {
          setSnapDisabled(true);
          container.scrollLeft += container.scrollLeft < w * 0.5 ? w : -w;
          requestAnimationFrame(() => setSnapDisabled(false));
        }
      }, 120);
    };

    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      if (scrollTimer) clearTimeout(scrollTimer);
      container.removeEventListener("scroll", handleScroll);
      setSnapDisabled(false);
    };
  }, [shouldLoop, count]);

  if (!shouldLoop) {
    return (
      <div ref={trackRef} className={className}>
        {items}
      </div>
    );
  }

  return (
    <div ref={trackRef} className={className}>
      {items.map((child, idx) =>
        React.isValidElement(child)
          ? React.cloneElement(child, { key: `pre-${idx}-${child.key ?? idx}` })
          : child
      )}
      {items.map((child, idx) =>
        React.isValidElement(child)
          ? React.cloneElement(child, { key: `mid-${idx}-${child.key ?? idx}` })
          : child
      )}
      {items.map((child, idx) =>
        React.isValidElement(child)
          ? React.cloneElement(child, { key: `post-${idx}-${child.key ?? idx}` })
          : child
      )}
    </div>
  );
}
