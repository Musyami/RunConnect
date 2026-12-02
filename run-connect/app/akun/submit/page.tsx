"use client";

// app/akun/submit/page.tsx
// Halaman Submit Pengguna Lari sesuai prototipe Run_Connect.html baris 330 dan PRD1.

import React from "react";
import AkunHeader from "@/components/AkunHeader";
import { AuthGate } from "@/components/FormComponents";
import LokasiChoiceForm from "@/components/LokasiChoiceForm";

export default function SubmitPenggunaLariPage() {
  return (
    <main>
      <AkunHeader />

      <div className="w">
        <section className="s narrow">
          <AuthGate requiredRole="lari">
            <h2 style={{ marginBottom: "8px" }}>Submit</h2>
            <p className="mut" style={{ marginBottom: "20px" }}>
              Pilih jenis, lalu isi formulir yang sama seperti halaman Daftarkan Lokasi.
            </p>

            <LokasiChoiceForm backHref="/akun" />
          </AuthGate>
        </section>
      </div>
    </main>
  );
}
