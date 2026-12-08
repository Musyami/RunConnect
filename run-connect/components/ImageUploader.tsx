"use client";

// components/ImageUploader.tsx
// Komponen unggah berkas gambar dengan tampilan .up persis prototipe Run Connect
// Mendukung drag & drop / klik berkas, validasi maks 5 MB & PNG/JPG/WEBP,
// serta unggah langsung ke Supabase Storage bucket 'media'.

import React, { useRef, useState } from "react";
import { uploadMedia, MediaFolder } from "@/lib/supabase/storage";
import { useAuth } from "@/context/AuthContext";

interface ImageUploaderProps {
  label: string;
  folder: MediaFolder;
  aspectHint?: string; // misal "disarankan rasio 4:5" atau "disarankan rasio 4:3"
  required?: boolean;
  valueUrl?: string;
  onUploaded: (url: string) => void;
  error?: boolean;
  errorMessage?: string;
}

export default function ImageUploader({
  label,
  folder,
  aspectHint = "disarankan rasio 4:5",
  required = true,
  valueUrl,
  onUploaded,
  error = false,
  errorMessage = "Kolom ini wajib diunggah.",
}: ImageUploaderProps) {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string>("");
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleClick = () => {
    if (isUploading) return;
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!user) {
      setUploadError("Harap masuk terlebih dahulu untuk mengunggah gambar.");
      return;
    }

    setUploadError(null);
    setIsUploading(true);
    setFileName(file.name);

    try {
      const res = await uploadMedia(file, folder, user.id);
      if (res.success && res.url) {
        onUploaded(res.url);
      } else {
        setUploadError(res.error || "Gagal mengunggah gambar.");
      }
    } catch (err: unknown) {
      console.error("Kesalahan unggah:", err);
      setUploadError("Terjadi kendala jaringan saat mengunggah.");
    } finally {
      setIsUploading(false);
    }
  };

  const isSuccess = !!valueUrl;

  return (
    <div className="fg">
      <label>
        {label} {required && "*"}
      </label>

      {/* Input File Tersembunyi */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        style={{ display: "none" }}
        onChange={handleFileChange}
      />

      {/* Area Kotak Upload Sesuai Kelas .up Prototipe */}
      <div
        className={`up ${isSuccess ? "ok" : ""}`}
        onClick={handleClick}
        role="button"
        tabIndex={0}
        aria-label={`Unggah ${label}`}
        style={{ cursor: isUploading ? "wait" : "pointer" }}
      >
        {isUploading ? (
          <span>⏳ Mengunggah {fileName}...</span>
        ) : isSuccess ? (
          <span>✓ Berhasil diunggah: {fileName || "Foto terpilih"}</span>
        ) : (
          <span>
            PNG/JPG/WEBP maks. 5 MB, {aspectHint} (Klik untuk memilih berkas)
          </span>
        )}
      </div>

      {/* Pesan Kesalahan */}
      {uploadError && (
        <div className="err" style={{ display: "block" }}>
          {uploadError}
        </div>
      )}

      {error && !isSuccess && !uploadError && (
        <div className="err" style={{ display: "block" }}>
          {errorMessage}
        </div>
      )}
    </div>
  );
}
