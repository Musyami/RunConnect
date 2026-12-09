"use client";

// components/EventFormFields.tsx
// Komponen isian formulir Event Lari sesuai PRD3 & prototipe (dipakai oleh Mitra dan Dashboard Admin).

import React, { useState } from "react";
import { EventKategoriDetail, EventTiket } from "@/data/events";
import { PoinListInput, SosmedItem, SosmedListInput } from "@/components/FormComponents";
import ImageUploader from "@/components/ImageUploader";
import { isOptionalHttpsUrl, isValidHttpsUrl } from "@/lib/validations";
import { addCustomEventJenis } from "@/lib/actions/event-jenis";
import {
  STANDARD_EVENT_JARAK,
  STANDARD_EVENT_JENIS,
  createEmptyKategori,
  createEmptyTiket,
  normalizeJenisList,
  normalizeKategoriDetail,
  toWibDateString,
} from "@/lib/event-utils";

export const SURABAYA_AREA_OPTIONS = [
  "Surabaya Pusat",
  "Surabaya Barat",
  "Surabaya Timur",
  "Surabaya Utara",
  "Surabaya Selatan",
];

export interface EventFormValue {
  judul: string;
  deskripsi: string;
  organizer: string;
  poster: string;
  benefit: string[];
  whatsapp: string;
  instagram: string;
  extra_sosmed: SosmedItem[];
  pendaftaran_mode: "tanggal" | "kuota";
  tgl_buka: string;
  tgl_tutup: string;
  alamat: string;
  link_maps: string;
  area: string;
  kecamatan: string;
  kabupaten: string;
  jenis_list: string[];
  kategori_detail: EventKategoriDetail[];
  link_daftar: string;
  link_guidebook: string;
  status?: string;
}

export function createEmptyEventForm(
  overrides?: Partial<EventFormValue>
): EventFormValue {
  return {
    judul: "",
    deskripsi: "",
    organizer: "",
    poster: "",
    benefit: [],
    whatsapp: "",
    instagram: "",
    extra_sosmed: [],
    pendaftaran_mode: "tanggal",
    tgl_buka: "",
    tgl_tutup: "",
    alamat: "",
    link_maps: "",
    area: "",
    kecamatan: "",
    kabupaten: "",
    jenis_list: [],
    kategori_detail: [createEmptyKategori()],
    link_daftar: "",
    link_guidebook: "",
    status: "dipublikasikan",
    ...overrides,
  };
}

function isRealPosterUrl(val: unknown): string {
  const str = String(val || "").trim();
  return str.startsWith("http://") || str.startsWith("https://") ? str : "";
}

// Menormalkan objek event dari database / submission lama atau baru ke EventFormValue
export function normalizeEventFormFromRecord(
  raw: Record<string, unknown>,
  defaultStatus = "dipublikasikan"
): EventFormValue {
  const hasExplicitEmptyJenis =
    Array.isArray(raw.jenis_list) &&
    raw.jenis_list.length === 0 &&
    !raw.jenis &&
    !raw.jenis_event;
  const jenisList = hasExplicitEmptyJenis
    ? []
    : normalizeJenisList(
        raw.jenis_list ?? raw.jenisList,
        raw.jenis_event ?? raw.jenisEvent ?? raw.jenis
      );
  const kat = normalizeKategoriDetail(raw);
  const mode = raw.pendaftaran_mode === "kuota" || raw.pendaftaranMode === "kuota" ? "kuota" : "tanggal";

  const rawSosmed = Array.isArray(raw.kontak_sosmed_lain)
    ? raw.kontak_sosmed_lain
    : Array.isArray(raw.extra_sosmed)
    ? raw.extra_sosmed
    : Array.isArray(raw.sosmed)
    ? raw.sosmed
    : [];

  const extraSosmed: SosmedItem[] = rawSosmed
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const obj = item as Record<string, unknown>;
      const name = String(obj.name || obj.nama || "").trim();
      const link = String(obj.link || obj.url || "").trim();
      return name || link ? { name, link } : null;
    })
    .filter(Boolean) as SosmedItem[];

  return {
    judul: String(raw.judul || ""),
    deskripsi: String(raw.deskripsi || ""),
    organizer: String(raw.organizer || ""),
    poster: isRealPosterUrl(raw.poster),
    benefit: Array.isArray(raw.benefit) ? raw.benefit.map(String) : [],
    whatsapp: String(raw.whatsapp || raw.kontak_whatsapp || raw.wa || ""),
    instagram: String(raw.instagram || raw.kontak_instagram || raw.ig || ""),
    extra_sosmed: extraSosmed,
    pendaftaran_mode: mode,
    tgl_buka: toWibDateString(raw.tgl_buka_daftar || raw.tgl_buka || raw.tglBuka || raw.buka),
    tgl_tutup:
      mode === "kuota"
        ? ""
        : toWibDateString(raw.tgl_tutup_daftar || raw.tgl_tutup || raw.tglTutup || raw.tutup),
    alamat: String(raw.alamat || ""),
    link_maps: String(raw.link_maps || raw.linkMaps || raw.maps || ""),
    area: String(raw.area || ""),
    kecamatan: String(raw.kecamatan || raw.kec || ""),
    kabupaten: String(raw.kabupaten || raw.kab || ""),
    jenis_list: jenisList,
    kategori_detail: kat.length > 0 ? kat : [createEmptyKategori()],
    link_daftar: String(raw.link_daftar || raw.linkDaftar || raw.daftar || ""),
    link_guidebook: String(raw.link_guidebook || raw.linkGuidebook || raw.guidebook || ""),
    status: String(raw.status || defaultStatus),
  };
}

export const EVENT_FIELD_LABELS: Record<string, string> = {
  judul: "Judul Event",
  deskripsi: "Deskripsi Event",
  organizer: "Nama Organizer",
  poster: "Gambar Poster",
  benefit: "Fasilitas dan Benefit",
  whatsapp: "WhatsApp (link)",
  instagram: "Instagram (link)",
  extra_sosmed: "Media Sosial Lain",
  pendaftaran: "Pendaftaran",
  alamat: "Alamat Lengkap",
  link_maps: "Link Google Maps",
  area: "Area",
  wilayah: "Wilayah",
  jenis_list: "Jenis Event",
  kategori_detail: "Kategori Jarak, Jadwal, dan Tiket",
  link_daftar: "Link Pendaftaran",
  link_guidebook: "Link Guidebook / Ketentuan",
};

// Validasi formulir Event di client agar pesan error menyebut kolom yang bermasalah (Error 5 & PRD3)
export function validateEventForm(
  val: EventFormValue,
  mode: "mitra" | "admin"
): {
  errors: Record<string, string>;
  firstKey: string | null;
  fieldLabels: string[];
} {
  const errors: Record<string, string> = {};

  if (!val.judul.trim()) {
    errors.judul = "Judul Event wajib diisi.";
  } else if (mode === "mitra" && val.judul.trim().length < 3) {
    errors.judul = "Judul Event minimal 3 karakter.";
  }

  if (mode === "mitra") {
    if (!val.deskripsi.trim()) {
      errors.deskripsi = "Deskripsi Event wajib diisi.";
    } else if (val.deskripsi.trim().length < 10) {
      errors.deskripsi = "Deskripsi Event minimal 10 karakter.";
    }

    if (!val.organizer.trim()) {
      errors.organizer = "Nama Organizer wajib diisi.";
    }

    if (!val.poster.trim()) {
      errors.poster = "Gambar Poster wajib diunggah.";
    }

    if (val.benefit.length === 0) {
      errors.benefit = "Fasilitas dan Benefit wajib diisi, minimal satu.";
    }

    if (!val.whatsapp.trim() || !isValidHttpsUrl(val.whatsapp)) {
      errors.whatsapp = "WhatsApp (link) wajib diisi dan berawalan https://.";
    }

    if (!val.instagram.trim() || !isValidHttpsUrl(val.instagram)) {
      errors.instagram = "Instagram (link) wajib diisi dan berawalan https://.";
    }

    if (
      val.extra_sosmed.some(
        (s) => !s.name.trim() || !isValidHttpsUrl(s.link)
      )
    ) {
      errors.extra_sosmed =
        "Media Sosial Lain: setiap tautan wajib berawalan https://.";
    }

    if (val.pendaftaran_mode === "tanggal" && !val.tgl_tutup.trim()) {
      errors.pendaftaran =
        'Pendaftaran: isi tanggal penutupan atau pilih "Sampai kuota habis".';
    }

    if (!val.alamat.trim()) {
      errors.alamat = "Alamat Lengkap wajib diisi.";
    }

    if (!val.link_maps.trim() || !isValidHttpsUrl(val.link_maps)) {
      errors.link_maps = "Link Google Maps wajib diisi dan berawalan https://.";
    }

    if (!val.area.trim()) {
      errors.area = "Area wajib dipilih.";
    }

    if (!val.kecamatan.trim() && !val.kabupaten.trim()) {
      errors.wilayah =
        "Wilayah (kecamatan dan/atau kabupaten/kota) wajib diisi.";
    }

    if (val.jenis_list.length === 0) {
      errors.jenis_list = "Jenis Event wajib dipilih, minimal satu.";
    }

    const activeKat = val.kategori_detail.filter(
      (c) =>
        c.j.trim() ||
        c.ds ||
        c.js ||
        c.de ||
        c.tk.some((t) => t.n.trim() || t.h !== "")
    );
    if (activeKat.length === 0) {
      errors.kategori_detail =
        "Kategori Jarak wajib diisi, minimal satu kategori beserta jaraknya.";
    } else if (activeKat.some((c) => !c.j.trim())) {
      errors.kategori_detail = "Kategori Jarak: isi jarak untuk setiap kategori.";
    } else if (
      activeKat.some(
        (c) =>
          !c.tk.some(
            (t) =>
              t.n.trim() &&
              t.h !== "" &&
              !Number.isNaN(Number(t.h)) &&
              Number(t.h) >= 0
          )
      )
    ) {
      errors.kategori_detail =
        "Tiket wajib diisi: setiap kategori perlu minimal satu tiket dengan nama dan harga (isi 0 jika gratis).";
    }

    if (!val.link_daftar.trim() || !isValidHttpsUrl(val.link_daftar)) {
      errors.link_daftar = "Link Pendaftaran wajib diisi dan berawalan https://.";
    }

    if (val.link_guidebook.trim() && !isOptionalHttpsUrl(val.link_guidebook)) {
      errors.link_guidebook =
        "Link Guidebook / Ketentuan wajib berawalan https://.";
    }
  }

  const keys = Object.keys(errors);
  return {
    errors,
    firstKey: keys[0] || null,
    fieldLabels: keys.map((k) => EVENT_FIELD_LABELS[k] || k),
  };
}

interface EventFormFieldsProps {
  mode: "mitra" | "admin";
  value: EventFormValue;
  onChange: (next: EventFormValue) => void;
  availableJenis: string[];
  onJenisAdded?: (nama: string) => void;
  errors?: Record<string, string>;
  showErrors?: boolean;
  showStatus?: boolean;
  onAdminUploadPoster?: (file: File) => void;
}

export default function EventFormFields({
  mode,
  value,
  onChange,
  availableJenis,
  onJenisAdded,
  errors = {},
  showErrors = false,
  showStatus = false,
  onAdminUploadPoster,
}: EventFormFieldsProps) {
  const [newJenisInput, setNewJenisInput] = useState("");
  const [newJenisError, setNewJenisError] = useState("");
  const [isAddingJenis, setIsAddingJenis] = useState(false);

  const reqMark = mode === "mitra" ? " *" : "";

  const setField = <K extends keyof EventFormValue>(
    key: K,
    val: EventFormValue[K]
  ) => {
    onChange({ ...value, [key]: val });
  };

  // Gabungkan daftar jenis standar, DB, dan jenis yang sudah dipilih di event ini
  const allJenisOptions = Array.from(
    new Set([
      ...STANDARD_EVENT_JENIS,
      ...availableJenis,
      ...value.jenis_list,
    ])
  ).filter(Boolean);

  const toggleJenis = (jenis: string) => {
    const exists = value.jenis_list.some(
      (j) => j.toLowerCase() === jenis.toLowerCase()
    );
    const next = exists
      ? value.jenis_list.filter((j) => j.toLowerCase() !== jenis.toLowerCase())
      : [...value.jenis_list, jenis];
    setField("jenis_list", next);
  };

  const handleAddJenis = async () => {
    const clean = newJenisInput.trim();
    if (!clean) {
      setNewJenisError("Jenis Event baru tidak boleh kosong.");
      return;
    }
    if (clean.length < 2) {
      setNewJenisError("Jenis Event baru minimal 2 karakter.");
      return;
    }

    setNewJenisError("");
    const existingOpt = allJenisOptions.find(
      (j) => j.toLowerCase() === clean.toLowerCase()
    );
    if (existingOpt) {
      if (!value.jenis_list.includes(existingOpt)) {
        setField("jenis_list", [...value.jenis_list, existingOpt]);
      }
      setNewJenisInput("");
      return;
    }

    setIsAddingJenis(true);
    try {
      const res = await addCustomEventJenis(clean);
      const savedName = res.success && res.nama ? res.nama : clean;
      onJenisAdded?.(savedName);
      setField("jenis_list", [...value.jenis_list, savedName]);
      setNewJenisInput("");
      if (!res.success && res.error) {
        setNewJenisError(res.error);
      }
    } finally {
      setIsAddingJenis(false);
    }
  };

  // Pengelola kategori jarak, jadwal, dan tiket
  const updateKategori = (
    idx: number,
    updater: (prev: EventKategoriDetail) => EventKategoriDetail
  ) => {
    const next = value.kategori_detail.map((item, i) =>
      i === idx ? updater(item) : item
    );
    setField("kategori_detail", next);
  };

  const updateTiket = (
    katIdx: number,
    tkIdx: number,
    updater: (prev: EventTiket) => EventTiket
  ) => {
    updateKategori(katIdx, (kat) => ({
      ...kat,
      tk: kat.tk.map((t, j) => (j === tkIdx ? updater(t) : t)),
    }));
  };

  const addTiketRow = (katIdx: number) => {
    updateKategori(katIdx, (kat) => ({
      ...kat,
      tk: [...kat.tk, createEmptyTiket()],
    }));
  };

  const removeTiketRow = (katIdx: number, tkIdx: number) => {
    updateKategori(katIdx, (kat) => {
      const filtered = kat.tk.filter((_, j) => j !== tkIdx);
      return {
        ...kat,
        tk: filtered.length > 0 ? filtered : [createEmptyTiket()],
      };
    });
  };

  const addKategoriBox = () => {
    setField("kategori_detail", [
      ...value.kategori_detail,
      createEmptyKategori(),
    ]);
  };

  const removeKategoriBox = (katIdx: number) => {
    const filtered = value.kategori_detail.filter((_, i) => i !== katIdx);
    setField(
      "kategori_detail",
      filtered.length > 0 ? filtered : [createEmptyKategori()]
    );
  };

  const statusSelectValue = (() => {
    const s = String(value.status || "dipublikasikan")
      .toLowerCase()
      .replace(" ", "_");
    if (s === "menunggu_review") return "Menunggu review";
    if (s === "diarsipkan") return "Diarsipkan";
    if (s === "ditolak") return "Ditolak";
    return "Dipublikasikan";
  })();

  return (
    <>
      {/* 1. Judul Event */}
      <div className="fg" data-field="judul">
        <label>Judul Event *</label>
        <input
          type="text"
          placeholder="Mis. Surabaya Sunset Run 2026"
          value={value.judul}
          onChange={(e) => setField("judul", e.target.value)}
        />
        {showErrors && errors.judul && (
          <div className="err" style={{ display: "block" }}>
            {errors.judul}
          </div>
        )}
      </div>

      {/* Status (khusus Form Event Admin) */}
      {showStatus && (
        <div className="fg" data-field="status">
          <label>Status</label>
          <select
            value={statusSelectValue}
            onChange={(e) =>
              setField(
                "status",
                e.target.value.toLowerCase().replace(" ", "_")
              )
            }
          >
            <option value="Dipublikasikan">Dipublikasikan</option>
            <option value="Menunggu review">Menunggu review</option>
            <option value="Diarsipkan">Diarsipkan</option>
            <option value="Ditolak">Ditolak</option>
          </select>
        </div>
      )}

      {/* 2. Deskripsi Event */}
      <div className="fg" data-field="deskripsi">
        <label>Deskripsi Event{reqMark}</label>
        <textarea
          rows={3}
          placeholder="Ceritakan konsep, rute singkat, atau daya tarik event..."
          value={value.deskripsi}
          onChange={(e) => setField("deskripsi", e.target.value)}
        />
        {showErrors && errors.deskripsi && (
          <div className="err" style={{ display: "block" }}>
            {errors.deskripsi}
          </div>
        )}
      </div>

      {/* 3. Nama Organizer */}
      <div className="fg" data-field="organizer">
        <label>Nama Organizer{reqMark}</label>
        <input
          type="text"
          placeholder="Mis. Komunitas Lari Surabaya"
          value={value.organizer}
          onChange={(e) => setField("organizer", e.target.value)}
        />
        {showErrors && errors.organizer && (
          <div className="err" style={{ display: "block" }}>
            {errors.organizer}
          </div>
        )}
      </div>

      {/* 4. Gambar Poster */}
      {mode === "mitra" ? (
        <div data-field="poster">
          <ImageUploader
            label="Gambar Poster"
            folder="posters"
            aspectHint="disarankan rasio 4:5"
            required={true}
            valueUrl={value.poster}
            onUploaded={(url) => setField("poster", url)}
            error={showErrors && Boolean(errors.poster)}
            errorMessage={errors.poster || "Gambar Poster wajib diunggah."}
          />
        </div>
      ) : (
        <div className="fg" data-field="poster">
          <label>Gambar Poster</label>
          {value.poster ? (
            <div className="pv">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={value.poster} alt="Poster" />
              <div className="ac">
                <label className="btn sc s" style={{ cursor: "pointer" }}>
                  Ganti
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={(e) =>
                      e.target.files?.[0] &&
                      onAdminUploadPoster?.(e.target.files[0])
                    }
                  />
                </label>
                <button
                  type="button"
                  className="btn rd s"
                  onClick={() => setField("poster", "")}
                >
                  Hapus
                </button>
              </div>
            </div>
          ) : (
            <label className="up" style={{ display: "block" }}>
              PNG/JPG/WEBP maks. 5 MB, disarankan rasio 4:5
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) =>
                  e.target.files?.[0] &&
                  onAdminUploadPoster?.(e.target.files[0])
                }
              />
            </label>
          )}
        </div>
      )}

      {/* 5. Fasilitas dan Benefit */}
      <div className="fg" data-field="benefit">
        <label>Fasilitas dan Benefit{reqMark}</label>
        <PoinListInput
          placeholder="Mis. medali finisher"
          items={value.benefit}
          onChange={(items) => setField("benefit", items)}
        />
        {showErrors && errors.benefit && (
          <div className="err" style={{ display: "block" }}>
            {errors.benefit}
          </div>
        )}
      </div>

      {/* 6. WhatsApp (link) */}
      <div className="fg" data-field="whatsapp">
        <label>WhatsApp (link){reqMark}</label>
        <input
          type="url"
          placeholder="https://wa.me/…"
          value={value.whatsapp}
          onChange={(e) => setField("whatsapp", e.target.value)}
        />
        {showErrors && errors.whatsapp && (
          <div className="err" style={{ display: "block" }}>
            {errors.whatsapp}
          </div>
        )}
      </div>

      {/* 7. Instagram (link) */}
      <div className="fg" data-field="instagram">
        <label>Instagram (link){reqMark}</label>
        <input
          type="url"
          placeholder="https://instagram.com/…"
          value={value.instagram}
          onChange={(e) => setField("instagram", e.target.value)}
        />
        {showErrors && errors.instagram && (
          <div className="err" style={{ display: "block" }}>
            {errors.instagram}
          </div>
        )}
      </div>

      {/* 8. Media Sosial Lain (opsional) */}
      <div className="fg" data-field="extra_sosmed">
        <label>Media Sosial Lain (opsional)</label>
        <SosmedListInput
          items={value.extra_sosmed}
          onChange={(items) => setField("extra_sosmed", items)}
        />
        {showErrors && errors.extra_sosmed && (
          <div className="err" style={{ display: "block" }}>
            {errors.extra_sosmed}
          </div>
        )}
      </div>

      {/* 9. Pendaftaran */}
      <div className="fg" data-field="pendaftaran">
        <label>Pendaftaran{reqMark}</label>
        <div className="wg">
          <div className="wgrow">
            <span className="wl">Tanggal buka (opsional)</span>
            <input
              type="date"
              aria-label="Tanggal buka pendaftaran"
              value={value.tgl_buka}
              onChange={(e) => setField("tgl_buka", e.target.value)}
            />
          </div>
          <div className="wgrow">
            <span className="wl">Penutupan</span>
            <select
              aria-label="Cara menutup pendaftaran"
              value={value.pendaftaran_mode}
              onChange={(e) => {
                const nextMode =
                  e.target.value === "kuota" ? "kuota" : "tanggal";
                onChange({
                  ...value,
                  pendaftaran_mode: nextMode,
                  tgl_tutup: nextMode === "kuota" ? "" : value.tgl_tutup,
                });
              }}
            >
              <option value="tanggal">Pilih tanggal tutup</option>
              <option value="kuota">Sampai kuota habis</option>
            </select>
            <input
              type="date"
              aria-label="Tanggal tutup pendaftaran"
              hidden={value.pendaftaran_mode === "kuota"}
              value={value.tgl_tutup}
              onChange={(e) => setField("tgl_tutup", e.target.value)}
            />
          </div>
        </div>
        {showErrors && errors.pendaftaran && (
          <div className="err" style={{ display: "block" }}>
            {errors.pendaftaran}
          </div>
        )}
      </div>

      {/* 10. Alamat Lengkap */}
      <div className="fg" data-field="alamat">
        <label>Alamat Lengkap{reqMark}</label>
        <input
          type="text"
          placeholder="Mis. Taman Bungkul, Jl. Raya Darmo"
          value={value.alamat}
          onChange={(e) => setField("alamat", e.target.value)}
        />
        {showErrors && errors.alamat && (
          <div className="err" style={{ display: "block" }}>
            {errors.alamat}
          </div>
        )}
      </div>

      {/* 11. Link Google Maps */}
      <div className="fg" data-field="link_maps">
        <label>Link Google Maps{reqMark}</label>
        <input
          type="url"
          placeholder="https://maps.google.com/..."
          value={value.link_maps}
          onChange={(e) => setField("link_maps", e.target.value)}
        />
        {showErrors && errors.link_maps && (
          <div className="err" style={{ display: "block" }}>
            {errors.link_maps}
          </div>
        )}
      </div>

      {/* 12. Area */}
      <div className="fg" data-field="area">
        <label>Area{reqMark}</label>
        <select
          value={value.area}
          onChange={(e) => setField("area", e.target.value)}
        >
          <option value="">Pilih…</option>
          {SURABAYA_AREA_OPTIONS.map((ar) => (
            <option key={ar} value={ar}>
              {ar}
            </option>
          ))}
        </select>
        {showErrors && errors.area && (
          <div className="err" style={{ display: "block" }}>
            {errors.area}
          </div>
        )}
      </div>

      {/* 13. Wilayah (kecamatan dan/atau kabupaten/kota) */}
      <div className="fg" data-field="wilayah">
        <label>Wilayah (kecamatan dan/atau kabupaten/kota){reqMark}</label>
        <div className="two">
          <input
            type="text"
            placeholder="Kecamatan"
            value={value.kecamatan}
            onChange={(e) => setField("kecamatan", e.target.value)}
          />
          <input
            type="text"
            placeholder="Kabupaten/Kota"
            value={value.kabupaten}
            onChange={(e) => setField("kabupaten", e.target.value)}
          />
        </div>
        {showErrors && errors.wilayah && (
          <div className="err" style={{ display: "block" }}>
            {errors.wilayah}
          </div>
        )}
      </div>

      {/* 14. Jenis Event (pilih banyak + tambah jenis baru) */}
      <div className="fg" data-field="jenis_list">
        <label>Jenis Event{reqMark}</label>
        <div className="wg">
          <div className="wgrow">
            {allJenisOptions.map((jenis) => {
              const isOn = value.jenis_list.some(
                (j) => j.toLowerCase() === jenis.toLowerCase()
              );
              return (
                <button
                  key={jenis}
                  type="button"
                  className={`chip ${isOn ? "on" : ""}`}
                  onClick={() => toggleJenis(jenis)}
                >
                  {jenis}
                </button>
              );
            })}
          </div>
          <div className="wgrow">
            <input
              type="text"
              placeholder="Jenis baru, mis. Road Run"
              aria-label="Jenis event baru"
              value={newJenisInput}
              onChange={(e) => {
                setNewJenisInput(e.target.value);
                if (newJenisError) setNewJenisError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleAddJenis();
                }
              }}
            />
            <button
              type="button"
              className="btn sm"
              disabled={isAddingJenis}
              onClick={() => void handleAddJenis()}
            >
              {isAddingJenis ? "Menambah..." : "+ Tambah Jenis"}
            </button>
          </div>
          {newJenisError && (
            <div className="err" style={{ display: "block" }}>
              {newJenisError}
            </div>
          )}
        </div>
        {showErrors && errors.jenis_list && (
          <div className="err" style={{ display: "block" }}>
            {errors.jenis_list}
          </div>
        )}
      </div>

      {/* 15. Kategori Jarak, Jadwal, dan Tiket */}
      <div className="fg" data-field="kategori_detail">
        <label>Kategori Jarak, Jadwal, dan Tiket{reqMark}</label>
        <div className="wg">
          <datalist id="wg-jarak">
            {STANDARD_EVENT_JARAK.map((jarak) => (
              <option key={jarak} value={jarak} />
            ))}
          </datalist>
          <div className="wgl">
            {value.kategori_detail.map((kat, katIdx) => (
              <div className="wgb" key={katIdx}>
                {/* Baris Jarak */}
                <div className="wgrow">
                  <span className="wl">Jarak</span>
                  <input
                    list="wg-jarak"
                    placeholder="Pilih atau ketik, mis. 5K atau 2.5K"
                    aria-label="Jarak kategori"
                    value={kat.j}
                    onChange={(e) =>
                      updateKategori(katIdx, (prev) => ({
                        ...prev,
                        j: e.target.value,
                      }))
                    }
                  />
                  <button
                    type="button"
                    className="wgx"
                    aria-label="Hapus kategori"
                    onClick={() => removeKategoriBox(katIdx)}
                  >
                    ✕
                  </button>
                </div>

                {/* Baris Mulai */}
                <div className="wgrow">
                  <span className="wl">Mulai</span>
                  <input
                    type="date"
                    aria-label="Tanggal mulai"
                    value={kat.ds}
                    onChange={(e) =>
                      updateKategori(katIdx, (prev) => ({
                        ...prev,
                        ds: e.target.value,
                      }))
                    }
                  />
                  <input
                    type="time"
                    aria-label="Jam mulai"
                    value={kat.js}
                    onChange={(e) =>
                      updateKategori(katIdx, (prev) => ({
                        ...prev,
                        js: e.target.value,
                      }))
                    }
                  />
                </div>

                {/* Baris Selesai */}
                <div className="wgrow">
                  <span className="wl">Selesai</span>
                  <input
                    type="date"
                    aria-label="Tanggal selesai"
                    value={kat.de}
                    onChange={(e) =>
                      updateKategori(katIdx, (prev) => ({
                        ...prev,
                        de: e.target.value,
                      }))
                    }
                  />
                  <select
                    aria-label="Cara mengisi waktu selesai"
                    value={kat.jm}
                    onChange={(e) => {
                      const nextJm =
                        e.target.value === "jam" || e.target.value === "durasi"
                          ? e.target.value
                          : "";
                      updateKategori(katIdx, (prev) => ({
                        ...prev,
                        jm: nextJm,
                        je: nextJm === "jam" ? prev.je : "",
                        du: nextJm === "durasi" ? prev.du : "",
                      }));
                    }}
                  >
                    <option value="">Waktu selesai: kosong</option>
                    <option value="jam">Jam selesai</option>
                    <option value="durasi">Durasi</option>
                  </select>
                  <input
                    type="time"
                    aria-label="Jam selesai"
                    hidden={kat.jm !== "jam"}
                    value={kat.je}
                    onChange={(e) =>
                      updateKategori(katIdx, (prev) => ({
                        ...prev,
                        je: e.target.value,
                      }))
                    }
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Durasi"
                    aria-label="Durasi"
                    hidden={kat.jm !== "durasi"}
                    value={kat.du}
                    onChange={(e) =>
                      updateKategori(katIdx, (prev) => ({
                        ...prev,
                        du: e.target.value,
                      }))
                    }
                  />
                  <select
                    aria-label="Satuan durasi"
                    hidden={kat.jm !== "durasi"}
                    value={kat.dun}
                    onChange={(e) =>
                      updateKategori(katIdx, (prev) => ({
                        ...prev,
                        dun: e.target.value === "jam" ? "jam" : "menit",
                      }))
                    }
                  >
                    <option value="menit">menit</option>
                    <option value="jam">jam</option>
                  </select>
                </div>

                {/* Tiket per kategori */}
                <div>
                  <span className="wl">Tiket</span>
                  <div className="tks">
                    {kat.tk.map((tiket, tkIdx) => (
                      <div className="wgrow tkr" key={tkIdx}>
                        <input
                          type="text"
                          placeholder="Nama tiket, mis. Early Bird"
                          aria-label="Nama tiket"
                          value={tiket.n}
                          onChange={(e) =>
                            updateTiket(katIdx, tkIdx, (prev) => ({
                              ...prev,
                              n: e.target.value,
                            }))
                          }
                        />
                        <input
                          type="number"
                          min="0"
                          placeholder="Harga (Rp, 0 jika gratis)"
                          aria-label="Harga tiket"
                          value={tiket.h === "" ? "" : String(tiket.h)}
                          onChange={(e) =>
                            updateTiket(katIdx, tkIdx, (prev) => ({
                              ...prev,
                              h: e.target.value === "" ? "" : e.target.value,
                            }))
                          }
                        />
                        <input
                          type="number"
                          min="1"
                          placeholder="Pax (opsional)"
                          aria-label="Jumlah orang per tiket"
                          value={tiket.p === "" ? "" : String(tiket.p)}
                          onChange={(e) =>
                            updateTiket(katIdx, tkIdx, (prev) => ({
                              ...prev,
                              p: e.target.value === "" ? "" : e.target.value,
                            }))
                          }
                        />
                        <label className="wgk">
                          <input
                            type="checkbox"
                            checked={Boolean(tiket.hb)}
                            onChange={(e) =>
                              updateTiket(katIdx, tkIdx, (prev) => ({
                                ...prev,
                                hb: e.target.checked,
                              }))
                            }
                          />{" "}
                          Tiket habis
                        </label>
                        <button
                          type="button"
                          className="wgx"
                          aria-label="Hapus tiket"
                          onClick={() => removeTiketRow(katIdx, tkIdx)}
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="chip"
                    onClick={() => addTiketRow(katIdx)}
                  >
                    + Tambah Tiket
                  </button>
                </div>
              </div>
            ))}
          </div>
          <button type="button" className="chip" onClick={addKategoriBox}>
            + Tambah Kategori
          </button>
        </div>
        {showErrors && errors.kategori_detail && (
          <div className="err" style={{ display: "block" }}>
            {errors.kategori_detail}
          </div>
        )}
      </div>

      {/* 16. Link Pendaftaran */}
      <div className="fg" data-field="link_daftar">
        <label>Link Pendaftaran{reqMark}</label>
        <input
          type="url"
          placeholder="https://..."
          value={value.link_daftar}
          onChange={(e) => setField("link_daftar", e.target.value)}
        />
        {showErrors && errors.link_daftar && (
          <div className="err" style={{ display: "block" }}>
            {errors.link_daftar}
          </div>
        )}
      </div>

      {/* 17. Link Guidebook / Ketentuan (opsional) */}
      <div className="fg" data-field="link_guidebook">
        <label>Link Guidebook / Ketentuan (opsional)</label>
        <input
          type="url"
          placeholder="https://... (opsional)"
          value={value.link_guidebook}
          onChange={(e) => setField("link_guidebook", e.target.value)}
        />
        {showErrors && errors.link_guidebook && (
          <div className="err" style={{ display: "block" }}>
            {errors.link_guidebook}
          </div>
        )}
      </div>
    </>
  );
}
