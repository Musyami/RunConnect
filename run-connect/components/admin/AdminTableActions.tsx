"use client";

// components/admin/AdminTableActions.tsx
// Komponen tombol aksi baris tabel yang sama untuk Event, Komunitas, Lokasi Lari, dan Blog.
// Mengikuti prototype/Run_Connect_Admin.html: Edit & Arsipkan (pil biru berbingkai),
// Pulihkan (pil hijau), Hapus (pil merah). Baris Menunggu review/Draf hanya Edit & Hapus.

import React from "react";

export interface AdminTableActionsProps {
  status: string;
  disabled?: boolean;
  onEdit: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
}

export default function AdminTableActions({
  status,
  disabled = false,
  onEdit,
  onArchive,
  onRestore,
  onDelete,
}: AdminTableActionsProps) {
  const normalized = String(status || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
  const isPublished = normalized === "dipublikasikan";
  const isArchived = normalized === "diarsipkan";

  return (
    <div className="ac">
      <button
        type="button"
        className="btn sc s"
        onClick={onEdit}
      >
        Edit
      </button>

      {isPublished && (
        <button
          type="button"
          className="btn sc s"
          disabled={disabled}
          onClick={onArchive}
        >
          Arsipkan
        </button>
      )}

      {isArchived && (
        <button
          type="button"
          className="btn gr s"
          disabled={disabled}
          onClick={onRestore}
        >
          Pulihkan
        </button>
      )}

      <button
        type="button"
        className="btn rd s"
        disabled={disabled}
        onClick={onDelete}
      >
        Hapus
      </button>
    </div>
  );
}
