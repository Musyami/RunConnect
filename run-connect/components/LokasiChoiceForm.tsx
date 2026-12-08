"use client";

// components/LokasiChoiceForm.tsx
// Komponen pilihan dua kartu untuk Lokasi Lari (Ajukan Lokasi Lari atau Sarankan Perubahan)
// Dipakai di /daftar/lokasi dan /akun/submit sesuai PRD3 & prototipe.

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SubmissionDone } from "@/components/FormComponents";
import LokasiFormFields, {
  LOKASI_FIELD_LABELS,
  LokasiFormValue,
  createEmptyLokasiForm,
  normalizeLokasiFormFromRecord,
  validateLokasiForm,
} from "@/components/LokasiFormFields";
import { TempatLariData } from "@/data";
import { fetchPublishedTempatLari } from "@/lib/supabase/queries";
import { createClient } from "@/lib/supabase/client";
import { createSubmission, updateSubmission } from "@/lib/actions/submissions";
import { createUsulan } from "@/lib/actions/usulan";

interface LokasiChoiceFormProps {
  backHref?: string;
}

function formatMissingFieldsToast(labels: string[]): string {
  const shown = labels.slice(0, 3).join(", ");
  const extra = labels.length > 3 ? `, dan ${labels.length - 3} lainnya` : "";
  return `Periksa isian: ${shown}${extra}.`;
}

function LokasiChoiceFormContent({ backHref = "/" }: LokasiChoiceFormProps) {
  const searchParams = useSearchParams();
  const editId = searchParams?.get("edit");

  const [selectedChoice, setSelectedChoice] = useState<"lokasi" | "saran">(
    "lokasi"
  );
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [publishedPlaces, setPublishedPlaces] = useState<TempatLariData[]>([]);

  // State Formulir Ajukan Lokasi
  const [lokasiValue, setLokasiValue] = useState<LokasiFormValue>(() =>
    createEmptyLokasiForm()
  );
  const [showLokasiErrors, setShowLokasiErrors] = useState(false);
  const [lokasiServerErrors, setLokasiServerErrors] = useState<
    Record<string, string>
  >({});

  // State Formulir Sarankan Perubahan
  const [saranTempat, setSaranTempat] = useState("");
  const [saranParts, setSaranParts] = useState<string[]>([]);
  const [saranPenjelasan, setSaranPenjelasan] = useState("");
  const [saranBukti, setSaranBukti] = useState("");
  const [showSaranErrors, setShowSaranErrors] = useState(false);
  const [saranServerErrors, setSaranServerErrors] = useState<
    Record<string, string>
  >({});

  // Ambil daftar tempat lari nyata dari Supabase untuk dropdown Sarankan Perubahan
  useEffect(() => {
    let active = true;
    fetchPublishedTempatLari()
      .then((rows) => {
        if (!active) return;
        setPublishedPlaces(rows || []);
        if (rows && rows.length > 0) {
          setSaranTempat((prev) => prev || rows[0].nama);
        }
      })
      .catch(() => {
        if (active) setPublishedPlaces([]);
      });
    return () => {
      active = false;
    };
  }, []);

  // Muat data jika mode edit pengajuan (?edit=ID)
  useEffect(() => {
    if (!editId) return;
    setSelectedChoice("lokasi");
    const fetchExisting = async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("submissions")
        .select("data")
        .eq("id", Number(editId))
        .single();

      if (error || !data?.data) return;
      const normalized = normalizeLokasiFormFromRecord(
        data.data as Record<string, unknown>
      );
      setLokasiValue(normalized);
    };

    void fetchExisting();
  }, [editId]);

  const saranOptions = [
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

  const toggleSaranPart = (item: string) => {
    if (saranParts.includes(item)) {
      setSaranParts(saranParts.filter((p) => p !== item));
    } else {
      setSaranParts([...saranParts, item]);
    }
  };

  const scrollToField = (key: string | null) => {
    if (!key) return;
    setTimeout(() => {
      const target = document.querySelector(`[data-field="${key}"]`);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 30);
  };

  const clientLokasiValidation = validateLokasiForm(lokasiValue, "lari");
  const combinedLokasiErrors = showLokasiErrors
    ? { ...lokasiServerErrors, ...clientLokasiValidation.errors }
    : lokasiServerErrors;

  const handleLokasiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowLokasiErrors(true);
    setLokasiServerErrors({});

    const validation = validateLokasiForm(lokasiValue, "lari");
    if (validation.firstKey) {
      showToast(formatMissingFieldsToast(validation.fieldLabels));
      scrollToField(validation.firstKey);
      return;
    }

    setIsSubmitting(true);

    const payload = {
      nama: lokasiValue.nama,
      alamat: lokasiValue.alamat,
      mapsUrl: lokasiValue.link_maps,
      foto: lokasiValue.foto,
      jam_buka_mingguan: lokasiValue.jam_buka_mingguan,
      keramaian_jadwal: lokasiValue.keramaian_jadwal,
      area: lokasiValue.area,
      kecamatan: lokasiValue.kecamatan,
      kabupaten: lokasiValue.kabupaten,
      parkir_list: lokasiValue.parkir_list,
      fasilitas: lokasiValue.fasilitas,
      catatan: lokasiValue.catatan,
    };

    try {
      const res = editId
        ? await updateSubmission(Number(editId), payload)
        : await createSubmission("lokasi", payload);

      if (res.success) {
        setIsSubmitted(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        if (res.fieldErrors) {
          setLokasiServerErrors(res.fieldErrors);
          const labels = Object.keys(res.fieldErrors).map(
            (k) => LOKASI_FIELD_LABELS[k] || k
          );
          showToast(formatMissingFieldsToast(labels));
          scrollToField(Object.keys(res.fieldErrors)[0]);
        } else {
          showToast(res.error || "Gagal mengirim pengajuan.");
        }
      }
    } catch (err: unknown) {
      console.error("Gagal submit lokasi:", err);
      showToast("Terjadi kendala jaringan saat mengirim pengajuan.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const getSaranClientErrors = () => {
    const errs: Record<string, string> = {};
    if (saranParts.length === 0) {
      errs.bagian = "Bagian yang perlu diubah wajib dipilih minimal satu.";
    }
    const cleanIsi = saranPenjelasan.trim();
    if (!cleanIsi) {
      errs.isi = "Penjelasan perubahan wajib diisi.";
    } else if (cleanIsi.length < 5) {
      errs.isi = "Penjelasan perubahan minimal 5 karakter.";
    }
    const cleanBukti = saranBukti.trim();
    if (cleanBukti && !cleanBukti.toLowerCase().startsWith("https://")) {
      errs.bukti = "Bukti tautan wajib berawalan https://.";
    }
    return errs;
  };

  const activeSaranErrors = showSaranErrors
    ? { ...saranServerErrors, ...getSaranClientErrors() }
    : saranServerErrors;

  const handleSaranSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowSaranErrors(true);
    setSaranServerErrors({});

    const errs = getSaranClientErrors();
    const errKeys = Object.keys(errs);
    if (errKeys.length > 0) {
      const labelsMap: Record<string, string> = {
        bagian: "Bagian yang perlu diubah",
        isi: "Penjelasan perubahan",
        bukti: "Bukti",
      };
      showToast(formatMissingFieldsToast(errKeys.map((k) => labelsMap[k] || k)));
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await createUsulan({
        jenis: "sarankan_perubahan",
        subjek: `Saran Perubahan: ${saranTempat}`,
        objekDimaksud: saranTempat,
        isi: saranPenjelasan,
        bukti: saranBukti,
        bagian: saranParts,
      });

      if (res.success) {
        setIsSubmitted(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        if (res.fieldErrors) setSaranServerErrors(res.fieldErrors);
        showToast(res.error || "Gagal mengirim saran perubahan.");
      }
    } catch (err: unknown) {
      console.error("Gagal submit saran perubahan:", err);
      showToast("Terjadi kendala jaringan saat mengirim saran.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      {toastMessage && (
        <div className="toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}

      {/* Dua Kartu Pilihan Awal */}
      <div className="rolec" style={{ marginBottom: "20px" }}>
        <button
          type="button"
          className={`role ${selectedChoice === "lokasi" ? "on" : ""}`}
          onClick={() => {
            setSelectedChoice("lokasi");
            setIsSubmitted(false);
          }}
        >
          <h3>Ajukan Lokasi Lari</h3>
          <span className="mut">Tambahkan tempat lari baru</span>
        </button>

        <button
          type="button"
          className={`role ${selectedChoice === "saran" ? "on" : ""}`}
          onClick={() => {
            setSelectedChoice("saran");
            setIsSubmitted(false);
          }}
        >
          <h3>Sarankan Perubahan</h3>
          <span className="mut">Perbaiki data tempat lari yang sudah ada</span>
        </button>
      </div>

      {isSubmitted ? (
        <SubmissionDone />
      ) : selectedChoice === "lokasi" ? (
        /* Formulir Ajukan Lokasi Lari */
        <div className="box">
          <h2 style={{ fontSize: "20px", marginBottom: "16px" }}>
            Lokasi Lari
          </h2>

          <form onSubmit={handleLokasiSubmit} noValidate>
            <LokasiFormFields
              mode="lari"
              value={lokasiValue}
              onChange={setLokasiValue}
              errors={combinedLokasiErrors}
              showErrors={showLokasiErrors}
            />

            <div className="fbar">
              <Link href={backHref} className="btn out">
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
      ) : (
        /* Formulir Sarankan Perubahan */
        <div className="box">
          <h2 style={{ fontSize: "20px", marginBottom: "16px" }}>
            Sarankan Perubahan
          </h2>

          <form onSubmit={handleSaranSubmit} noValidate>
            {/* Pilih Nama Tempat */}
            <div className="fg">
              <label>Nama Tempat *</label>
              <select
                value={saranTempat}
                onChange={(e) => setSaranTempat(e.target.value)}
                disabled={publishedPlaces.length === 0}
              >
                {publishedPlaces.length === 0 ? (
                  <option value="">Belum ada tempat lari</option>
                ) : (
                  publishedPlaces.map((p) => (
                    <option key={p.id} value={p.nama}>
                      {p.nama}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Bagian yang perlu diubah */}
            <div className="fg">
              <label>Bagian yang perlu diubah *</label>
              <div className="mc">
                {saranOptions.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className={`chip ${saranParts.includes(opt) ? "on" : ""}`}
                    onClick={() => toggleSaranPart(opt)}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {activeSaranErrors.bagian && (
                <div className="err" style={{ display: "block" }}>
                  {activeSaranErrors.bagian}
                </div>
              )}
            </div>

            {/* Penjelasan Perubahan */}
            <div className="fg">
              <label>Penjelasan perubahan *</label>
              <textarea
                rows={3}
                placeholder="Jelaskan apa yang keliru dan apa data yang benar..."
                value={saranPenjelasan}
                onChange={(e) => setSaranPenjelasan(e.target.value)}
              />
              {activeSaranErrors.isi && (
                <div className="err" style={{ display: "block" }}>
                  {activeSaranErrors.isi}
                </div>
              )}
            </div>

            {/* Bukti (link atau foto, opsional) */}
            <div className="fg">
              <label>Bukti (link atau foto, opsional)</label>
              <input
                type="text"
                placeholder="Link foto atau bukti pendukung"
                value={saranBukti}
                onChange={(e) => setSaranBukti(e.target.value)}
              />
              {activeSaranErrors.bukti && (
                <div className="err" style={{ display: "block" }}>
                  {activeSaranErrors.bukti}
                </div>
              )}
            </div>

            <div className="fbar">
              <Link href={backHref} className="btn out">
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
    </>
  );
}

export default function LokasiChoiceForm({
  backHref = "/",
}: LokasiChoiceFormProps) {
  return (
    <Suspense fallback={<div className="empty">Memuat formulir...</div>}>
      <LokasiChoiceFormContent backHref={backHref} />
    </Suspense>
  );
}
