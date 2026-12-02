"use client";

// components/PageTracker.tsx
// Komponen pelacak kunjungan halaman otomatis (sekali per halaman dalam satu sesi browser).
// Tidak menampilkan elemen visual apa pun dan melewati rute /admin dan /auth.

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackPageView } from "@/lib/track";

export default function PageTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname) return;
    trackPageView(pathname);
  }, [pathname]);

  return null;
}
