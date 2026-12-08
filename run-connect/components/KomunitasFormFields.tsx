"use client";

// components/KomunitasFormFields.tsx
// Komponen isian formulir Komunitas Lari sesuai PRD3 & prototipe (dipakai oleh Mitra dan Dashboard Admin).

import React from "react";
import { KomunitasJadwalSession } from "@/data/komunitas";
import { SosmedItem, SosmedListInput } from "@/components/FormComponents";
import ImageUploader from "@/components/ImageUploader";
import { SURABAYA_AREA_OPTIONS } from "@/components/EventFormFields";
import { isOptionalHttpsUrl, isValidHttpsUrl } from "@/lib/validations";
import {
  HARI_7,
  createEmptyKomunitasSession,
  isValidJumlahAnggota,
  normalizeJadwalList,
  normalizeJumlahAnggota,
} from "@/lib/komunitas-utils";

export interface KomunitasFormValue {
  nama: string;
  deskripsi: string;
  foto: string;
  logo: string;
  area: string;
  kecamatan: string;
  kabupaten: string;
  jumlah_anggota: string;
  keanggotaan: "Terbuka untuk umum" | "Khusus" | "";
  keanggotaan_ket: string;
  jadwal_list: KomunitasJadwalSession[];
  whatsapp: string;
  instagram: string;
  email: string;
  website: string;
  extra_sosmed: SosmedItem[];
  status?: string;
}

export function createEmptyKomunitasForm(
  overrides?: Partial<KomunitasFormValue>
): KomunitasFormValue {
  return {
    nama: "",
    deskripsi: "",
    foto: "",
    logo: "",
    area: "",
    kecamatan: "",
    kabupaten: "",
    jumlah_anggota: "",
    keanggotaan: "",
    keanggotaan_ket: "",
    jadwal_list: [createEmptyKomunitasSession()],
    whatsapp: "",
    instagram: "",
    email: "",
    website: "",
    extra_sosmed: [],
    status: "dipublikasikan",
    ...overrides,
  };
}

function isRealImageUrl(val: unknown): string {
  const s = String(val || "").trim();
  return s.startsWith("http://") || s.startsWith("https://") ? s : "";
}

// Menormalkan baris komunitas / submission lama atau baru ke KomunitasFormValue
export function normalizeKomunitasFormFromRecord(
  raw: Record<string, unknown>,
  defaultStatus = "dipublikasikan"
): KomunitasFormValue {
  const kaRaw = String(raw.keanggotaan || "").trim().toLowerCase();
  const keanggotaan: KomunitasFormValue["keanggotaan"] =
    kaRaw === "khusus"
      ? "Khusus"
      : kaRaw === "umum" || kaRaw === "terbuka untuk umum"
      ? "Terbuka untuk umum"
      : "";

  const jadwalList = normalizeJadwalList(raw);

  const rawSosmed = Array.isArray(raw.kontak_sosmed_lain)
    ? raw.kontak_sosmed_lain
    : Array.isArray(raw.extra_sosmed)
    ? raw.extra_sosmed
    : Array.isArray(raw.extraSosmed)
    ? raw.extraSosmed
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

  const rawAnggota = normalizeJumlahAnggota(
    raw.jumlah_anggota ?? raw.jumlahAnggota ?? raw.anggota
  );

  return {
    nama: String(raw.nama || ""),
    deskripsi: String(raw.deskripsi || ""),
    foto: isRealImageUrl(raw.foto),
    logo: isRealImageUrl(raw.logo),
    area: String(raw.area || ""),
    kecamatan: String(raw.kecamatan || raw.kec || ""),
    kabupaten: String(raw.kabupaten || raw.kab || ""),
    jumlah_anggota: rawAnggota === "0" ? "" : rawAnggota,
    keanggotaan,
    keanggotaan_ket: String(
      raw.keanggotaan_ket || raw.keanggotaanKet || raw.ket || ""
    ),
    jadwal_list:
      jadwalList.length > 0 ? jadwalList : [createEmptyKomunitasSession()],
    whatsapp: String(raw.whatsapp || raw.kontak_whatsapp || raw.wa || ""),
    instagram: String(raw.instagram || raw.kontak_instagram || raw.ig || ""),
    email: String(raw.email || raw.kontak_email || ""),
    website: String(raw.website || raw.kontak_website || ""),
    extra_sosmed: extraSosmed,
    status: String(raw.status || defaultStatus),
  };
}

export const KOMUNITAS_FIELD_LABELS: Record<string, string> = {
  nama: "Nama Komunitas",
  deskripsi: "Deskripsi",
  foto: "Foto Komunitas (foto bersama)",
  area: "Area",
  wilayah: "Wilayah",
  jumlah_anggota: "Jumlah Anggota",
  keanggotaan: "Keanggotaan",
  jadwal_list: "Jadwal Latihan",
  whatsapp: "WhatsApp (link)",
  instagram: "Instagram (link)",
  website: "Website",
  extra_sosmed: "Media Sosial Lain",
};

// Validasi formulir Komunitas di client (Error 5: selalu menyebut nama kolom bermasalah)
export function validateKomunitasForm(
  val: KomunitasFormValue,
  mode: "mitra" | "admin"
): {
  errors: Record<string, string>;
  firstKey: string | null;
  fieldLabels: string[];
} {
  const errors: Record<string, string> = {};

  if (!val.nama.trim()) {
    errors.nama = "Nama Komunitas wajib diisi.";
  } else if (mode === "mitra" && val.nama.trim().length < 3) {
    errors.nama = "Nama Komunitas minimal 3 karakter.";
  }

  if (mode === "mitra") {
    if (!val.deskripsi.trim()) {
      errors.deskripsi = "Deskripsi wajib diisi.";
    } else if (val.deskripsi.trim().length < 10) {
      errors.deskripsi = "Deskripsi minimal 10 karakter.";
    }

    if (!val.foto.trim()) {
      errors.foto = "Foto Komunitas (foto bersama) wajib diunggah.";
    }

    if (!val.area.trim()) {
      errors.area = "Area wajib dipilih.";
    }

    if (!val.kecamatan.trim() && !val.kabupaten.trim()) {
      errors.wilayah =
        "Wilayah (kecamatan dan/atau kabupaten/kota) wajib diisi.";
    }

    const ang = val.jumlah_anggota.trim();
    if (!ang) {
      errors.jumlah_anggota = "Jumlah Anggota wajib diisi.";
    } else if (!isValidJumlahAnggota(ang)) {
      errors.jumlah_anggota =
        "Jumlah Anggota harus berupa angka, boleh diakhiri tanda +, misalnya 1000+.";
    }

    if (!val.keanggotaan) {
      errors.keanggotaan = "Keanggotaan wajib dipilih.";
    }

    const active = val.jadwal_list.filter(
      (j) =>
        j.h ||
        j.m ||
        j.k.trim() ||
        j.jr.trim() ||
        j.pc.trim() ||
        j.jf ||
        j.pf
    );
    if (active.length === 0 || active.some((j) => !j.h || !j.m)) {
      errors.jadwal_list =
        "Jadwal Latihan wajib diisi: setiap jadwal perlu hari dan jam mulai.";
    } else if (active.some((j) => !j.k.trim())) {
      errors.jadwal_list =
        "Jadwal Latihan: lokasi kumpul wajib diisi di setiap jadwal.";
    } else if (
      active.some((j) => (!j.jf && j.jr.trim() === "") || (!j.pf && !j.pc.trim()))
    ) {
      errors.jadwal_list =
        "Jadwal Latihan: isi jarak dan pace, atau centang Fleksibel, di setiap jadwal.";
    } else if (active.some((j) => j.km.trim() && !isOptionalHttpsUrl(j.km))) {
      errors.jadwal_list =
        "Jadwal Latihan: link Google Maps lokasi kumpul wajib berawalan https://.";
    }

    if (!val.whatsapp.trim() || !isValidHttpsUrl(val.whatsapp)) {
      errors.whatsapp = "WhatsApp (link) wajib diisi dan berawalan https://.";
    }

    if (!val.instagram.trim() || !isValidHttpsUrl(val.instagram)) {
      errors.instagram = "Instagram (link) wajib diisi dan berawalan https://.";
    }

    if (val.website.trim() && !isOptionalHttpsUrl(val.website)) {
      errors.website = "Website wajib berawalan https://.";
    }

    if (
      val.extra_sosmed.some(
        (s) => !s.name.trim() || !isValidHttpsUrl(s.link)
      )
    ) {
      errors.extra_sosmed =
        "Media Sosial Lain: setiap tautan wajib berawalan https://.";
    }
  }

  const keys = Object.keys(errors);
  return {
    errors,
    firstKey: keys[0] || null,
    fieldLabels: keys.map((k) => KOMUNITAS_FIELD_LABELS[k] || k),
  };
}

interface KomunitasFormFieldsProps {
  mode: "mitra" | "admin";
  value: KomunitasFormValue;
  onChange: (next: KomunitasFormValue) => void;
  errors?: Record<string, string>;
  showErrors?: boolean;
  showStatus?: boolean;
  onAdminUploadFile?: (field: "foto" | "logo", file: File) => void;
}

export default function KomunitasFormFields({
  mode,
  value,
  onChange,
  errors = {},
  showErrors = false,
  showStatus = false,
  onAdminUploadFile,
}: KomunitasFormFieldsProps) {
  const reqMark = mode === "mitra" ? " *" : "";

  const setField = <K extends keyof KomunitasFormValue>(
    key: K,
    val: KomunitasFormValue[K]
  ) => {
    onChange({ ...value, [key]: val });
  };

  const updateSession = (
    idx: number,
    updater: (prev: KomunitasJadwalSession) => KomunitasJadwalSession
  ) => {
    setField(
      "jadwal_list",
      value.jadwal_list.map((s, i) => (i === idx ? updater(s) : s))
    );
  };

  const addSession = () => {
    setField("jadwal_list", [
      ...value.jadwal_list,
      createEmptyKomunitasSession(),
    ]);
  };

  const removeSession = (idx: number) => {
    const filtered = value.jadwal_list.filter((_, i) => i !== idx);
    setField(
      "jadwal_list",
      filtered.length > 0 ? filtered : [createEmptyKomunitasSession()]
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
      {/* 1. Nama Komunitas */}
      <div className="fg" data-field="nama">
        <label>Nama Komunitas *</label>
        <input
          type="text"
          placeholder="Mis. Surabaya Sunrise Runners"
          value={value.nama}
          onChange={(e) => setField("nama", e.target.value)}
        />
        {showErrors && errors.nama && (
          <div className="err" style={{ display: "block" }}>
            {errors.nama}
          </div>
        )}
      </div>

      {/* Status (khusus Form Komunitas Admin) */}
      {showStatus && (
        <div className="fg" data-field="status">
          <label>Status</label>
          <select
            value={statusSelectValue}
            onChange={(e) =>
              setField("status", e.target.value.toLowerCase().replace(" ", "_"))
            }
          >
            <option value="Dipublikasikan">Dipublikasikan</option>
            <option value="Menunggu review">Menunggu review</option>
            <option value="Diarsipkan">Diarsipkan</option>
            <option value="Ditolak">Ditolak</option>
          </select>
        </div>
      )}

      {/* 2. Deskripsi */}
      <div className="fg" data-field="deskripsi">
        <label>Deskripsi{reqMark}</label>
        <textarea
          rows={3}
          placeholder="Ceritakan profil, fokus latihan, dan suasana komunitas..."
          value={value.deskripsi}
          onChange={(e) => setField("deskripsi", e.target.value)}
        />
        {showErrors && errors.deskripsi && (
          <div className="err" style={{ display: "block" }}>
            {errors.deskripsi}
          </div>
        )}
      </div>

      {/* 3. Foto Komunitas (foto bersama) */}
      {mode === "mitra" ? (
        <div data-field="foto">
          <ImageUploader
            label="Foto Komunitas (foto bersama)"
            folder="community-photos"
            aspectHint="disarankan rasio 4:3"
            required={true}
            valueUrl={value.foto}
            onUploaded={(url) => setField("foto", url)}
            error={showErrors && Boolean(errors.foto)}
            errorMessage={
              errors.foto || "Foto Komunitas (foto bersama) wajib diunggah."
            }
          />
        </div>
      ) : (
        <div className="fg" data-field="foto">
          <label>Foto Komunitas (foto bersama)</label>
          {value.foto ? (
            <div className="pv">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={value.foto} alt="Foto Komunitas" />
              <div className="ac">
                <label className="btn sc s" style={{ cursor: "pointer" }}>
                  Ganti
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={(e) =>
                      e.target.files?.[0] &&
                      onAdminUploadFile?.("foto", e.target.files[0])
                    }
                  />
                </label>
                <button
                  type="button"
                  className="btn rd s"
                  onClick={() => setField("foto", "")}
                >
                  Hapus
                </button>
              </div>
            </div>
          ) : (
            <label className="up" style={{ display: "block" }}>
              Unggah foto bersama (PNG/JPG/WEBP maks. 5 MB)
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) =>
                  e.target.files?.[0] &&
                  onAdminUploadFile?.("foto", e.target.files[0])
                }
              />
            </label>
          )}
        </div>
      )}

      {/* 4. Logo */}
      {mode === "mitra" ? (
        <div data-field="logo">
          <ImageUploader
            label="Logo"
            folder="community-photos"
            aspectHint="PNG/JPG/WEBP maks. 5 MB (opsional)"
            required={false}
            valueUrl={value.logo}
            onUploaded={(url) => setField("logo", url)}
          />
        </div>
      ) : (
        <div className="fg" data-field="logo">
          <label>Logo</label>
          {value.logo ? (
            <div className="pv">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={value.logo} alt="Logo Komunitas" />
              <div className="ac">
                <label className="btn sc s" style={{ cursor: "pointer" }}>
                  Ganti
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={(e) =>
                      e.target.files?.[0] &&
                      onAdminUploadFile?.("logo", e.target.files[0])
                    }
                  />
                </label>
                <button
                  type="button"
                  className="btn rd s"
                  onClick={() => setField("logo", "")}
                >
                  Hapus
                </button>
              </div>
            </div>
          ) : (
            <label className="up" style={{ display: "block" }}>
              Unggah logo (PNG/JPG/WEBP maks. 5 MB)
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) =>
                  e.target.files?.[0] &&
                  onAdminUploadFile?.("logo", e.target.files[0])
                }
              />
            </label>
          )}
        </div>
      )}

      {/* 5. Area */}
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

      {/* 6. Wilayah (kecamatan dan/atau kabupaten/kota) */}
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

      {/* 7. Jumlah Anggota */}
      <div className="fg" data-field="jumlah_anggota">
        <label>Jumlah Anggota{reqMark}</label>
        <input
          type="text"
          inputMode="numeric"
          placeholder="Mis. 120 atau 1000+"
          aria-label="Jumlah anggota"
          value={value.jumlah_anggota}
          onChange={(e) => setField("jumlah_anggota", e.target.value)}
        />
        {showErrors && errors.jumlah_anggota && (
          <div className="err" style={{ display: "block" }}>
            {errors.jumlah_anggota}
          </div>
        )}
      </div>

      {/* 8. Keanggotaan */}
      <div className="fg" data-field="keanggotaan">
        <label>Keanggotaan{reqMark}</label>
        <select
          value={value.keanggotaan}
          onChange={(e) =>
            setField(
              "keanggotaan",
              e.target.value as KomunitasFormValue["keanggotaan"]
            )
          }
        >
          <option value="">Pilih…</option>
          <option value="Terbuka untuk umum">Terbuka untuk umum</option>
          <option value="Khusus">Khusus</option>
        </select>
        <input
          type="text"
          placeholder="Penjelasan bila Khusus, mis. khusus mahasiswa"
          style={{ marginTop: "8px" }}
          value={value.keanggotaan_ket}
          onChange={(e) => setField("keanggotaan_ket", e.target.value)}
        />
        {showErrors && errors.keanggotaan && (
          <div className="err" style={{ display: "block" }}>
            {errors.keanggotaan}
          </div>
        )}
      </div>

      {/* 9. Jadwal Latihan (per hari & sesi, latar putih bingkai jelas .wgb) */}
      <div className="fg" data-field="jadwal_list">
        <label>Jadwal Latihan{reqMark}</label>
        <div className="wg">
          <div className="wgl">
            {value.jadwal_list.map((s, idx) => (
              <div className="wgb" key={idx}>
                {/* Baris Hari & Jam Mulai/Selesai */}
                <div className="wgrow">
                  <select
                    aria-label="Hari latihan"
                    value={s.h}
                    onChange={(e) =>
                      updateSession(idx, (prev) => ({
                        ...prev,
                        h: e.target.value,
                      }))
                    }
                  >
                    <option value="">Pilih hari</option>
                    {HARI_7.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                  <span className="wl">Mulai</span>
                  <input
                    type="time"
                    aria-label="Jam mulai"
                    value={s.m}
                    onChange={(e) =>
                      updateSession(idx, (prev) => ({
                        ...prev,
                        m: e.target.value,
                      }))
                    }
                  />
                  <span className="wl">Selesai</span>
                  <input
                    type="time"
                    aria-label="Jam selesai"
                    disabled={s.sf}
                    value={s.s}
                    onChange={(e) =>
                      updateSession(idx, (prev) => ({
                        ...prev,
                        s: e.target.value,
                      }))
                    }
                  />
                  <label className="wgk">
                    <input
                      type="checkbox"
                      checked={s.sf}
                      onChange={(e) =>
                        updateSession(idx, (prev) => ({
                          ...prev,
                          sf: e.target.checked,
                          s: e.target.checked ? "" : prev.s,
                        }))
                      }
                    />{" "}
                    Fleksibel
                  </label>
                  <button
                    type="button"
                    className="wgx"
                    aria-label="Hapus jadwal"
                    onClick={() => removeSession(idx)}
                  >
                    ✕
                  </button>
                </div>

                {/* Baris Jarak */}
                <div className="wgrow">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="Jarak (km)"
                    aria-label="Jarak"
                    disabled={s.jf}
                    value={s.jr}
                    onChange={(e) =>
                      updateSession(idx, (prev) => ({
                        ...prev,
                        jr: e.target.value,
                      }))
                    }
                  />
                  <label className="wgk">
                    <input
                      type="checkbox"
                      checked={s.jf}
                      onChange={(e) =>
                        updateSession(idx, (prev) => ({
                          ...prev,
                          jf: e.target.checked,
                          jr: e.target.checked ? "" : prev.jr,
                        }))
                      }
                    />{" "}
                    Fleksibel
                  </label>
                </div>

                {/* Baris Pace */}
                <div className="wgrow">
                  <input
                    type="text"
                    placeholder="Pace, mis. 6:30"
                    aria-label="Pace"
                    disabled={s.pf}
                    value={s.pc}
                    onChange={(e) =>
                      updateSession(idx, (prev) => ({
                        ...prev,
                        pc: e.target.value,
                      }))
                    }
                  />
                  <label className="wgk">
                    <input
                      type="checkbox"
                      checked={s.pf}
                      onChange={(e) =>
                        updateSession(idx, (prev) => ({
                          ...prev,
                          pf: e.target.checked,
                          pc: e.target.checked ? "" : prev.pc,
                        }))
                      }
                    />{" "}
                    Fleksibel
                  </label>
                </div>

                {/* Baris Lokasi Kumpul & Google Maps */}
                <div className="wgrow">
                  <input
                    type="text"
                    placeholder="Lokasi kumpul: alamat lengkap"
                    aria-label="Lokasi kumpul"
                    value={s.k}
                    onChange={(e) =>
                      updateSession(idx, (prev) => ({
                        ...prev,
                        k: e.target.value,
                      }))
                    }
                  />
                  <input
                    type="url"
                    placeholder="Link Google Maps kumpul (opsional)"
                    aria-label="Link Google Maps lokasi kumpul"
                    value={s.km}
                    onChange={(e) =>
                      updateSession(idx, (prev) => ({
                        ...prev,
                        km: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>
            ))}
          </div>
          <button type="button" className="chip" onClick={addSession}>
            + Tambah Jadwal
          </button>
        </div>
        {showErrors && errors.jadwal_list && (
          <div className="err" style={{ display: "block" }}>
            {errors.jadwal_list}
          </div>
        )}
      </div>

      {/* 10. WhatsApp (link) */}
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

      {/* 11. Instagram (link) */}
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

      {/* 12. Email (opsional) */}
      <div className="fg" data-field="email">
        <label>Email (opsional)</label>
        <input
          type="email"
          placeholder="kontak@komunitas.id (opsional)"
          value={value.email}
          onChange={(e) => setField("email", e.target.value)}
        />
      </div>

      {/* 13. Website (opsional) */}
      <div className="fg" data-field="website">
        <label>Website (opsional)</label>
        <input
          type="url"
          placeholder="https://... (opsional)"
          value={value.website}
          onChange={(e) => setField("website", e.target.value)}
        />
        {showErrors && errors.website && (
          <div className="err" style={{ display: "block" }}>
            {errors.website}
          </div>
        )}
      </div>

      {/* 14. Media Sosial Lain (opsional) */}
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
    </>
  );
}
