"use client";

// app/daftar/komunitas/page.tsx
// Halaman formulir pengajuan Komunitas Lari (khusus Mitra) sesuai PRD3 & prototipe.

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthGate, SubmissionDone } from "@/components/FormComponents";
import KomunitasFormFields, {
  KOMUNITAS_FIELD_LABELS,
  KomunitasFormValue,
  createEmptyKomunitasForm,
  normalizeKomunitasFormFromRecord,
  validateKomunitasForm,
} from "@/components/KomunitasFormFields";
import { createSubmission, updateSubmission } from "@/lib/actions/submissions";
import { createClient } from "@/lib/supabase/client";

function formatMissingFieldsToast(labels: string[]): string {
  const shown = labels.slice(0, 3).join(", ");
  const extra = labels.length > 3 ? `, dan ${labels.length - 3} lainnya` : "";
  return `Periksa isian: ${shown}${extra}.`;
}

function DaftarKomunitasContent() {
  const searchParams = useSearchParams();
  const editId = searchParams?.get("edit");

  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [formValue, setFormValue] = useState<KomunitasFormValue>(() =>
    createEmptyKomunitasForm()
  );
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});

  // Muat data jika dalam mode edit (?edit=...)
  useEffect(() => {
    if (!editId) return;
    const fetchExisting = async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("submissions")
        .select("data")
        .eq("id", Number(editId))
        .single();

      if (error || !data?.data) return;
      const normalized = normalizeKomunitasFormFromRecord(
        data.data as Record<string, unknown>
      );
      setFormValue(normalized);
    };

    void fetchExisting();
  }, [editId]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  const clientValidation = validateKomunitasForm(formValue, "mitra");
  const combinedErrors = showErrors
    ? { ...serverErrors, ...clientValidation.errors }
    : serverErrors;

  const scrollToField = (key: string | null) => {
    if (!key) return;
    setTimeout(() => {
      const target = document.querySelector(`[data-field="${key}"]`);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 30);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    setServerErrors({});

    const validation = validateKomunitasForm(formValue, "mitra");
    if (validation.firstKey) {
      showToast(formatMissingFieldsToast(validation.fieldLabels));
      scrollToField(validation.firstKey);
      return;
    }

    setIsSubmitting(true);

    const payload = {
      nama: formValue.nama,
      deskripsi: formValue.deskripsi,
      foto: formValue.foto,
      logo: formValue.logo,
      area: formValue.area,
      kecamatan: formValue.kecamatan,
      kabupaten: formValue.kabupaten,
      jumlahAnggota: formValue.jumlah_anggota,
      keanggotaan: formValue.keanggotaan === "Khusus" ? "khusus" : "umum",
      keanggotaanKet: formValue.keanggotaan_ket,
      jadwal_list: formValue.jadwal_list,
      whatsapp: formValue.whatsapp,
      instagram: formValue.instagram,
      email: formValue.email,
      website: formValue.website,
      extraSosmed: formValue.extra_sosmed,
    };

    try {
      const res = editId
        ? await updateSubmission(Number(editId), payload)
        : await createSubmission("komunitas", payload);

      if (res.success) {
        setIsSubmitted(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        if (res.fieldErrors) {
          setServerErrors(res.fieldErrors);
          const labels = Object.keys(res.fieldErrors).map(
            (k) => KOMUNITAS_FIELD_LABELS[k] || k
          );
          showToast(formatMissingFieldsToast(labels));
          scrollToField(Object.keys(res.fieldErrors)[0]);
        } else {
          showToast(res.error || "Gagal mengirim pengajuan.");
        }
      }
    } catch (err: unknown) {
      console.error("Gagal submit komunitas:", err);
      showToast("Terjadi kendala jaringan saat mengirim pengajuan.");
    } finally {
      setIsSubmitting(false);
    }
  };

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
          <h1>Daftarkan Komunitas Lari</h1>
        </div>
      </div>

      <div className="w">
        <section className="s narrow">
          {/* Tab Pilihan Jenis */}
          <div className="chips">
            <Link className="chip" href="/daftar/event">
              Event Lari
            </Link>
            <Link className="chip on" href="/daftar/komunitas">
              Komunitas Lari
            </Link>
            <Link className="chip" href="/daftar/lokasi">
              Lokasi Lari
            </Link>
          </div>

          <AuthGate requiredRole="mitra">
            {isSubmitted ? (
              <SubmissionDone />
            ) : (
              <div className="box">
                <h2 style={{ fontSize: "20px", marginBottom: "16px" }}>
                  Komunitas Lari
                </h2>

                <form onSubmit={handleSubmit} noValidate>
                  <KomunitasFormFields
                    mode="mitra"
                    value={formValue}
                    onChange={setFormValue}
                    errors={combinedErrors}
                    showErrors={showErrors}
                  />

                  {/* Tombol Aksi Bawah */}
                  <div className="fbar">
                    <Link className="btn out" href="/">
                      Kembali
                    </Link>
                    <button
                      type="submit"
                      className="btn"
                      disabled={isSubmitting}
                    >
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

export default function DaftarKomunitasPage() {
  return (
    <Suspense
      fallback={
        <div className="w">
          <section className="s narrow">
            <div className="empty">Memuat formulir...</div>
          </section>
        </div>
      }
    >
      <DaftarKomunitasContent />
    </Suspense>
  );
}
