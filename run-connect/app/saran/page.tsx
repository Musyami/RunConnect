"use client";

// app/saran/page.tsx
// Halaman formulir Sarankan Perubahan tempat lari (khusus Pengguna Lari) sesuai prototipe dan PRD.

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthGate, SubmissionDone } from "@/components/FormComponents";
import { createUsulan } from "@/lib/actions/usulan";

function SaranContent() {
  const searchParams = useSearchParams();
  const namaTempatParam = searchParams?.get("nama") || "Taman Bungkul";

  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [selectedParts, setSelectedParts] = useState<string[]>([]);
  const [penjelasan, setPenjelasan] = useState("");
  const [bukti, setBukti] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});

  const options = [
    "Nama",
    "Alamat",
    "Jam buka–tutup",
    "Keramaian",
    "Parkir",
    "Fasilitas",
    "Foto",
    "Lainnya",
  ];

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  const togglePart = (item: string) => {
    if (selectedParts.includes(item)) {
      setSelectedParts(selectedParts.filter((p) => p !== item));
    } else {
      setSelectedParts([...selectedParts, item]);
    }
  };

  const getClientErrors = () => {
    const errs: Record<string, string> = {};
    if (selectedParts.length === 0) {
      errs.bagian = "Bagian yang perlu diubah wajib dipilih minimal satu.";
    }
    const cleanIsi = penjelasan.trim();
    if (!cleanIsi) {
      errs.isi = "Penjelasan perubahan wajib diisi.";
    } else if (cleanIsi.length < 5) {
      errs.isi = "Penjelasan perubahan minimal 5 karakter.";
    }
    const cleanBukti = bukti.trim();
    if (cleanBukti && !cleanBukti.toLowerCase().startsWith("https://")) {
      errs.bukti = "Bukti tautan wajib berawalan https://.";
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
        bagian: "Bagian yang perlu diubah",
        isi: "Penjelasan perubahan",
        bukti: "Bukti",
      };
      showToast(`Periksa isian: ${errKeys.map((k) => labelMap[k] || k).join(", ")}.`);
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await createUsulan({
        jenis: "sarankan_perubahan",
        subjek: `Saran Perubahan: ${namaTempatParam}`,
        objekDimaksud: namaTempatParam,
        isi: penjelasan,
        bukti,
        bagian: selectedParts,
      });

      if (res.success) {
        setIsSubmitted(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        if (res.fieldErrors) setServerErrors(res.fieldErrors);
        showToast(res.error || "Gagal mengirim saran.");
      }
    } catch {
      showToast("Terjadi kendala jaringan saat mengirim saran.");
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
          <h1>Sarankan Perubahan</h1>
        </div>
      </div>

      <div className="w">
        <section className="s narrow">
          <AuthGate requiredRole="lari">
            {isSubmitted ? (
              <SubmissionDone />
            ) : (
              <div className="box">
                <h2 style={{ fontSize: "20px", marginBottom: "16px" }}>
                  Sarankan Perubahan Tempat Lari
                </h2>

                <form onSubmit={handleSubmit} noValidate>
                  {/* Nama Tempat (Disabled) */}
                  <div className="fg">
                    <label>Nama Tempat</label>
                    <input
                      type="text"
                      disabled
                      value={namaTempatParam}
                    />
                  </div>

                  {/* Bagian yang perlu diubah */}
                  <div className="fg">
                    <label>Bagian yang perlu diubah *</label>
                    <div className="mc">
                      {options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          className={`chip ${selectedParts.includes(opt) ? "on" : ""}`}
                          onClick={() => togglePart(opt)}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                    {activeErrors.bagian && (
                      <div className="err" style={{ display: "block" }}>
                        {activeErrors.bagian}
                      </div>
                    )}
                  </div>

                  {/* Penjelasan Perubahan */}
                  <div className="fg">
                    <label>Penjelasan perubahan *</label>
                    <textarea
                      rows={3}
                      placeholder="Jelaskan data apa yang keliru dan apa data yang benar..."
                      value={penjelasan}
                      onChange={(e) => setPenjelasan(e.target.value)}
                    />
                    {activeErrors.isi && (
                      <div className="err" style={{ display: "block" }}>
                        {activeErrors.isi}
                      </div>
                    )}
                  </div>

                  {/* Bukti (opsional) */}
                  <div className="fg">
                    <label>Bukti (link atau foto, opsional)</label>
                    <input
                      type="text"
                      placeholder="Link Google Maps atau tautan bukti lain"
                      value={bukti}
                      onChange={(e) => setBukti(e.target.value)}
                    />
                    {activeErrors.bukti && (
                      <div className="err" style={{ display: "block" }}>
                        {activeErrors.bukti}
                      </div>
                    )}
                  </div>

                  {/* Tombol Aksi Bawah */}
                  <div className="fbar">
                    <Link className="btn out" href="/tempat-lari">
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

export default function SaranPage() {
  return (
    <Suspense fallback={<div className="w" style={{ padding: "80px 16px", textAlign: "center" }}>Memuat...</div>}>
      <SaranContent />
    </Suspense>
  );
}
