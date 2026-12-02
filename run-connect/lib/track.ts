// lib/track.ts
// Utilitas pelacakan pengunjung anonim (Fase S8).
// Menggunakan ID pengunjung acak di browser (bukan nama/email) yang disimpan di localStorage.
// Kunjungan halaman dide-duplikasi per sesi browser via sessionStorage sehingga
// satu pengunjung yang membuka halaman berkali-kali dalam satu sesi dihitung satu kali.

const VISITOR_KEY = "rc-vid";
const SESSION_PREFIX = "rc-pv:";

// Fallback memori jika localStorage / sessionStorage diblokir browser
let memoryVisitorId: string | null = null;
const memorySeenKeys = new Set<string>();
const lastFilterAt = new Map<string, number>();

function generateRandomVisitorId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    // Abaikan dan lanjut ke fallback acak
  }
  return (
    "v_" +
    Math.random().toString(36).slice(2, 10) +
    Math.random().toString(36).slice(2, 10)
  );
}

// Ambil atau buat ID pengunjung acak di localStorage (dibungkus try/catch sesuai AGENTS.md)
export function getVisitorId(): string {
  try {
    if (typeof window === "undefined") return "server";
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id || !/^[a-zA-Z0-9_-]{6,80}$/.test(id)) {
      id = generateRandomVisitorId();
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    if (!memoryVisitorId) {
      memoryVisitorId = generateRandomVisitorId();
    }
    return memoryVisitorId;
  }
}

function hasSeenInSession(key: string): boolean {
  if (memorySeenKeys.has(key)) return true;
  try {
    return sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function markSeenInSession(key: string): void {
  memorySeenKeys.add(key);
  try {
    sessionStorage.setItem(key, "1");
  } catch {
    // Tetap berjalan normal meski sessionStorage tidak tersedia
  }
}

function sendTrackEvent(
  eventName: "kunjungan" | "filter",
  halaman: string,
  metadata?: Record<string, unknown>
): void {
  if (typeof window === "undefined") return;
  if (!halaman || halaman.startsWith("/admin") || halaman.startsWith("/auth")) {
    return;
  }

  const visitorId = getVisitorId();
  const payload = JSON.stringify({
    event_name: eventName,
    halaman,
    visitor_id: visitorId,
    metadata: metadata || {},
  });

  try {
    // Gunakan fetch keepalive agar tetap terkirim mulus meski pengguna langsung pindah halaman
    void fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {
      // Jangan sampai galat analitik mengganggu pengalaman pengguna
    });
  } catch {
    // Abaikan jika jaringan gagal
  }
}

// Catat kunjungan halaman (hanya 1 kali per halaman dalam satu sesi browser)
export function trackPageView(pathname: string): void {
  if (!pathname || pathname.startsWith("/admin") || pathname.startsWith("/auth")) {
    return;
  }
  const sessionKey = `${SESSION_PREFIX}${pathname}`;
  if (hasSeenInSession(sessionKey)) {
    return;
  }
  markSeenInSession(sessionKey);
  sendTrackEvent("kunjungan", pathname);
}

// Catat pemakaian filter (dibatasi agar klik berulang dalam sekejap tidak membanjiri server)
export function trackFilter(
  pathname: string,
  filterName: string,
  value: string | boolean
): void {
  if (!pathname || pathname.startsWith("/admin")) return;

  const filterKey = `${pathname}:${filterName}:${String(value)}`;
  const now = Date.now();
  const lastTime = lastFilterAt.get(filterKey) || 0;
  // Cegah pengiriman ganda untuk filter yang sama dalam 10 detik terakhir
  if (now - lastTime < 10_000) return;
  lastFilterAt.set(filterKey, now);

  sendTrackEvent("filter", pathname, {
    filter: filterName,
    nilai: String(value),
  });
}

// Kompatibilitas dengan pemanggil lama jika masih ada
export function track(
  eventName: "view_event_page" | "use_filter" | "click_register_link" | "kunjungan" | "filter",
  metadata?: Record<string, unknown>
): void {
  const pathname =
    typeof metadata?.pathname === "string"
      ? metadata.pathname
      : typeof window !== "undefined"
      ? window.location.pathname
      : "/";

  if (eventName === "view_event_page" || eventName === "kunjungan") {
    trackPageView(pathname);
  } else if (eventName === "use_filter" || eventName === "filter") {
    trackFilter(
      pathname,
      typeof metadata?.filter === "string" ? metadata.filter : "umum",
      typeof metadata?.value === "string" || typeof metadata?.value === "boolean"
        ? metadata.value
        : ""
    );
  }
}
