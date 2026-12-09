"use client";

// components/LokasiFormFields.tsx
// Komponen isian formulir Tempat Lari sesuai PRD3 & prototipe (dipakai oleh Pengguna Lari dan Dashboard Admin).

import React from "react";
import {
  TempatJamMingguan,
  TempatKeramaianItem,
  TempatParkirItem,
} from "@/data/tempat-lari";
import { PoinListInput } from "@/components/FormComponents";
import ImageUploader from "@/components/ImageUploader";
import { SURABAYA_AREA_OPTIONS } from "@/components/EventFormFields";
import { isValidHttpsUrl } from "@/lib/validations";
import {
  HARI_7,
  KERAMAIAN_LEVELS,
  KERAMAIAN_PERIODS,
  createDefaultParkirList,
  createEmptyJamMingguan,
  normalizeJamMingguan,
  normalizeKeramaianJadwal,
  normalizeParkirList,
} from "@/lib/tempat-lari-utils";

export interface LokasiFormValue {
  nama: string;
  alamat: string;
  link_maps: string;
  foto: string;
  jam_buka_mingguan: TempatJamMingguan;
  keramaian_jadwal: TempatKeramaianItem[];
  area: string;
  kecamatan: string;
  kabupaten: string;
  parkir_list: TempatParkirItem[];
  fasilitas: string[];
  catatan: string;
  status?: string;
  lat?: string;
  lng?: string;
}

export function createEmptyLokasiForm(
  overrides?: Partial<LokasiFormValue>
): LokasiFormValue {
  return {
    nama: "",
    alamat: "",
    link_maps: "",
    foto: "",
    jam_buka_mingguan: createEmptyJamMingguan(),
    keramaian_jadwal: [{ w: "Sepanjang hari", k: "" }],
    area: "",
    kecamatan: "",
    kabupaten: "",
    parkir_list: createDefaultParkirList(),
    fasilitas: [],
    catatan: "",
    status: "dipublikasikan",
    ...overrides,
  };
}

function isRealImageUrl(val: unknown): string {
  const s = String(val || "").trim();
  return s.startsWith("http://") || s.startsWith("https://") ? s : "";
}

// Menormalkan baris tempat_lari / submission lama atau baru ke LokasiFormValue
export function normalizeLokasiFormFromRecord(
  raw: Record<string, unknown>,
  defaultStatus = "dipublikasikan"
): LokasiFormValue {
  const jamBukaMingguan = normalizeJamMingguan(raw);
  const keramaianJadwal = normalizeKeramaianJadwal(raw);
  const parkirList = normalizeParkirList(raw, { preserveEmpty: true });

  return {
    nama: String(raw.nama || ""),
    alamat: String(raw.alamat || ""),
    link_maps: String(raw.link_maps || raw.mapsUrl || raw.linkMaps || raw.maps || ""),
    foto: isRealImageUrl(raw.foto),
    jam_buka_mingguan: jamBukaMingguan,
    keramaian_jadwal:
      keramaianJadwal.length > 0
        ? keramaianJadwal
        : [{ w: "Sepanjang hari", k: "" }],
    area: String(raw.area || ""),
    kecamatan: String(raw.kecamatan || raw.kec || ""),
    kabupaten: String(raw.kabupaten || raw.kab || ""),
    parkir_list:
      parkirList.length > 0 ? parkirList : createDefaultParkirList(),
    fasilitas: Array.isArray(raw.fasilitas) ? raw.fasilitas.map(String) : [],
    catatan: String(raw.catatan || ""),
    status: String(raw.status || defaultStatus),
    lat: raw.lat != null && raw.lat !== "" ? String(raw.lat) : "",
    lng: raw.lng != null && raw.lng !== "" ? String(raw.lng) : "",
  };
}

export const LOKASI_FIELD_LABELS: Record<string, string> = {
  nama: "Nama Tempat",
  alamat: "Alamat Lengkap",
  link_maps: "Link Google Maps",
  foto: "Foto Tempat",
  jam_buka_mingguan: "Hari dan Jam Buka",
  keramaian_jadwal: "Tingkat Keramaian",
  area: "Area",
  wilayah: "Wilayah",
  parkir_list: "Parkir",
  fasilitas: "Fasilitas",
};

// Validasi formulir Tempat Lari di client (Error 5: selalu menyebut kolom bermasalah)
export function validateLokasiForm(
  val: LokasiFormValue,
  mode: "lari" | "admin"
): {
  errors: Record<string, string>;
  firstKey: string | null;
  fieldLabels: string[];
} {
  const errors: Record<string, string> = {};

  if (!val.nama.trim()) {
    errors.nama = "Nama Tempat wajib diisi.";
  } else if (mode === "lari" && val.nama.trim().length < 3) {
    errors.nama = "Nama Tempat minimal 3 karakter.";
  }

  if (mode === "lari") {
    if (!val.alamat.trim()) {
      errors.alamat = "Alamat Lengkap wajib diisi.";
    } else if (val.alamat.trim().length < 5) {
      errors.alamat = "Alamat Lengkap minimal 5 karakter.";
    }

    if (!val.link_maps.trim() || !isValidHttpsUrl(val.link_maps)) {
      errors.link_maps =
        "Link Google Maps wajib diisi dan berawalan https://.";
    }

    if (!val.foto.trim()) {
      errors.foto = "Foto Tempat wajib diunggah.";
    }

    const badDays = HARI_7.filter((h) => {
      const d = val.jam_buka_mingguan[h];
      return !d || (!d.x && (!d.a || !d.z));
    });
    if (badDays.length > 0) {
      errors.jam_buka_mingguan =
        "Hari dan Jam Buka: isi jam buka dan jam tutup, atau centang Tutup, untuk " +
        badDays.join(", ") +
        ".";
    }

    const activeCrowd = val.keramaian_jadwal.filter((k) => Boolean(k.k));
    if (activeCrowd.length === 0) {
      errors.keramaian_jadwal =
        "Tingkat Keramaian wajib diisi, minimal satu waktu beserta tingkatnya.";
    }

    if (!val.area.trim()) {
      errors.area = "Area wajib dipilih.";
    }

    if (!val.kecamatan.trim() && !val.kabupaten.trim()) {
      errors.wilayah =
        "Wilayah (kecamatan dan/atau kabupaten/kota) wajib diisi.";
    }

    for (const p of val.parkir_list) {
      if (!p.n.trim()) {
        errors.parkir_list = "Parkir: isi jenis kendaraan yang ditambahkan.";
        break;
      }
      if (!p.av) {
        errors.parkir_list = `Parkir ${p.n}: pilih Tersedia atau Tidak tersedia.`;
        break;
      }
      if (p.av === "Tersedia") {
        if (!p.pt) {
          errors.parkir_list = `Parkir ${p.n}: pilih Gratis atau Berbayar.`;
          break;
        }
        if (p.pt === "Berbayar" && p.tf.trim() === "") {
          errors.parkir_list = `Parkir ${p.n}: isi tarif karena berbayar.`;
          break;
        }
        if (!p.st) {
          errors.parkir_list = `Parkir ${p.n}: pilih perlu STNK atau tidak.`;
          break;
        }
      }
    }

    if (val.fasilitas.length === 0) {
      errors.fasilitas = "Fasilitas wajib diisi, minimal satu.";
    }
  }

  const keys = Object.keys(errors);
  return {
    errors,
    firstKey: keys[0] || null,
    fieldLabels: keys.map((k) => LOKASI_FIELD_LABELS[k] || k),
  };
}

interface LokasiFormFieldsProps {
  mode: "lari" | "admin";
  value: LokasiFormValue;
  onChange: (next: LokasiFormValue) => void;
  errors?: Record<string, string>;
  showErrors?: boolean;
  showStatus?: boolean;
  onAdminUploadFoto?: (file: File) => void;
}

export default function LokasiFormFields({
  mode,
  value,
  onChange,
  errors = {},
  showErrors = false,
  showStatus = false,
  onAdminUploadFoto,
}: LokasiFormFieldsProps) {
  const reqMark = mode === "lari" ? " *" : "";

  const setField = <K extends keyof LokasiFormValue>(
    key: K,
    val: LokasiFormValue[K]
  ) => {
    onChange({ ...value, [key]: val });
  };

  const updateHari = (
    day: string,
    patch: Partial<LokasiFormValue["jam_buka_mingguan"][string]>
  ) => {
    const prev = value.jam_buka_mingguan[day] || { x: false, a: "", z: "" };
    setField("jam_buka_mingguan", {
      ...value.jam_buka_mingguan,
      [day]: { ...prev, ...patch },
    });
  };

  const updateCrowd = (idx: number, patch: Partial<TempatKeramaianItem>) => {
    setField(
      "keramaian_jadwal",
      value.keramaian_jadwal.map((item, i) =>
        i === idx ? { ...item, ...patch } : item
      )
    );
  };

  const addCrowd = () => {
    setField("keramaian_jadwal", [
      ...value.keramaian_jadwal,
      { w: KERAMAIAN_PERIODS[0], k: "" },
    ]);
  };

  const removeCrowd = (idx: number) => {
    const next = value.keramaian_jadwal.filter((_, i) => i !== idx);
    setField(
      "keramaian_jadwal",
      next.length > 0 ? next : [{ w: "Sepanjang hari", k: "" }]
    );
  };

  const updateParkir = (idx: number, patch: Partial<TempatParkirItem>) => {
    setField(
      "parkir_list",
      value.parkir_list.map((p, i) => (i === idx ? { ...p, ...patch } : p))
    );
  };

  const addParkir = () => {
    setField("parkir_list", [
      ...value.parkir_list,
      { n: "", av: "", pt: "", tf: "", st: "" },
    ]);
  };

  const removeParkir = (idx: number) => {
    setField(
      "parkir_list",
      value.parkir_list.filter((_, i) => i !== idx)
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
      {/* 1. Nama Tempat */}
      <div className="fg" data-field="nama">
        <label>Nama Tempat *</label>
        <input
          type="text"
          placeholder="Mis. Taman Bungkul"
          value={value.nama}
          onChange={(e) => setField("nama", e.target.value)}
        />
        {showErrors && errors.nama && (
          <div className="err" style={{ display: "block" }}>
            {errors.nama}
          </div>
        )}
      </div>

      {/* Status (khusus Form Lokasi Admin) */}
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

      {/* 2. Alamat Lengkap */}
      <div className="fg" data-field="alamat">
        <label>Alamat Lengkap{reqMark}</label>
        <input
          type="text"
          placeholder="Mis. Jl. Taman Bungkul, Darmo, Kec. Wonokromo"
          value={value.alamat}
          onChange={(e) => setField("alamat", e.target.value)}
        />
        {showErrors && errors.alamat && (
          <div className="err" style={{ display: "block" }}>
            {errors.alamat}
          </div>
        )}
      </div>

      {/* 3. Link Google Maps */}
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

      {/* 4. Foto Tempat */}
      {mode === "lari" ? (
        <div data-field="foto">
          <ImageUploader
            label="Foto Tempat"
            folder="venue-photos"
            aspectHint="disarankan rasio 4:3"
            required={true}
            valueUrl={value.foto}
            onUploaded={(url) => setField("foto", url)}
            error={showErrors && Boolean(errors.foto)}
            errorMessage={errors.foto || "Foto Tempat wajib diunggah."}
          />
        </div>
      ) : (
        <div className="fg" data-field="foto">
          <label>Foto Tempat</label>
          {value.foto ? (
            <div className="pv">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={value.foto} alt="Foto Tempat" />
              <div className="ac">
                <label className="btn sc s" style={{ cursor: "pointer" }}>
                  Ganti
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={(e) =>
                      e.target.files?.[0] &&
                      onAdminUploadFoto?.(e.target.files[0])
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
              Unggah foto tempat (PNG/JPG/WEBP maks. 5 MB)
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) =>
                  e.target.files?.[0] &&
                  onAdminUploadFoto?.(e.target.files[0])
                }
              />
            </label>
          )}
        </div>
      )}

      {/* 5. Hari dan Jam Buka (7 hari Senin..Minggu, boleh tutup) */}
      <div className="fg" data-field="jam_buka_mingguan">
        <label>Hari dan Jam Buka{reqMark}</label>
        <div className="wg">
          {HARI_7.map((day) => {
            const d = value.jam_buka_mingguan[day] || {
              x: false,
              a: "",
              z: "",
            };
            return (
              <div className="wgrow" key={day}>
                <b className="wd">{day}</b>
                <label className="wgk">
                  <input
                    type="checkbox"
                    checked={Boolean(d.x)}
                    onChange={(e) =>
                      updateHari(day, {
                        x: e.target.checked,
                        a: e.target.checked ? "" : d.a,
                        z: e.target.checked ? "" : d.z,
                      })
                    }
                  />{" "}
                  Tutup
                </label>
                <input
                  type="time"
                  aria-label={`Jam buka ${day}`}
                  disabled={Boolean(d.x)}
                  value={d.a}
                  onChange={(e) => updateHari(day, { a: e.target.value })}
                />
                <span>–</span>
                <input
                  type="time"
                  aria-label={`Jam tutup ${day}`}
                  disabled={Boolean(d.x)}
                  value={d.z}
                  onChange={(e) => updateHari(day, { z: e.target.value })}
                />
              </div>
            );
          })}
        </div>
        {showErrors && errors.jam_buka_mingguan && (
          <div className="err" style={{ display: "block" }}>
            {errors.jam_buka_mingguan}
          </div>
        )}
      </div>

      {/* 6. Tingkat Keramaian per waktu */}
      <div className="fg" data-field="keramaian_jadwal">
        <label>Tingkat Keramaian{reqMark}</label>
        <div className="wg">
          <div className="wgl">
            {value.keramaian_jadwal.map((item, idx) => (
              <div className="wgrow" key={idx}>
                <select
                  aria-label="Waktu"
                  value={item.w}
                  onChange={(e) => updateCrowd(idx, { w: e.target.value })}
                >
                  {KERAMAIAN_PERIODS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Tingkat keramaian"
                  value={item.k}
                  onChange={(e) =>
                    updateCrowd(idx, {
                      k: e.target.value as TempatKeramaianItem["k"],
                    })
                  }
                >
                  <option value="">Pilih tingkat</option>
                  {KERAMAIAN_LEVELS.map((lv) => (
                    <option key={lv} value={lv}>
                      {lv}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="wgx"
                  aria-label="Hapus"
                  onClick={() => removeCrowd(idx)}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="chip" onClick={addCrowd}>
            + Tambah Keramaian
          </button>
        </div>
        {showErrors && errors.keramaian_jadwal && (
          <div className="err" style={{ display: "block" }}>
            {errors.keramaian_jadwal}
          </div>
        )}
      </div>

      {/* 7. Area */}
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

      {/* 8. Wilayah */}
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

      {/* 9. Parkir per jenis kendaraan (Motor, Mobil, + kendaraan baru) */}
      <div className="fg" data-field="parkir_list">
        <label>Parkir{reqMark}</label>
        <div className="wg">
          <div className="wgl">
            {value.parkir_list.map((p, idx) => {
              const isFixed =
                idx < 2 &&
                (p.n.toLowerCase() === "motor" || p.n.toLowerCase() === "mobil");
              return (
                <div className="wgb" key={idx}>
                  <div className="wgrow">
                    {isFixed ? (
                      <b>{p.n}</b>
                    ) : (
                      <>
                        <input
                          type="text"
                          placeholder="Jenis kendaraan, mis. Sepeda"
                          aria-label="Jenis kendaraan"
                          value={p.n}
                          onChange={(e) =>
                            updateParkir(idx, { n: e.target.value })
                          }
                        />
                        <button
                          type="button"
                          className="wgx"
                          aria-label="Hapus kendaraan"
                          onClick={() => removeParkir(idx)}
                        >
                          ✕
                        </button>
                      </>
                    )}
                  </div>

                  {/* Pilihan Tersedia / Tidak tersedia */}
                  <div className="wgrow pvrow">
                    {(["Tersedia", "Tidak tersedia"] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        className={`chip ${p.av === opt ? "on" : ""}`}
                        onClick={() =>
                          updateParkir(idx, {
                            av: opt,
                            ...(opt === "Tidak tersedia"
                              ? { pt: "", tf: "", st: "" }
                              : {}),
                          })
                        }
                      >
                        {opt}
                      </button>
                    ))}
                  </div>

                  {/* Detail bila Tersedia */}
                  <div className="pvd" hidden={p.av !== "Tersedia"}>
                    <div className="wgrow pkrow">
                      {(["Gratis", "Berbayar"] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          className={`chip ${p.pt === opt ? "on" : ""}`}
                          onClick={() =>
                            updateParkir(idx, {
                              pt: opt,
                              tf: opt === "Gratis" ? "" : p.tf,
                            })
                          }
                        >
                          {opt}
                        </button>
                      ))}
                      <input
                        type="number"
                        min="0"
                        placeholder="Tarif (Rp)"
                        aria-label={`Tarif parkir ${p.n}`}
                        hidden={p.pt !== "Berbayar"}
                        value={p.tf}
                        onChange={(e) =>
                          updateParkir(idx, { tf: e.target.value })
                        }
                      />
                    </div>
                    <div className="wgrow">
                      <select
                        aria-label={`Perlu STNK ${p.n}`}
                        value={p.st}
                        onChange={(e) =>
                          updateParkir(idx, {
                            st: e.target.value as TempatParkirItem["st"],
                          })
                        }
                      >
                        <option value="">Perlu STNK?</option>
                        <option value="ya">Ya, perlu STNK</option>
                        <option value="tidak">Tidak perlu STNK</option>
                      </select>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <button type="button" className="chip" onClick={addParkir}>
            + Tambah Kendaraan
          </button>
          <small className="mut">
            Parkir gratis yang memakai karcis dan meminta STNK tetap dipilih
            &quot;Ya, perlu STNK&quot;.
          </small>
        </div>
        {showErrors && errors.parkir_list && (
          <div className="err" style={{ display: "block" }}>
            {errors.parkir_list}
          </div>
        )}
      </div>

      {/* 10. Fasilitas */}
      <div className="fg" data-field="fasilitas">
        <label>Fasilitas{reqMark}</label>
        <PoinListInput
          placeholder="Mis. toilet"
          items={value.fasilitas}
          onChange={(items) => setField("fasilitas", items)}
        />
        {showErrors && errors.fasilitas && (
          <div className="err" style={{ display: "block" }}>
            {errors.fasilitas}
          </div>
        )}
      </div>

      {/* 11. Catatan (opsional) */}
      <div className="fg" data-field="catatan">
        <label>Catatan (opsional)</label>
        <textarea
          rows={2}
          placeholder="Tambahkan informasi penting seperti waktu terbaik, kondisi trek, dll..."
          value={value.catatan}
          onChange={(e) => setField("catatan", e.target.value)}
        />
      </div>
    </>
  );
}
