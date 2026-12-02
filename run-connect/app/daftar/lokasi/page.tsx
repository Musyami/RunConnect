"use client";

// app/daftar/lokasi/page.tsx
// Halaman formulir pengajuan Lokasi Lari (khusus Pengguna Lari)
// Dibuka dengan dua kartu pilihan: Ajukan Lokasi Lari atau Sarankan Perubahan sesuai prototipe Run_Connect.html baris 282-283.

import React from "react";
import Link from "next/link";
import { AuthGate } from "@/components/FormComponents";
import LokasiChoiceForm from "@/components/LokasiChoiceForm";

export default function DaftarLokasiPage() {
  return (
    <main>
      {/* Header Halaman */}
      <div className="pg">
        <div className="w">
          <h1>Daftarkan Lokasi Lari</h1>
        </div>
      </div>

      <div className="w">
        <section className="s narrow">
          {/* Tab Pilihan Jenis (Tanpa ikon) */}
          <div className="chips">
            <Link className="chip" href="/daftar/event">
              Event Lari
            </Link>
            <Link className="chip" href="/daftar/komunitas">
              Komunitas Lari
            </Link>
            <Link className="chip on" href="/daftar/lokasi">
              Lokasi Lari
            </Link>
          </div>

          <AuthGate requiredRole="lari">
            <LokasiChoiceForm backHref="/" />
          </AuthGate>
        </section>
      </div>
    </main>
  );
}
