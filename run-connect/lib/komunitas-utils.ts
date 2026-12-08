// lib/komunitas-utils.ts
// Kumpulan fungsi pembantu bersama untuk struktur baru Komunitas Tahap 3 (PRD 3 & Run_Connect.html):
// - Menormalkan jadwal_list per hari/sesi dari database lama maupun baru
// - Menyusun ringkasan jadwal untuk kartu (jsum) dan filter hari, jarak, pace
// - Memvalidasi jumlah anggota (angka atau 1000+)

import type { KomunitasJadwalSession } from "@/data/komunitas";

export const HARI_7 = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
  "Minggu",
];

const HARI_SINGKAT: Record<string, string> = {
  Senin: "Sen",
  Selasa: "Sel",
  Rabu: "Rab",
  Kamis: "Kam",
  Jumat: "Jum",
  Sabtu: "Sab",
  Minggu: "Min",
};

export function createEmptyKomunitasSession(): KomunitasJadwalSession {
  return {
    h: "",
    m: "",
    s: "",
    sf: false,
    jr: "",
    jf: false,
    pc: "",
    pf: false,
    k: "",
    km: "",
  };
}

function normalizeTimeColon(val: unknown): string {
  const s = String(val || "").trim().replace(/\./g, ":");
  const m = s.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return "";
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

export function formatDotsTime(val: string): string {
  return val ? val.replace(/:/g, ".") : "";
}

// Menormalkan jumlah anggota agar menerima angka atau "1000+"
export function normalizeJumlahAnggota(val: unknown): string {
  const raw = String(val ?? "").trim();
  if (!raw) return "";
  return raw;
}

export function isValidJumlahAnggota(val: string): boolean {
  return /^\d+\+?$/.test(val.trim());
}

// Menguraikan array atau object jadwal lama menjadi KomunitasJadwalSession[]
export function normalizeJadwalList(
  rawRow: Record<string, unknown>
): KomunitasJadwalSession[] {
  const rawList = Array.isArray(rawRow.jadwal_list)
    ? rawRow.jadwal_list
    : Array.isArray(rawRow.jd)
    ? rawRow.jd
    : null;

  if (rawList && rawList.length > 0) {
    return rawList
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const o = item as Record<string, unknown>;
        const sf = Boolean(o.sf);
        const jf = Boolean(o.jf);
        const pf = Boolean(o.pf);
        const m = normalizeTimeColon(o.m);
        const s = sf ? "" : normalizeTimeColon(o.s);
        const jr = jf ? "" : String(o.jr ?? "").replace(/\s*km$/i, "").trim();
        const pc = pf ? "" : String(o.pc ?? "").replace(/\/km$/i, "").trim();
        return {
          h: String(o.h || "").trim(),
          m,
          s,
          sf,
          jr,
          jf,
          pc,
          pf,
          k: String(o.k || "").trim(),
          km: String(o.km || "").trim(),
        } satisfies KomunitasJadwalSession;
      })
      .filter((x): x is KomunitasJadwalSession => Boolean(x));
  }

  // Fallback dari format jadwal tunggal lama (PRD 1/2)
  const jObj =
    rawRow.jadwal && typeof rawRow.jadwal === "object"
      ? (rawRow.jadwal as Record<string, unknown>)
      : null;

  const hariDari = String(
    rawRow.hari1 || jObj?.hari_dari || rawRow.jadwal_hari || ""
  ).trim();
  const hariSampai = String(rawRow.hari2 || jObj?.hari_sampai || "").trim();

  let days: string[] = [];
  if (!hariDari && !jObj?.hari_fleksibel) {
    days = [];
  } else if (/fleksibel/i.test(hariDari) || jObj?.hari_fleksibel) {
    days = ["Sabtu"];
  } else if (hariDari.includes("–") || hariDari.includes("-")) {
    const parts = hariDari.split(/\s*[–—-]\s*/);
    const i1 = HARI_7.findIndex((d) => d.toLowerCase() === parts[0].toLowerCase());
    const i2 = parts[1]
      ? HARI_7.findIndex((d) => d.toLowerCase() === parts[1].toLowerCase())
      : i1;
    if (i1 >= 0 && i2 >= i1) {
      days = HARI_7.slice(i1, i2 + 1);
    } else if (i1 >= 0) {
      days = [HARI_7[i1]];
    }
  } else {
    const i1 = HARI_7.findIndex((d) => d.toLowerCase() === hariDari.toLowerCase());
    const i2 = hariSampai
      ? HARI_7.findIndex((d) => d.toLowerCase() === hariSampai.toLowerCase())
      : i1;
    if (i1 >= 0 && i2 >= i1) {
      days = HARI_7.slice(i1, i2 + 1);
    } else if (i1 >= 0) {
      days = [HARI_7[i1]];
    } else if (hariDari) {
      days = [hariDari];
    }
  }

  const rawJam = String(rawRow.jadwal_jam || "").trim();
  const jamParts = rawJam.split(/\s*[–—-]\s*/);
  const jamMulai =
    normalizeTimeColon(rawRow.jam1 || jObj?.jam_mulai || jamParts[0]) || "";
  const jamSelesai =
    normalizeTimeColon(rawRow.jam2 || jObj?.jam_selesai || jamParts[1]) || "";
  const jamFleks =
    Boolean(jObj?.jam_fleksibel) ||
    /fleksibel/i.test(rawJam) ||
    (jamMulai !== "" && !jamSelesai);

  const rawJarak = String(
    rawRow.jarak ?? jObj?.jarak ?? jObj?.jarak_km ?? rawRow.jadwal_jarak ?? ""
  ).trim();
  const jarakFleks =
    Boolean(jObj?.jarak_fleksibel) || /fleksibel/i.test(rawJarak);
  const cleanJarak = jarakFleks
    ? ""
    : rawJarak.replace(/\s*km$/i, "").trim();

  const rawPace = String(
    rawRow.pace ?? jObj?.pace ?? rawRow.jadwal_pace ?? ""
  ).trim();
  const paceFleks =
    Boolean(jObj?.pace_fleksibel) || /fleksibel/i.test(rawPace);
  const cleanPace = paceFleks
    ? ""
    : rawPace.replace(/\/km$/i, "").trim();

  const kumpul = String(
    rawRow.lokasi_kumpul || rawRow.lokasi_kumpul_alamat || rawRow.kumpul || ""
  ).trim();
  const kumpulMaps = String(
    rawRow.lokasi_kumpul_maps || rawRow.kmaps || ""
  ).trim();

  if (days.length === 0 && !jamMulai && !kumpul && !cleanJarak && !cleanPace) {
    return [];
  }

  const targetDays = days.length > 0 ? days : ["Sabtu"];
  return targetDays.map((h) => ({
    h,
    m: jamMulai || "05:30",
    s: jamFleks ? "" : jamSelesai,
    sf: jamFleks,
    jr: cleanJarak,
    jf: jarakFleks,
    pc: cleanPace,
    pf: paceFleks,
    k: kumpul,
    km: kumpulMaps,
  }));
}

// Format waktu satu sesi latihan: 05.30–07.00 atau 05.30 (selesai fleksibel)
export function formatSessionTime(j: KomunitasJadwalSession): string {
  const m = formatDotsTime(j.m);
  if (!m) return j.sf ? "Fleksibel" : "";
  if (j.sf) return `${m} (selesai fleksibel)`;
  if (j.s) return `${m}–${formatDotsTime(j.s)}`;
  return m;
}

// Ringkasan jadwal latihan untuk kartu komunitas (persis jsum di Run_Connect.html)
export function formatKomunitasScheduleSummary(
  sessions: KomunitasJadwalSession[]
): string {
  if (!sessions || sessions.length === 0) return "";
  const groups: Array<{ t: string; h: string[] }> = [];
  for (const s of sessions) {
    if (!s.h && !s.m) continue;
    const t = formatSessionTime(s);
    const dayLabel = HARI_SINGKAT[s.h] || s.h;
    const found = groups.find((g) => g.t === t);
    if (found) {
      if (dayLabel && !found.h.includes(dayLabel)) found.h.push(dayLabel);
    } else {
      groups.push({ t, h: dayLabel ? [dayLabel] : [] });
    }
  }
  return groups
    .map((g) => [g.h.join(", "), g.t].filter(Boolean).join(" "))
    .filter(Boolean)
    .join(" · ");
}

// Label jarak satu sesi untuk tampilan & filter ("5 km" atau "Fleksibel")
export function getSessionDistanceLabel(j: KomunitasJadwalSession): string {
  if (j.jf) return "Fleksibel";
  if (!j.jr.trim()) return "";
  return `${j.jr.trim()} km`;
}

// Label pace satu sesi untuk tampilan & filter ("6:30/km" atau "Fleksibel")
export function getSessionPaceLabel(j: KomunitasJadwalSession): string {
  if (j.pf) return "Fleksibel";
  if (!j.pc.trim()) return "";
  return j.pc.trim().includes("/km") ? j.pc.trim() : `${j.pc.trim()}/km`;
}

// Daftar opsi filter Hari dari semua jadwal komunitas
export function getAvailableKomunitasDays(
  list: Array<{ jadwal_list?: KomunitasJadwalSession[] }>
): string[] {
  const found = new Set<string>();
  for (const k of list) {
    for (const s of k.jadwal_list || []) {
      if (s.h) found.add(s.h);
    }
  }
  return HARI_7.filter((d) => found.has(d));
}

// Daftar opsi filter Jarak dari semua jadwal komunitas
export function getAvailableKomunitasDistances(
  list: Array<{ jadwal_list?: KomunitasJadwalSession[] }>
): string[] {
  const map = new Map<string, string>();
  for (const k of list) {
    for (const s of k.jadwal_list || []) {
      const label = getSessionDistanceLabel(s);
      if (label && !map.has(label.toLowerCase())) {
        map.set(label.toLowerCase(), label);
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a === "Fleksibel") return 1;
    if (b === "Fleksibel") return -1;
    return parseFloat(a) - parseFloat(b);
  });
}

// Daftar opsi filter Pace dari semua jadwal komunitas
export function getAvailableKomunitasPaces(
  list: Array<{ jadwal_list?: KomunitasJadwalSession[] }>
): string[] {
  const map = new Map<string, string>();
  for (const k of list) {
    for (const s of k.jadwal_list || []) {
      const label = getSessionPaceLabel(s);
      if (label && !map.has(label.toLowerCase())) {
        map.set(label.toLowerCase(), label);
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a === "Fleksibel") return 1;
    if (b === "Fleksibel") return -1;
    return a.localeCompare(b, "id");
  });
}

// Cek apakah suatu komunitas cocok dengan filter hari, jarak, dan pace di semua sesi jadwalnya
export function matchesKomunitasScheduleFilters(
  sessions: KomunitasJadwalSession[],
  filters: { day: string; distance: string; pace: string }
): boolean {
  const { day, distance, pace } = filters;
  const checkDay = day && day !== "Semua hari";
  const checkDist = distance && distance !== "Semua jarak";
  const checkPace = pace && pace !== "Semua pace";

  if (!checkDay && !checkDist && !checkPace) return true;

  if (checkDay && !sessions.some((s) => s.h.toLowerCase() === day.toLowerCase())) {
    return false;
  }
  if (
    checkDist &&
    !sessions.some(
      (s) => getSessionDistanceLabel(s).toLowerCase() === distance.toLowerCase()
    )
  ) {
    return false;
  }
  if (
    checkPace &&
    !sessions.some(
      (s) => getSessionPaceLabel(s).toLowerCase() === pace.toLowerCase()
    )
  ) {
    return false;
  }
  return true;
}
