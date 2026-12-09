// lib/event-utils.ts
// Kumpulan helper bersama untuk struktur baru Event Tahap 3 (PRD 3 & Run_Connect.html):
// - Membangun / menormalkan kategori_detail (jarak, jadwal per kategori, tiket per kategori)
// - Menghitung harga termurah, status semua tiket habis, rentang tanggal, tag status otomatis
// - Menyusun opsi filter jarak otomatis dari data (tiket beda nama, jarak sama = satu jarak)

import type { EventKategoriDetail, EventTiket } from "@/data/events";

export const STANDARD_EVENT_JENIS = [
  "Fun Run",
  "Marathon",
  "Half Marathon",
  "Trail Run",
  "Ultra Marathon",
];

export const STANDARD_EVENT_JARAK = ["5K", "10K", "21K", "42K"];

const DAYS_SHORT = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

export function formatTimeDots(timeStr?: string): string {
  return String(timeStr || "").trim().replace(":", ".");
}

export function formatShortIdDate(dateStr?: string | Date | null): string {
  if (!dateStr) return "";
  const d =
    dateStr instanceof Date
      ? dateStr
      : new Date(String(dateStr).includes("T") ? String(dateStr) : `${dateStr}T06:00:00+07:00`);
  if (isNaN(d.getTime())) return "";
  return `${DAYS_SHORT[d.getDay()]}, ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatCategoryStart(cat: EventKategoriDetail): string {
  const parts = [
    cat.ds ? formatShortIdDate(cat.ds) : "",
    cat.js ? `${formatTimeDots(cat.js)} WIB` : "",
  ].filter(Boolean);
  return parts.join(", ") || "Belum diumumkan";
}

export function formatCategoryEnd(cat: EventKategoriDetail): string {
  const waktuSelesai =
    cat.jm === "jam" && cat.je
      ? `${formatTimeDots(cat.je)} WIB`
      : cat.jm === "durasi" && cat.du
      ? `durasi ${cat.du} ${cat.dun || "menit"}`
      : "";
  const parts = [
    cat.de ? formatShortIdDate(cat.de) : "",
    waktuSelesai,
  ].filter(Boolean);
  return parts.join(", ") || "Belum diumumkan";
}

// Konversi tanggal ISO / timestamp ke YYYY-MM-DD zona WIB
export function toWibDateString(val: unknown): string {
  if (!val) return "";
  const s = String(val).trim();
  if (!s) return "";
  if (!s.includes("T")) return s.slice(0, 10);
  const d = new Date(s);
  if (isNaN(d.getTime())) return s.split("T")[0] || "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

// Konversi tanggal ISO / timestamp ke HH:mm zona WIB
export function toWibTimeString(val: unknown, explicitJam?: unknown): string {
  const exp = String(explicitJam || "").trim().replace(".", ":");
  if (/^\d{1,2}:\d{2}/.test(exp)) return exp.slice(0, 5);
  if (!val) return "";
  const s = String(val).trim();
  if (!s.includes("T")) return "";
  const d = new Date(s);
  if (isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
}

// Normalisasi array jenis event dari kolom baru atau lama (mendukung input array maupun objek baris)
export function normalizeJenisList(
  jenisList: unknown,
  fallbackJenis?: unknown
): string[] {
  let rawList = jenisList;
  let rawFallback = fallbackJenis;

  if (
    jenisList &&
    typeof jenisList === "object" &&
    !Array.isArray(jenisList) &&
    !(jenisList instanceof Date)
  ) {
    const obj = jenisList as Record<string, unknown>;
    rawList = obj.jenis_list ?? obj.jenisList;
    rawFallback = obj.jenis_event ?? obj.jenisEvent ?? obj.jenis ?? fallbackJenis;
  }

  const dedupe = (items: string[]) => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of items) {
      const clean = item.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    }
    return out;
  };

  if (Array.isArray(rawList) && rawList.length > 0) {
    const cleaned = dedupe(rawList.map((x) => String(x || "")));
    if (cleaned.length > 0) return cleaned;
  }

  const single = String(rawFallback || "").trim();
  if (!single) return [];
  return dedupe(single.split(/\s*,\s*/));
}

// Bangun kategori_detail dari struktur baru atau fallback kolom lama (kompatibel baris lama)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeKategoriDetail(raw: any): EventKategoriDetail[] {
  const rawDetail = raw?.kategori_detail || raw?.kat;
  if (Array.isArray(rawDetail) && rawDetail.length > 0) {
    return rawDetail.map((c) => {
      const tks: EventTiket[] =
        Array.isArray(c?.tk) && c.tk.length > 0
          ? c.tk.map((t: Record<string, unknown>) => ({
              n: String(t?.n || "Regular"),
              h: t?.h !== undefined && t?.h !== null && t?.h !== "" ? Number(t.h) || 0 : "",
              p: t?.p != null ? String(t.p) : "",
              hb: Boolean(t?.hb),
            }))
          : [{ n: "Regular", h: 0, p: "", hb: false }];

      return {
        j: String(c?.j || "").trim(),
        ds: String(c?.ds || ""),
        js: String(c?.js || "").replace(".", ":"),
        de: String(c?.de || ""),
        jm: c?.jm === "jam" || c?.jm === "durasi" ? c.jm : "",
        je: String(c?.je || "").replace(".", ":"),
        du: c?.du != null ? String(c.du) : "",
        dun: c?.dun === "jam" ? "jam" : "menit",
        tk: tks,
      };
    });
  }

  // Fallback untuk data/submission lama (kategori_jarak + biaya + tgl_mulai/tgl_selesai)
  const ds = toWibDateString(raw?.tgl_mulai || raw?.mulai);
  const js = toWibTimeString(raw?.tgl_mulai || raw?.mulai, raw?.jam_mulai || raw?.jamMulai);
  const de = toWibDateString(raw?.tgl_selesai || raw?.selesai) || ds;
  const je = toWibTimeString(raw?.tgl_selesai || raw?.selesai, raw?.jam_selesai || raw?.jamSelesai);
  const jm: "" | "jam" = je ? "jam" : "";

  const catsRaw = Array.isArray(raw?.kategori_jarak)
    ? raw.kategori_jarak
    : Array.isArray(raw?.kategoriJarak)
    ? raw.kategoriJarak
    : [];

  const priceMap: Record<string, number> = {};
  if (Array.isArray(raw?.biaya)) {
    for (const item of raw.biaya) {
      if (item?.kategori) {
        priceMap[String(item.kategori)] = Number(item.nominal) || 0;
      }
    }
  } else if (raw?.biaya && typeof raw.biaya === "object") {
    for (const [k, v] of Object.entries(raw.biaya)) {
      priceMap[k] = Number(v) || 0;
    }
  }

  const finalCats: string[] =
    catsRaw.length > 0
      ? catsRaw.map((x: unknown) => String(x || "").trim()).filter(Boolean)
      : Object.keys(priceMap);

  if (finalCats.length === 0) {
    if (!ds) return [];
    return [
      {
        j: "Umum",
        ds,
        js,
        de,
        jm,
        je,
        du: "",
        dun: "menit",
        tk: [{ n: "Regular", h: 0, p: "", hb: false }],
      },
    ];
  }

  return finalCats.map((cat) => ({
    j: cat,
    ds,
    js,
    de,
    jm,
    je,
    du: "",
    dun: "menit",
    tk: [{ n: "Regular", h: priceMap[cat] ?? 0, p: "", hb: false }],
  }));
}

export function createEmptyTiket(): EventTiket {
  return { n: "", h: "", p: "", hb: false };
}

export function createEmptyKategori(): EventKategoriDetail {
  return {
    j: "",
    ds: "",
    js: "",
    de: "",
    jm: "",
    je: "",
    du: "",
    dun: "menit",
    tk: [createEmptyTiket()],
  };
}

// Semua jarak unik untuk kartu dan filter (tiket beda nama di jarak sama = 1 jarak)
export function getEventDistances(ev: {
  kategori_detail?: EventKategoriDetail[];
  kategori_jarak?: string[];
}): string[] {
  const fromDetail = (ev.kategori_detail || [])
    .map((c) => String(c.j || "").trim())
    .filter(Boolean);
  const raw = fromDetail.length > 0 ? fromDetail : (ev.kategori_jarak || []);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = String(item || "").trim();
    if (!clean) continue;
    const key = clean.toUpperCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

export function getAvailableEventDistances(
  events: Array<{ kategori_detail?: EventKategoriDetail[]; kategori_jarak?: string[] }>
): string[] {
  const map = new Map<string, string>();
  for (const ev of events) {
    for (const d of getEventDistances(ev)) {
      const key = d.toUpperCase();
      if (!map.has(key)) {
        map.set(key, key.endsWith("K") ? key : d);
      }
    }
  }
  const list = Array.from(map.values()).sort((a, b) => {
    const na = parseFloat(a);
    const nb = parseFloat(b);
    if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
    return a.localeCompare(b, "id");
  });
  return ["Semua jarak", ...list];
}

// Harga tiket termurah (Rp) dari semua kategori
export function getEventMinPrice(ev: {
  kategori_detail?: EventKategoriDetail[];
  biaya?: { kategori: string; nominal: number }[];
}): number {
  const prices: number[] = [];
  for (const cat of ev.kategori_detail || []) {
    for (const tk of cat.tk || []) {
      if (tk.h !== "" && tk.h != null && !isNaN(Number(tk.h))) {
        prices.push(Number(tk.h));
      }
    }
  }
  if (prices.length > 0) return Math.min(...prices);

  if (Array.isArray(ev.biaya) && ev.biaya.length > 0) {
    const legacy = ev.biaya.map((b) => Number(b.nominal)).filter((n) => !isNaN(n));
    if (legacy.length > 0) return Math.min(...legacy);
  }
  return 0;
}

// Apakah seluruh tiket pada semua kategori ditandai habis
export function areAllTicketsSoldOut(ev: {
  kategori_detail?: EventKategoriDetail[];
}): boolean {
  const tickets = (ev.kategori_detail || []).flatMap((c) => c.tk || []);
  return tickets.length > 0 && tickets.every((t) => Boolean(t.hb));
}

// Ambil tanggal mulai paling awal & tanggal selesai paling akhir event
export function getEventDateBounds(ev: {
  kategori_detail?: EventKategoriDetail[];
  tgl_mulai?: Date | string | null;
  tgl_selesai?: Date | string | null;
}): { startDateStr: string; endDateStr: string; startDate: Date | null; endDate: Date | null } {
  const starts = (ev.kategori_detail || [])
    .map((c) => String(c.ds || "").trim())
    .filter(Boolean)
    .sort();
  const ends = (ev.kategori_detail || [])
    .map((c) => String(c.de || c.ds || "").trim())
    .filter(Boolean)
    .sort();

  const fallbackStart = ev.tgl_mulai ? toWibDateString(ev.tgl_mulai) : "";
  const fallbackEnd = ev.tgl_selesai ? toWibDateString(ev.tgl_selesai) : "";

  const startDateStr = starts[0] || fallbackStart;
  const endDateStr = ends[ends.length - 1] || fallbackEnd || startDateStr;

  const startDate = startDateStr ? new Date(`${startDateStr}T00:00:00+07:00`) : null;
  const endDate = endDateStr ? new Date(`${endDateStr}T23:59:59+07:00`) : null;

  return {
    startDateStr,
    endDateStr,
    startDate: startDate && !isNaN(startDate.getTime()) ? startDate : null,
    endDate: endDate && !isNaN(endDate.getTime()) ? endDate : null,
  };
}

function getTodayWibString(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

// Apakah pendaftaran event saat ini buka
export function isEventRegistrationOpen(
  ev: {
    kategori_detail?: EventKategoriDetail[];
    pendaftaran_mode?: "tanggal" | "kuota";
    tgl_buka_daftar?: string;
    tgl_tutup_daftar?: string;
    tgl_mulai?: Date | string | null;
    tgl_selesai?: Date | string | null;
  },
  now = new Date()
): boolean {
  if (areAllTicketsSoldOut(ev)) return false;

  const todayStr = getTodayWibString(now);
  const { endDateStr } = getEventDateBounds(ev);
  if (endDateStr && endDateStr < todayStr) return false;

  const mode = ev.pendaftaran_mode || "tanggal";
  const bukaStr = toWibDateString(ev.tgl_buka_daftar);
  const tutupStr = toWibDateString(ev.tgl_tutup_daftar);

  if (bukaStr && bukaStr > todayStr) return false;
  if (mode === "tanggal" && tutupStr && tutupStr < todayStr) return false;

  return true;
}

export interface EventStatusTag {
  label:
    | "Selesai"
    | "Sedang Berlangsung"
    | "Akan Berlangsung"
    | "Pendaftaran Tutup"
    | "Pendaftaran Buka";
  tone: "g" | "o" | "x" | "";
}

// Prioritas tag otomatis sesuai PRD 3 & Run_Connect.html baris 286:
// Selesai > Sedang Berlangsung > Akan Berlangsung (<=7 hari) > Pendaftaran Tutup > Pendaftaran Buka
export function getEventStatusTag(
  ev: Parameters<typeof isEventRegistrationOpen>[0],
  now = new Date()
): EventStatusTag {
  const todayStr = getTodayWibString(now);
  const todayMidnight = new Date(`${todayStr}T00:00:00+07:00`);
  const { startDateStr, endDateStr } = getEventDateBounds(ev);

  if (endDateStr && endDateStr < todayStr) {
    return { label: "Selesai", tone: "x" };
  }

  if (startDateStr && startDateStr <= todayStr && (!endDateStr || todayStr <= endDateStr)) {
    return { label: "Sedang Berlangsung", tone: "o" };
  }

  if (startDateStr) {
    const startMidnight = new Date(`${startDateStr}T00:00:00+07:00`);
    const diffDays = Math.round((startMidnight.getTime() - todayMidnight.getTime()) / 86400000);
    if (diffDays > 0 && diffDays <= 7) {
      return { label: "Akan Berlangsung", tone: "" };
    }
  }

  if (!isEventRegistrationOpen(ev, now)) {
    return { label: "Pendaftaran Tutup", tone: "x" };
  }

  return { label: "Pendaftaran Buka", tone: "g" };
}
