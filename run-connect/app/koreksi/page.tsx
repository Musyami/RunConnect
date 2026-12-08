"use client";

// app/koreksi/page.tsx
// Halaman formulir Laporkan Koreksi Data (khusus Mitra) sesuai prototipe dan PRD.

import React, { useState } from "react";
import Link from "next/link";
import { AuthGate, SubmissionDone } from "@/components/FormComponents";
import { createUsulan } from "@/lib/actions/usulan";

export default function KoreksiPage() {
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [bagianSalah, setBagianSalah] = useState("");
  const [isiBenar, setIsiBenar] = useState("");
  const [catatan, setCatatan] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});

  const options = [
    "Judul / nama",
    "Tanggal",
    "Lokasi",
    "Kategori dan biaya",
    "Kontak",
    "Lainnya",
  ];

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  const getClientErrors = () => {
    const errs: Record<string, string> = {};
    if (!bagianSalah) {
      errs.bagian = "Bagian yang salah wajib dipilih.";
    }
    const cleanIsi = isiBenar.trim();
    if (!cleanIsi) {
      errs.isi = "Isi yang benar wajib diisi.";
    } else if (cleanIsi.length < 5) {
      errs.isi = "Isi yang benar minimal 5 karakter.";
    }
    return errs;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    setServerErrors({});

    const clientErrs = getClientErrors();
    const errKeys = Object.keys(clientErrs);
    if (errKeys.length > 0) {
      const labelMap: Record<string, string> = {
        bagian: "Bagian yang salah",
        isi: "Isi yang benar",
      };
      showToast(`Periksa isian: ${errKeys.map((k) => labelMap[k] || k).join(", ")}.`);
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await createUsulan({
        jenis: "koreksi_data",
        subjek: `Koreksi Data: ${bagianSalah}`,
        isi: `Bagian yang salah: ${bagianSalah}\n\nIsi yang benar:\n${isiBenar}${catatan ? `\n\nCatatan tambahan:\n${catatan}` : ""}`,
        bagian: [bagianSalah],
      });

      if (res.success) {
        setIsSubmitted(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        if (res.fieldErrors) setServerErrors(res.fieldErrors);
        showToast(res.error || "Gagal mengirim koreksi.");
      }
    } catch {
      showToast("Terjadi kendala jaringan saat mengirim koreksi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeErrors = showErrors ? { ...serverErrors, ...getClientErrors() } : serverErrors;

  return (
    <main>
      {/* Toast Notifikasi */}
      {toastMessage && (
        <div className="toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}

      {/* Header Halaman */}
      <div className="pg">
        <div className="w">
          <h1>Laporkan Koreksi Data</h1>
        </div>
      </div>

      <div className="w">
        <section className="s narrow">
          <AuthGate requiredRole="mitra">
            {isSubmitted ? (
              <SubmissionDone />
            ) : (
              <div className="box">
                <h2 style={{ fontSize: "20px", marginBottom: "16px" }}>
                  Laporkan Koreksi Data
                </h2>

                <form onSubmit={handleSubmit} noValidate>
                  {/* Bagian yang salah */}
                  <div className="fg">
                    <label>Bagian yang salah *</label>
                    <select
                      value={bagianSalah}
                      onChange={(e) => setBagianSalah(e.target.value)}
                    >
                      <option value="">Pilih bagian yang salah...</option>
                      {options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    {activeErrors.bagian && (
                      <div className="err" style={{ display: "block" }}>
                        {activeErrors.bagian}
                      </div>
                    )}
                  </div>

                  {/* Isi yang benar */}
                  <div className="fg">
                    <label>Isi yang benar *</label>
                    <textarea
                      rows={3}
                      placeholder="Tuliskan data yang benar..."
                      value={isiBenar}
                      onChange={(e) => setIsiBenar(e.target.value)}
                    />
                    {activeErrors.isi && (
                      <div className="err" style={{ display: "block" }}>
                        {activeErrors.isi}
                      </div>
                    )}
                  </div>

                  {/* Catatan tambahan (opsional) */}
                  <div className="fg">
                    <label>Catatan tambahan (opsional)</label>
                    <textarea
                      rows={2}
                      placeholder="Tambahkan catatan jika diperlukan..."
                      value={catatan}
                      onChange={(e) => setCatatan(e.target.value)}
                    />
                  </div>

                  {/* Tombol Aksi Bawah */}
                  <div className="fbar">
                    <Link className="btn out" href="/mitra/submission">
                      Kembali
                    </Link>
                    <button type="submit" className="btn" disabled={isSubmitting}>
                      {isSubmitting ? "Mengirim..." : "Kirim untuk Review"}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </AuthGate>
        </section>
      </div>
    </main>
  );
}
