"use client";

// app/daftar/event/page.tsx
// Halaman formulir pengajuan Event Lari (khusus Mitra) sesuai PRD3 & prototipe.

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthGate, SubmissionDone } from "@/components/FormComponents";
import EventFormFields, {
  EventFormValue,
  createEmptyEventForm,
  normalizeEventFormFromRecord,
  validateEventForm,
  EVENT_FIELD_LABELS,
} from "@/components/EventFormFields";
import { createSubmission, updateSubmission } from "@/lib/actions/submissions";
import { createClient } from "@/lib/supabase/client";
import { fetchEventJenis } from "@/lib/supabase/queries";
import { STANDARD_EVENT_JENIS } from "@/lib/event-utils";

function formatMissingFieldsToast(labels: string[]): string {
  const shown = labels.slice(0, 3).join(", ");
  const extra = labels.length > 3 ? `, dan ${labels.length - 3} lainnya` : "";
  return `Periksa isian: ${shown}${extra}.`;
}

function DaftarEventContent() {
  const searchParams = useSearchParams();
  const editId = searchParams?.get("edit");

  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [formValue, setFormValue] = useState<EventFormValue>(() =>
    createEmptyEventForm()
  );
  const [availableJenis, setAvailableJenis] = useState<string[]>([
    ...STANDARD_EVENT_JENIS,
  ]);
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});

  // Muat daftar jenis event dari Supabase
  useEffect(() => {
    let active = true;
    fetchEventJenis()
      .then((list) => {
        if (active && list.length > 0) {
          setAvailableJenis(list);
        }
      })
      .catch(() => {
        // Biarkan memakai standar
      });
    return () => {
      active = false;
    };
  }, []);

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
      const normalized = normalizeEventFormFromRecord(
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

  const clientValidation = validateEventForm(formValue, "mitra");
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

    const validation = validateEventForm(formValue, "mitra");
    if (validation.firstKey) {
      showToast(formatMissingFieldsToast(validation.fieldLabels));
      scrollToField(validation.firstKey);
      return;
    }

    setIsSubmitting(true);

    const payload = {
      judul: formValue.judul,
      deskripsi: formValue.deskripsi,
      organizer: formValue.organizer,
      poster: formValue.poster,
      benefit: formValue.benefit,
      whatsapp: formValue.whatsapp,
      instagram: formValue.instagram,
      extra_sosmed: formValue.extra_sosmed,
      pendaftaran_mode: formValue.pendaftaran_mode,
      tgl_buka: formValue.tgl_buka || null,
      tgl_tutup:
        formValue.pendaftaran_mode === "kuota"
          ? null
          : formValue.tgl_tutup || null,
      alamat: formValue.alamat,
      linkMaps: formValue.link_maps,
      area: formValue.area,
      kecamatan: formValue.kecamatan,
      kabupaten: formValue.kabupaten,
      jenis_list: formValue.jenis_list,
      kategori_detail: formValue.kategori_detail,
      linkDaftar: formValue.link_daftar,
      linkGuidebook: formValue.link_guidebook,
    };

    try {
      const res = editId
        ? await updateSubmission(Number(editId), payload)
        : await createSubmission("event", payload);

      if (res.success) {
        setIsSubmitted(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        if (res.fieldErrors) {
          setServerErrors(res.fieldErrors);
          const labels = Object.keys(res.fieldErrors).map(
            (k) => EVENT_FIELD_LABELS[k] || k
          );
          showToast(formatMissingFieldsToast(labels));
          scrollToField(Object.keys(res.fieldErrors)[0]);
        } else {
          showToast(res.error || "Gagal mengirim pengajuan.");
        }
      }
    } catch (err: unknown) {
      console.error("Gagal submit event:", err);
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
          <h1>Daftarkan Event Lari</h1>
        </div>
      </div>

      <div className="w">
        <section className="s narrow">
          {/* Tab Pilihan Jenis */}
          <div className="chips">
            <Link className="chip on" href="/daftar/event">
              Event Lari
            </Link>
            <Link className="chip" href="/daftar/komunitas">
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
                  Event Lari
                </h2>

                <form onSubmit={handleSubmit} noValidate>
                  <EventFormFields
                    mode="mitra"
                    value={formValue}
                    onChange={setFormValue}
                    availableJenis={availableJenis}
                    onJenisAdded={(nama) =>
                      setAvailableJenis((prev) =>
                        prev.some((j) => j.toLowerCase() === nama.toLowerCase())
                          ? prev
                          : [...prev, nama]
                      )
                    }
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

export default function DaftarEventPage() {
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
      <DaftarEventContent />
    </Suspense>
  );
}
