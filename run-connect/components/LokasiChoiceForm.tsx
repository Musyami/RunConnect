"use client";

// components/LokasiChoiceForm.tsx
// Komponen pilihan dua kartu untuk Lokasi Lari (Ajukan Lokasi Lari atau Sarankan Perubahan)
// Dipakai di /daftar/lokasi dan /akun/submit sesuai prototipe Run_Connect.html baris 282

import React, { useState } from "react";
import Link from "next/link";
import { SubmissionDone, PoinListInput } from "@/components/FormComponents";
import ImageUploader from "@/components/ImageUploader";
import { sampleTempatLari } from "@/data";
import { createSubmission } from "@/lib/actions/submissions";
import { createUsulan } from "@/lib/actions/usulan";

interface LokasiChoiceFormProps {
  backHref?: string;
}

export default function LokasiChoiceForm({ backHref = "/" }: LokasiChoiceFormProps) {
  const [selectedChoice, setSelectedChoice] = useState<"lokasi" | "saran">("lokasi");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // State Formulir Ajukan Lokasi
  const [nama, setNama] = useState("");
  const [alamat, setAlamat] = useState("");
  const [mapsUrl, setMapsUrl] = useState("");
  const [fotoUrl, setFotoUrl] = useState("");
  const [jamBuka, setJamBuka] = useState("");
  const [jamTutup, setJamTutup] = useState("");
  const [keramaian, setKeramaian] = useState("");
  const [area, setArea] = useState("");
  const [kecamatan, setKecamatan] = useState("");
  const [kabupaten, setKabupaten] = useState("");
  const [parkirTipe, setParkirTipe] = useState<"Gratis" | "Berbayar" | "">("");
  const [parkirTarif, setParkirTarif] = useState("");
  const [parkirStnk, setParkirStnk] = useState("");
  const [fasilitas, setFasilitas] = useState<string[]>([]);
  const [catatan, setCatatan] = useState("");
  const [showLokasiErrors, setShowLokasiErrors] = useState(false);

  // State Formulir Sarankan Perubahan
  const [saranTempat, setSaranTempat] = useState(sampleTempatLari[0]?.nama || "Taman Bungkul");
  const [saranParts, setSaranParts] = useState<string[]>([]);
  const [saranPenjelasan, setSaranPenjelasan] = useState("");
  const [saranBukti, setSaranBukti] = useState("");
  const [showSaranErrors, setShowSaranErrors] = useState(false);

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
    }, 2500);
  };

  const toggleSaranPart = (item: string) => {
    if (saranParts.includes(item)) {
      setSaranParts(saranParts.filter((p) => p !== item));
    } else {
      setSaranParts([...saranParts, item]);
    }
  };

  const handleLokasiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowLokasiErrors(true);

    const isParkirValid =
      parkirTipe === "Gratis" ||
      (parkirTipe === "Berbayar" && parkirTarif.trim() !== "" && parkirStnk !== "");

    const isBasicValid =
      nama.trim() !== "" &&
      alamat.trim() !== "" &&
      mapsUrl.trim() !== "" &&
      fotoUrl !== "" &&
      jamBuka !== "" &&
      jamTutup !== "" &&
      keramaian !== "" &&
      area !== "" &&
      (kecamatan.trim() !== "" || kabupaten.trim() !== "") &&
      isParkirValid &&
      fasilitas.length > 0;

    if (!isBasicValid) {
      showToast("Lengkapi kolom yang wajib diisi");
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await createSubmission("lokasi", {
        nama,
        alamat,
        mapsUrl,
        foto: fotoUrl,
        jamBuka,
        jamTutup,
        keramaian,
        area,
        kecamatan,
        kabupaten: kabupaten || "Kota Surabaya",
        parkirTipe,
        parkirTarif: Number(parkirTarif) || 0,
        parkirStnk: parkirStnk === "Ya, perlu STNK",
        fasilitas,
        catatan,
      });

      if (res.success) {
        setIsSubmitted(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        showToast(res.error || "Gagal mengirim pengajuan.");
      }
    } catch (err: unknown) {
      console.error("Gagal submit lokasi:", err);
      showToast("Terjadi kendala jaringan saat mengirim pengajuan.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaranSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowSaranErrors(true);

    if (saranParts.length === 0 || !saranPenjelasan.trim()) {
      showToast("Lengkapi kolom yang wajib diisi");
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
          <h2 style={{ fontSize: "20px", marginBottom: "16px" }}>Lokasi Lari</h2>

          <form onSubmit={handleLokasiSubmit} noValidate>
            {/* Nama Tempat */}
            <div className="fg">
              <label>Nama Tempat *</label>
              <input
                type="text"
                placeholder="Mis. Taman Flora Bratang"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
              />
              {showLokasiErrors && !nama.trim() && (
                <div className="err" style={{ display: "block" }}>
                  Kolom ini wajib diisi.
                </div>
              )}
            </div>

            {/* Alamat Lengkap */}
            <div className="fg">
              <label>Alamat Lengkap *</label>
              <input
                type="text"
                placeholder="Jl. Raya Manyar No. 80"
                value={alamat}
                onChange={(e) => setAlamat(e.target.value)}
              />
              {showLokasiErrors && !alamat.trim() && (
                <div className="err" style={{ display: "block" }}>
                  Kolom ini wajib diisi.
                </div>
              )}
            </div>

            {/* Link Google Maps */}
            <div className="fg">
              <label>Link Google Maps *</label>
              <input
                type="url"
                placeholder="https://maps.google.com/..."
                value={mapsUrl}
                onChange={(e) => setMapsUrl(e.target.value)}
              />
              {showLokasiErrors && !mapsUrl.trim() && (
                <div className="err" style={{ display: "block" }}>
                  Kolom ini wajib diisi.
                </div>
              )}
            </div>

            {/* Foto Tempat */}
            <ImageUploader
              label="Foto Tempat"
              folder="venue-photos"
              aspectHint="disarankan rasio 4:3"
              required={true}
              valueUrl={fotoUrl}
              onUploaded={(url) => setFotoUrl(url)}
              error={showLokasiErrors && !fotoUrl}
            />

            {/* Jam Buka dan Jam Tutup */}
            <div className="fg">
              <label>Jam Buka dan Jam Tutup *</label>
              <div className="fx">
                <input
                  type="time"
                  value={jamBuka}
                  onChange={(e) => setJamBuka(e.target.value)}
                />
                <input
                  type="time"
                  value={jamTutup}
                  onChange={(e) => setJamTutup(e.target.value)}
                />
              </div>
              {showLokasiErrors && (!jamBuka || !jamTutup) && (
                <div className="err" style={{ display: "block" }}>
                  Jam buka dan tutup wajib diisi.
                </div>
              )}
            </div>

            {/* Tingkat Keramaian */}
            <div className="fg">
              <label>Tingkat Keramaian *</label>
              <select
                value={keramaian}
                onChange={(e) => setKeramaian(e.target.value)}
              >
                <option value="">Pilih…</option>
                <option value="Sepi">Sepi</option>
                <option value="Sedang">Sedang</option>
                <option value="Ramai">Ramai</option>
              </select>
              {showLokasiErrors && !keramaian && (
                <div className="err" style={{ display: "block" }}>
                  Kolom ini wajib diisi.
                </div>
              )}
            </div>

            {/* Area */}
            <div className="fg">
              <label>Area *</label>
              <select value={area} onChange={(e) => setArea(e.target.value)}>
                <option value="">Pilih…</option>
                <option value="Surabaya Pusat">Surabaya Pusat</option>
                <option value="Surabaya Barat">Surabaya Barat</option>
                <option value="Surabaya Timur">Surabaya Timur</option>
                <option value="Surabaya Utara">Surabaya Utara</option>
                <option value="Surabaya Selatan">Surabaya Selatan</option>
              </select>
              {showLokasiErrors && !area && (
                <div className="err" style={{ display: "block" }}>
                  Kolom ini wajib diisi.
                </div>
              )}
            </div>

            {/* Wilayah */}
            <div className="fg">
              <label>Wilayah (kecamatan dan/atau kabupaten/kota) *</label>
              <div className="two">
                <input
                  type="text"
                  placeholder="Kecamatan"
                  value={kecamatan}
                  onChange={(e) => setKecamatan(e.target.value)}
                />
                <input
                  type="text"
                  placeholder="Kabupaten/Kota"
                  value={kabupaten}
                  onChange={(e) => setKabupaten(e.target.value)}
                />
              </div>
              {showLokasiErrors && !kecamatan.trim() && !kabupaten.trim() && (
                <div className="err" style={{ display: "block" }}>
                  Isi minimal salah satu (kecamatan atau kabupaten/kota).
                </div>
              )}
            </div>

            {/* Parkir */}
            <div className="fg">
              <label>Parkir *</label>
              <div className="mc">
                <button
                  type="button"
                  className={`chip ${parkirTipe === "Gratis" ? "on" : ""}`}
                  onClick={() => setParkirTipe("Gratis")}
                >
                  Gratis
                </button>
                <button
                  type="button"
                  className={`chip ${parkirTipe === "Berbayar" ? "on" : ""}`}
                  onClick={() => setParkirTipe("Berbayar")}
                >
                  Berbayar
                </button>
              </div>

              {parkirTipe === "Berbayar" && (
                <div className="two" style={{ marginTop: "8px" }}>
                  <input
                    type="number"
                    min="0"
                    placeholder="Tarif (Rp)"
                    value={parkirTarif}
                    onChange={(e) => setParkirTarif(e.target.value)}
                  />
                  <select
                    value={parkirStnk}
                    onChange={(e) => setParkirStnk(e.target.value)}
                  >
                    <option value="">Perlu STNK?</option>
                    <option value="Ya, perlu STNK">Ya, perlu STNK</option>
                    <option value="Tidak perlu STNK">Tidak perlu STNK</option>
                  </select>
                </div>
              )}
              {showLokasiErrors && !parkirTipe && (
                <div className="err" style={{ display: "block" }}>
                  Pilih salah satu tipe parkir.
                </div>
              )}
            </div>

            {/* Fasilitas */}
            <div className="fg">
              <label>Fasilitas *</label>
              <PoinListInput
                placeholder="Mis. Toilet, Musala, Air minum"
                items={fasilitas}
                onChange={setFasilitas}
              />
              {showLokasiErrors && fasilitas.length === 0 && (
                <div className="err" style={{ display: "block" }}>
                  Tambahkan minimal 1 fasilitas.
                </div>
              )}
            </div>

            {/* Catatan (opsional) */}
            <div className="fg">
              <label>Catatan (opsional)</label>
              <input
                type="text"
                placeholder="Mis. Ramai saat sore hari"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
              />
            </div>

            {/* Bar Tombol Aksi */}
            <div className="fbar">
              <Link href={backHref} className="btn out">
                Kembali
              </Link>
              <button type="submit" className="btn" disabled={isSubmitting}>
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
              >
                {sampleTempatLari.map((p) => (
                  <option key={p.id} value={p.nama}>
                    {p.nama}
                  </option>
                ))}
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
              {showSaranErrors && saranParts.length === 0 && (
                <div className="err" style={{ display: "block" }}>
                  Pilih minimal satu bagian yang perlu diubah.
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
              {showSaranErrors && !saranPenjelasan.trim() && (
                <div className="err" style={{ display: "block" }}>
                  Kolom ini wajib diisi.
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
            </div>

            {/* Bar Tombol Aksi */}
            <div className="fbar">
              <Link href={backHref} className="btn out">
                Kembali
              </Link>
              <button type="submit" className="btn" disabled={isSubmitting}>
                {isSubmitting ? "Mengirim..." : "Kirim untuk Review"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
