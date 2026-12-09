// lib/tempat-lari-utils.ts
// Kumpulan helper bersama untuk struktur baru Tempat Lari Tahap 3 (PRD 3 & Run_Connect.html):
// - Jam buka 7 hari (Senin..Minggu, boleh tutup)
// - Tingkat keramaian per waktu + deteksi keramaian saat ini (WIB)
// - Parkir per jenis kendaraan (Motor, Mobil, + kendaraan lain)

import type {
  TempatJamHari,
  TempatJamMingguan,
  TempatKeramaianItem,
  TempatParkirItem,
} from "@/data/tempat-lari";

export const HARI_7 = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
  "Minggu",
];

export const KERAMAIAN_PERIODS = [
  "Sepanjang hari",
  "Pagi (04.00–10.00)",
  "Siang (10.00–15.00)",
  "Sore (15.00–19.00)",
  "Malam (19.00–04.00)",
];

export const KERAMAIAN_LEVELS: Array<"Sepi" | "Sedang" | "Ramai"> = [
  "Sepi",
  "Sedang",
  "Ramai",
];

function normalizeTimeColon(val: unknown): string {
  const s = String(val || "").trim().replace(/\./g, ":");
  const m = s.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return "";
  const hh = Number(m[1]);
  if (hh === 24) return "23:59";
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

export function formatDotsTime(val: string): string {
  return val ? val.replace(/:/g, ".") : "";
}

export function createEmptyJamMingguan(): TempatJamMingguan {
  const out: TempatJamMingguan = {};
  for (const h of HARI_7) {
    out[h] = { x: false, a: "", z: "" };
  }
  return out;
}

export function createDefaultParkirList(): TempatParkirItem[] {
  return [
    { n: "Motor", av: "", pt: "", tf: "", st: "" },
    { n: "Mobil", av: "", pt: "", tf: "", st: "" },
  ];
}

// Menormalkan jam_buka_mingguan dari row database atau submission lama/baru
export function normalizeJamMingguan(
  rawRow: Record<string, unknown>
): TempatJamMingguan {
  const src =
    (rawRow.jam_buka_mingguan && typeof rawRow.jam_buka_mingguan === "object"
      ? rawRow.jam_buka_mingguan
      : rawRow.bk && typeof rawRow.bk === "object"
      ? rawRow.bk
      : null) as Record<string, unknown> | null;

  if (src && Object.keys(src).length > 0) {
    const out: TempatJamMingguan = {};
    for (const h of HARI_7) {
      const entry =
        src[h] && typeof src[h] === "object"
          ? (src[h] as Record<string, unknown>)
          : null;
      const closed = Boolean(entry?.x);
      out[h] = {
        x: closed,
        a: closed ? "" : normalizeTimeColon(entry?.a),
        z: closed ? "" : normalizeTimeColon(entry?.z),
      };
    }
    return out;
  }

  // Fallback data lama
  const a = normalizeTimeColon(rawRow.jam_buka || rawRow.jamBuka || rawRow.buka);
  const z = normalizeTimeColon(rawRow.jam_tutup || rawRow.jamTutup || rawRow.tutup);
  const out = createEmptyJamMingguan();
  if (a || z) {
    for (const h of HARI_7) {
      out[h] = { x: false, a, z };
    }
  }
  return out;
}

// Menormalkan keramaian_jadwal dari row database atau submission lama/baru
export function normalizeKeramaianJadwal(
  rawRow: Record<string, unknown>
): TempatKeramaianItem[] {
  const rawList = Array.isArray(rawRow.keramaian_jadwal)
    ? rawRow.keramaian_jadwal
    : Array.isArray(rawRow.kr)
    ? rawRow.kr
    : null;

  if (rawList && rawList.length > 0) {
    return rawList
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const o = item as Record<string, unknown>;
        const kRaw = String(o.k || "").trim().toLowerCase();
        const k: "Sepi" | "Sedang" | "Ramai" | "" =
          kRaw === "sepi"
            ? "Sepi"
            : kRaw === "sedang"
            ? "Sedang"
            : kRaw === "ramai"
            ? "Ramai"
            : "";
        return {
          w: String(o.w || "Sepanjang hari").trim(),
          k,
        } satisfies TempatKeramaianItem;
      })
      .filter((x): x is TempatKeramaianItem => Boolean(x && x.k));
  }

  const legacy = String(rawRow.keramaian || "").trim().toLowerCase();
  if (legacy === "sepi" || legacy === "sedang" || legacy === "ramai") {
    return [
      {
        w: "Sepanjang hari",
        k: legacy === "sepi" ? "Sepi" : legacy === "ramai" ? "Ramai" : "Sedang",
      },
    ];
  }

  return [];
}

// Menormalkan parkir_list agar Motor & Mobil selalu ada di awal diikuti kendaraan tambahan
// preserveEmpty = true dipakai saat mengisi/mengedit form agar kendaraan baru yang belum diisi tidak langsung terhapus
export function normalizeParkirList(
  rawRow: Record<string, unknown>,
  options?: { preserveEmpty?: boolean }
): TempatParkirItem[] {
  const preserveEmpty = Boolean(options?.preserveEmpty);
  const rawList = Array.isArray(rawRow.parkir_list)
    ? rawRow.parkir_list
    : Array.isArray(rawRow.pr)
    ? rawRow.pr
    : null;

  if (rawList && rawList.length > 0) {
    const mapped = rawList
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const o = item as Record<string, unknown>;
        const avRaw = String(o.av || "").trim();
        const av: TempatParkirItem["av"] =
          avRaw === "Tersedia" || avRaw === "Tidak tersedia" ? avRaw : "";
        const ptRaw = String(o.pt || "").trim();
        const pt: TempatParkirItem["pt"] =
          av === "Tersedia" && (ptRaw === "Gratis" || ptRaw === "Berbayar")
            ? ptRaw
            : "";
        const stRaw = String(o.st || "").trim().toLowerCase();
        const st: TempatParkirItem["st"] =
          av === "Tersedia" && (stRaw === "ya" || stRaw === "tidak")
            ? stRaw
            : "";
        return {
          n: String(o.n || "").trim(),
          av,
          pt,
          tf:
            av === "Tersedia" && pt === "Berbayar" && o.tf != null
              ? String(o.tf).trim()
              : "",
          st,
        } satisfies TempatParkirItem;
      })
      .filter((x): x is TempatParkirItem =>
        preserveEmpty ? Boolean(x) : Boolean(x && (x.n || x.av))
      );

    const motorIdx = mapped.findIndex((x) => x.n.toLowerCase() === "motor");
    const motor =
      motorIdx >= 0
        ? mapped[motorIdx]
        : ({ n: "Motor", av: "", pt: "", tf: "", st: "" } satisfies TempatParkirItem);
    const mobilIdx = mapped.findIndex(
      (x, idx) => idx !== motorIdx && x.n.toLowerCase() === "mobil"
    );
    const mobil =
      mobilIdx >= 0
        ? mapped[mobilIdx]
        : ({ n: "Mobil", av: "", pt: "", tf: "", st: "" } satisfies TempatParkirItem);
    const extras = mapped.filter((_, idx) => idx !== motorIdx && idx !== mobilIdx);
    return [motor, mobil, ...extras];
  }

  // Fallback dari format parkir tunggal lama
  const legacyTipe = String(
    rawRow.parkir_tipe || rawRow.parkirTipe || rawRow.parkir || ""
  ).trim();
  const legacyTarif = rawRow.parkir_tarif ?? rawRow.parkirTarif ?? rawRow.tarif;
  const legacyStnk = rawRow.parkir_stnk ?? rawRow.parkirStnk ?? rawRow.stnk;

  if (legacyTipe) {
    const pt: TempatParkirItem["pt"] =
      legacyTipe.toLowerCase() === "berbayar" ? "Berbayar" : "Gratis";
    const st: TempatParkirItem["st"] =
      legacyStnk === true ||
      legacyStnk === "ya" ||
      legacyStnk === "Perlu STNK"
        ? "ya"
        : "tidak";
    const tf = pt === "Berbayar" && legacyTarif != null ? String(legacyTarif) : "";
    return [
      { n: "Motor", av: "Tersedia", pt, tf, st },
      { n: "Mobil", av: "Tersedia", pt, tf, st },
    ];
  }

  return createDefaultParkirList();
}

// Menghasilkan jam dan nama hari saat ini di zona waktu Asia/Jakarta (WIB)
export function getCurrentWibContext(now: Date = new Date()): {
  hour: number;
  dayName: string;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    hour: "numeric",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;

  const weekdayMap: Record<string, string> = {
    Mon: "Senin",
    Tue: "Selasa",
    Wed: "Rabu",
    Thu: "Kamis",
    Fri: "Jumat",
    Sat: "Sabtu",
    Sun: "Minggu",
  };

  return {
    hour: Number(map.hour) || 0,
    dayName: weekdayMap[map.weekday] || "Senin",
  };
}

// Menentukan tingkat keramaian pada waktu saat ini (sesuai kNow di Run_Connect.html)
export function getCurrentKeramaian(
  place: {
    keramaian_jadwal?: TempatKeramaianItem[];
    keramaian?: string;
  },
  now: Date = new Date()
): "sepi" | "sedang" | "ramai" | "" {
  const jadwal = place.keramaian_jadwal || [];
  if (jadwal.length > 0) {
    const { hour } = getCurrentWibContext(now);
    const periodPrefix =
      hour >= 4 && hour < 10
        ? "Pagi"
        : hour >= 10 && hour < 15
        ? "Siang"
        : hour >= 15 && hour < 19
        ? "Sore"
        : "Malam";

    const match =
      jadwal.find((item) => item.w.startsWith(periodPrefix) && item.k) ||
      jadwal.find((item) => item.w === "Sepanjang hari" && item.k);

    if (match && match.k) {
      return match.k.toLowerCase() as "sepi" | "sedang" | "ramai";
    }
    return "";
  }

  const fallback = String(place.keramaian || "").trim().toLowerCase();
  if (fallback === "sepi" || fallback === "sedang" || fallback === "ramai") {
    return fallback;
  }
  return "";
}

// Menghasilkan teks jam buka hari ini (WIB) untuk daftar samping & popup peta
export function getTodayOpeningHoursText(
  place: {
    jam_buka_mingguan?: TempatJamMingguan;
    jam_buka?: string;
    jam_tutup?: string;
  },
  now: Date = new Date()
): string {
  const { dayName } = getCurrentWibContext(now);
  const entry: TempatJamHari | undefined = place.jam_buka_mingguan?.[dayName];
  if (entry) {
    if (entry.x) return "Tutup hari ini";
    if (entry.a && entry.z) {
      return `${formatDotsTime(entry.a)}–${formatDotsTime(entry.z)}`;
    }
    if (entry.a) return formatDotsTime(entry.a);
    return "";
  }

  if (place.jam_buka && place.jam_tutup) {
    return `${formatDotsTime(place.jam_buka)}–${formatDotsTime(place.jam_tutup)}`;
  }
  return "";
}

// Format kolom harga & STNK untuk detail parkir
export function formatParkirDetailParts(v: TempatParkirItem): {
  harga: string;
  stnk: string;
} {
  if (v.av === "Tidak tersedia") {
    return { harga: "Tidak tersedia", stnk: "" };
  }
  const harga =
    v.pt === "Gratis"
      ? "Gratis"
      : v.pt === "Berbayar"
      ? `Berbayar Rp${(Number(v.tf) || 0).toLocaleString("id-ID")}`
      : "Tersedia";
  const stnk =
    v.st === "ya" ? "Perlu STNK" : v.st === "tidak" ? "Tanpa STNK" : "";
  return { harga, stnk };
}
