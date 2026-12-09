"use client";

// components/admin/AdminDashboardClient.tsx
// Kerangka Dashboard Admin Interaktif Run Connect (Fase S5 & S6)
// Mengikuti prototype/Run_Connect_Admin.html secara PERSIS

import React, { useState, useEffect, useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { createClient } from "@/lib/supabase/client";
import {
  AdminDashboardData,
  AdminSubmissionItem,
  AdminUsulanItem,
  BlockedUserItem,
  AdminEventItem,
  AdminKomunitasItem,
  AdminTempatLariItem,
  AdminBlogPostItem,
  AdminHeaderSlideItem,
  AnalyticsMetricBucket,
} from "@/lib/supabase/admin-queries";
import type { HeaderPageKey } from "@/data/banners";
import RingkasanChart from "@/components/admin/RingkasanChart";
import AdminTableActions from "@/components/admin/AdminTableActions";
import {
  approveSubmission,
  rejectSubmission,
  updateSubmissionAdmin,
  blockUserAction,
  unblockUserAction,
  saveAdminEvent,
  saveAdminKomunitas,
  saveAdminTempatLari,
  saveAdminBlogPost,
  saveAdminHeaderSlides,
  changeContentStatus,
  deleteAdminContent,
  markUsulanSelesai,
  deleteRejectedSubmission,
} from "@/lib/actions/admin";
import { uploadMedia } from "@/lib/supabase/storage";
import EventFormFields, {
  EventFormValue,
  createEmptyEventForm,
  normalizeEventFormFromRecord,
  validateEventForm,
} from "@/components/EventFormFields";
import KomunitasFormFields, {
  KomunitasFormValue,
  createEmptyKomunitasForm,
  normalizeKomunitasFormFromRecord,
  validateKomunitasForm,
} from "@/components/KomunitasFormFields";
import LokasiFormFields, {
  LokasiFormValue,
  createEmptyLokasiForm,
  normalizeLokasiFormFromRecord,
  validateLokasiForm,
} from "@/components/LokasiFormFields";
import { STANDARD_EVENT_JENIS } from "@/lib/event-utils";

// Import Peta Leaflet Admin secara dinamis (hanya di sisi client)
const AdminLocationPickerMap = dynamic(
  () => import("@/components/admin/AdminLocationPickerMap"),
  {
    ssr: false,
    loading: () => (
      <div
        style={{
          height: "320px",
          display: "grid",
          placeItems: "center",
          background: "#DCEBFA",
          borderRadius: "12px",
          color: "var(--b1)",
          fontWeight: 600,
        }}
      >
        Memuat peta Surabaya...
      </div>
    ),
  }
);

const BLN = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

const BNF = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const PER = ["7 Hari", "30 Hari", "1 Tahun", "Semua Waktu"];

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr.includes("T") ? dateStr : dateStr + "T06:00:00");
    if (isNaN(d.getTime())) return dateStr;
    return `${d.getDate()} ${BLN[d.getMonth()]} ${d.getFullYear()}`;
  } catch {
    return dateStr;
  }
}

function isRealImageUrl(val: unknown): boolean {
  if (!val) return false;
  const s = String(val).trim();
  return s.startsWith("http") || s.startsWith("/") || s.startsWith("data:");
}

// Helper ekstraksi tanggal (YYYY-MM-DD) zona Asia/Jakarta (WIB) untuk input form
function getWibDateVal(val: unknown): string {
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

// Parser Markdown Sederhana & Aman (tanpa render raw HTML mentah) persis prototipe
function renderSafeMarkdown(content: string): string {
  if (!content) return "";
  const esc = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const inl = (s: string) =>
    s
      .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
      .replace(/\*(.+?)\*/g, "<i>$1</i>")
      .replace(
        /\[(.+?)\]\((https?:[^)\s]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener">$1</a>'
      );

  return content
    .split(/\n{2,}/)
    .filter((x) => x.trim())
    .map((block) => {
      const b = esc(block);
      if (/^#{1,3} /.test(b)) {
        const match = b.match(/^#+/);
        const level = match ? match[0].length : 1;
        return `<h${level + 1}>${inl(b.replace(/^#+ /, ""))}</h${level + 1}>`;
      }
      if (/^- /.test(b)) {
        return (
          "<ul>" +
          b
            .split("\n")
            .map((l) => `<li>${inl(l.replace(/^- /, ""))}</li>`)
            .join("") +
          "</ul>"
        );
      }
      return `<p>${inl(b)}</p>`;
    })
    .join("");
}

const STS = ["Semua", "Dipublikasikan", "Menunggu review", "Diarsipkan"];

function SvgIcon({ name }: { name: string }) {
  const p = (() => {
    switch (name) {
      case "dash":
        return (
          <>
            <rect x="3" y="3" width="7" height="9" />
            <rect x="14" y="3" width="7" height="5" />
            <rect x="14" y="12" width="7" height="9" />
            <rect x="3" y="16" width="7" height="5" />
          </>
        );
      case "inbox":
        return (
          <>
            <path d="M22 12h-6l-2 3h-4l-2-3H2" />
            <path d="M5.5 5.1L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z" />
          </>
        );
      case "cal":
        return (
          <>
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M3 10h18M8 3v4M16 3v4" />
          </>
        );
      case "users":
        return (
          <>
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />
          </>
        );
      case "pin":
        return (
          <>
            <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z" />
            <circle cx="12" cy="10" r="3" />
          </>
        );
      case "file":
        return (
          <>
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <path d="M14 2v6h6M8 13h8M8 17h8" />
          </>
        );
      case "msg":
        return (
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        );
      case "user":
        return (
          <>
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </>
        );
      case "ext":
        return (
          <>
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3" />
          </>
        );
      case "out":
        return <path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9" />;
      case "img":
        return (
          <>
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="M21 15l-5-5L5 21" />
          </>
        );
      default:
        return null;
    }
  })();

  return (
    <svg
      className="i"
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{
        width: "20px",
        height: "20px",
        flex: "none",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      }}
    >
      {p}
    </svg>
  );
}

const MENU_ITEMS = [
  { id: "ringkasan", label: "Ringkasan", icon: "dash" },
  { id: "pengajuan", label: "Pengajuan", icon: "inbox" },
  { id: "usulan", label: "Usulan", icon: "msg" },
  { id: "event", label: "Event", icon: "cal" },
  { id: "komunitas", label: "Komunitas", icon: "users" },
  { id: "lokasi", label: "Lokasi Lari", icon: "pin" },
  { id: "blog", label: "Blog", icon: "file" },
  { id: "header", label: "Header", icon: "img" },
  { id: "profil", label: "Profil", icon: "user" },
];

const HEADER_PAGES: Array<{ key: HeaderPageKey; label: string }> = [
  { key: "beranda", label: "Beranda" },
  { key: "event", label: "Event" },
  { key: "komunitas", label: "Komunitas" },
  { key: "tempat-lari", label: "Tempat Lari" },
  { key: "blog", label: "Blog" },
];

const TITLES: Record<string, string> = {
  ringkasan: "Ringkasan",
  pengajuan: "Pengajuan",
  "pengajuan-buka": "Buka Pengajuan",
  event: "Event",
  "event-form": "Form Event",
  komunitas: "Komunitas",
  "komunitas-form": "Form Komunitas",
  lokasi: "Lokasi Lari",
  "lokasi-form": "Form Lokasi Lari",
  blog: "Blog",
  "blog-form": "Form Artikel",
  header: "Header",
  usulan: "Usulan",
  "usulan-buka": "Buka Usulan",
  profil: "Profil",
};

interface Props {
  initialData: AdminDashboardData;
}

export default function AdminDashboardClient({ initialData }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // State navigasi & sidebar
  const [activeTab, setActiveTab] = useState<string>("ringkasan");
  const [selectedSubId, setSelectedSubId] = useState<number | null>(null);
  const [selectedUsulanId, setSelectedUsulanId] = useState<number | null>(null);
  const [sideOpen, setSideOpen] = useState<boolean>(false);

  // State periode Ringkasan (0: 7 Hari, 1: 30 Hari, 2: 1 Tahun, 3: Semua Waktu)
  const todayWibYear = Number((initialData.analytics?.todayWib || "2026-01-01").slice(0, 4)) || 2026;
  const [per, setPer] = useState<number>(0);
  const [yr, setYr] = useState<number>(todayWibYear);
  const [mo, setMo] = useState<number>(-1);

  // State data katalog & moderasi
  const [submissions, setSubmissions] = useState<AdminSubmissionItem[]>(
    initialData.submissions
  );
  const [usulanList, setUsulanList] = useState<AdminUsulanItem[]>(
    initialData.usulan || []
  );
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserItem[]>(
    initialData.blockedUsers
  );
  const [events, setEvents] = useState<AdminEventItem[]>(initialData.events || []);
  const [availableEventJenis, setAvailableEventJenis] = useState<string[]>(
    initialData.eventJenisList && initialData.eventJenisList.length > 0
      ? initialData.eventJenisList
      : [...STANDARD_EVENT_JENIS]
  );
  const [eventShowErrors, setEventShowErrors] = useState<boolean>(false);
  const [eventErrors, setEventErrors] = useState<Record<string, string>>({});
  const [komunitasShowErrors, setKomunitasShowErrors] = useState<boolean>(false);
  const [komunitasErrors, setKomunitasErrors] = useState<Record<string, string>>({});
  const [lokasiShowErrors, setLokasiShowErrors] = useState<boolean>(false);
  const [lokasiErrors, setLokasiErrors] = useState<Record<string, string>>({});
  const [komunitas, setKomunitas] = useState<AdminKomunitasItem[]>(
    initialData.komunitas || []
  );
  const [tempatLari, setTempatLari] = useState<AdminTempatLariItem[]>(
    initialData.tempatLari || []
  );
  const [blogPosts, setBlogPosts] = useState<AdminBlogPostItem[]>(
    initialData.blogPosts || []
  );
  const [headerSlidesMap, setHeaderSlidesMap] = useState<
    Record<HeaderPageKey, AdminHeaderSlideItem[]>
  >(
    initialData.headerSlides || {
      beranda: [],
      event: [],
      komunitas: [],
      "tempat-lari": [],
      blog: [],
    }
  );
  const [headerTab, setHeaderTab] = useState<HeaderPageKey>("beranda");

  const [adminList] = useState<string[]>(initialData.adminList);
  const currentUser = initialData.currentUser;

  // Filter & Pencarian Pengajuan & Usulan
  const [ptab, setPtab] = useState<string>("Semua");
  const [utab, setUtab] = useState<string>("Semua");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Filter Katalog Event, Komunitas, Lokasi, Blog
  const [eq, setEq] = useState<string>("");
  const [es, setEs] = useState<string>("Semua");
  const [kq, setKq] = useState<string>("");
  const [ks, setKs] = useState<string>("Semua");
  const [lq, setLq] = useState<string>("");
  const [ls, setLs] = useState<string>("Semua");
  const [bq, setBq] = useState<string>("");
  const [bk, setBk] = useState<string>("Semua");
  const [bs, setBs] = useState<string>("Semua");

  // State Formulir Tambah/Edit (Event, Komunitas, Lokasi, Blog)
  const [editingId, setEditingId] = useState<number | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [editFormData, setEditFormData] = useState<Record<string, any>>({});

  // Modals & Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [modalType, setModalType] = useState<
    "none" | "tolak" | "blokir" | "hapus"
  >("none");
  const [modalData, setModalData] = useState<{
    targetTable?: "events" | "komunitas" | "tempat_lari" | "blog_posts" | "usulan" | "submissions";
    targetId?: number | string;
    targetTitle?: string;
    targetName?: string;
    targetEmail?: string;
  }>({});
  const [alasanPenolakan, setAlasanPenolakan] = useState<string>("");
  const [alasanError, setAlasanError] = useState<boolean>(false);

  // Sinkronisasi Hash URL (#ringkasan, #pengajuan, #usulan, #event, dll.)
  useEffect(() => {
    const handleHash = () => {
      const hash = window.location.hash.slice(1);
      if (!hash) {
        setActiveTab("ringkasan");
        return;
      }
      if (hash.startsWith("pengajuan-buka")) {
        setActiveTab("pengajuan-buka");
      } else if (hash.startsWith("usulan-buka")) {
        setActiveTab("usulan-buka");
      } else if (TITLES[hash]) {
        setActiveTab(hash);
      }
    };

    handleHash();
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, []);

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2500);
  }

  function navigateTo(tab: string, targetId?: number | null) {
    if (tab === "pengajuan-buka" && targetId != null) {
      setSelectedSubId(targetId);
      const sub = submissions.find((s) => s.id === targetId);
      if (sub) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let raw: Record<string, any> = { ...(sub.data || {}) };
        if (sub.jenis === "event") {
          setEventShowErrors(false);
          setEventErrors({});
          const normalized = normalizeEventFormFromRecord(raw);
          raw = {
            ...raw,
            ...normalized,
            kontak_whatsapp: normalized.whatsapp,
            kontak_instagram: normalized.instagram,
            kontak_sosmed_lain: normalized.extra_sosmed,
            tgl_buka_daftar: normalized.tgl_buka || null,
            tgl_tutup_daftar: normalized.tgl_tutup || null,
            link_maps: normalized.link_maps,
            link_daftar: normalized.link_daftar,
            link_guidebook: normalized.link_guidebook,
          };
        } else if (sub.jenis === "komunitas") {
          setKomunitasShowErrors(false);
          setKomunitasErrors({});
          const normalized = normalizeKomunitasFormFromRecord(raw);
          raw = {
            ...raw,
            ...normalized,
            keanggotaan: normalized.keanggotaan === "Khusus" ? "khusus" : "umum",
            kontak_whatsapp: normalized.whatsapp,
            kontak_instagram: normalized.instagram,
            kontak_email: normalized.email,
            kontak_website: normalized.website,
            kontak_sosmed_lain: normalized.extra_sosmed,
          };
        } else if (sub.jenis === "lokasi") {
          setLokasiShowErrors(false);
          setLokasiErrors({});
          const normalized = normalizeLokasiFormFromRecord(raw);
          raw = {
            ...raw,
            ...normalized,
            mapsUrl: normalized.link_maps,
          };
        }
        setEditFormData(raw);
      }
      window.location.hash = "pengajuan-buka";
      setActiveTab("pengajuan-buka");
    } else if (tab === "usulan-buka" && targetId != null) {
      setSelectedUsulanId(targetId);
      window.location.hash = "usulan-buka";
      setActiveTab("usulan-buka");
    } else if (tab === "event-form") {
      setEditingId(targetId ?? null);
      setEventShowErrors(false);
      setEventErrors({});
      if (targetId) {
        const item = events.find((e) => e.id === targetId);
        if (item) {
          const normalized = normalizeEventFormFromRecord(
            item as unknown as Record<string, unknown>,
            item.status
          );
          setEditFormData({
            ...item,
            ...normalized,
            kontak_whatsapp: normalized.whatsapp,
            kontak_instagram: normalized.instagram,
            kontak_sosmed_lain: normalized.extra_sosmed,
            tgl_buka_daftar: normalized.tgl_buka || null,
            tgl_tutup_daftar: normalized.tgl_tutup || null,
          });
        } else {
          setEditFormData(createEmptyEventForm());
        }
      } else {
        setEditFormData(createEmptyEventForm());
      }
      window.location.hash = "event-form";
      setActiveTab("event-form");
    } else if (tab === "komunitas-form") {
      setEditingId(targetId ?? null);
      setKomunitasShowErrors(false);
      setKomunitasErrors({});
      if (targetId) {
        const item = komunitas.find((k) => k.id === targetId);
        if (item) {
          const normalized = normalizeKomunitasFormFromRecord(
            item as unknown as Record<string, unknown>,
            item.status
          );
          setEditFormData({
            ...item,
            ...normalized,
            keanggotaan: normalized.keanggotaan === "Khusus" ? "khusus" : "umum",
            kontak_whatsapp: normalized.whatsapp,
            kontak_instagram: normalized.instagram,
            kontak_email: normalized.email,
            kontak_website: normalized.website,
            kontak_sosmed_lain: normalized.extra_sosmed,
          });
        } else {
          setEditFormData(createEmptyKomunitasForm());
        }
      } else {
        setEditFormData(createEmptyKomunitasForm());
      }
      window.location.hash = "komunitas-form";
      setActiveTab("komunitas-form");
    } else if (tab === "lokasi-form") {
      setEditingId(targetId ?? null);
      setLokasiShowErrors(false);
      setLokasiErrors({});
      if (targetId) {
        const item = tempatLari.find((l) => l.id === targetId);
        if (item) {
          const normalized = normalizeLokasiFormFromRecord(
            item as unknown as Record<string, unknown>,
            item.status
          );
          setEditFormData({
            ...item,
            ...normalized,
            mapsUrl: normalized.link_maps,
          });
        } else {
          setEditFormData(createEmptyLokasiForm());
        }
      } else {
        setEditFormData(
          createEmptyLokasiForm({
            lat: "-7.2756",
            lng: "112.7378",
          })
        );
      }
      window.location.hash = "lokasi-form";
      setActiveTab("lokasi-form");
    } else if (tab === "blog-form") {
      setEditingId(targetId ?? null);
      if (targetId) {
        const item = blogPosts.find((b) => b.id === targetId);
        setEditFormData(
          item
            ? {
                ...item,
                gambar_sampul: isRealImageUrl(item.gambar_sampul) ? item.gambar_sampul : "",
                tanggal_terbit: getWibDateVal(item.tanggal_terbit),
              }
            : { status: "dipublikasikan" }
        );
      } else {
        setEditFormData({
          status: "dipublikasikan",
          kategori: "Panduan",
          tanggal_terbit: new Date().toISOString().split("T")[0],
          isi: "",
        });
      }
      window.location.hash = "blog-form";
      setActiveTab("blog-form");
    } else {
      setSelectedSubId(null);
      setSelectedUsulanId(null);
      setEditingId(null);
      window.location.hash = tab;
      setActiveTab(tab);
    }
    setSideOpen(false);
    window.scrollTo(0, 0);
  }

  // Handle Logout
  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  // Handle Upload Berkas Media ke Storage
  async function handleImageUpload(fieldKey: string, file: File) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      showToast("Gambar harus PNG, JPG, atau WEBP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast("Ukuran gambar maksimal 5 MB.");
      return;
    }
    const folder =
      fieldKey === "foto" || fieldKey === "logo"
        ? "community-photos"
        : fieldKey === "poster" || fieldKey === "sampul" || fieldKey === "gambar_sampul"
        ? "posters"
        : "venue-photos";

    const res = await uploadMedia(file, folder, currentUser.id);
    if (res.success && res.url) {
      setEditFormData((prev) => ({ ...prev, [fieldKey]: res.url }));
      showToast("Gambar berhasil diunggah.");
    } else {
      showToast(res.error || "Gagal mengunggah gambar ke storage.");
    }
  }

  // ---------------------------------------------------------------------------
  // Action Handlers (Arsip, Pulihkan, Hapus Modal)
  // ---------------------------------------------------------------------------

  function handleArsip(table: "events" | "komunitas" | "tempat_lari" | "blog_posts", id: number) {
    startTransition(async () => {
      const res = await changeContentStatus(table, id, "diarsipkan");
      if (res.success) {
        showToast("Diarsipkan: tidak lagi tampil di website");
        if (table === "events") {
          setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, status: "diarsipkan" } : e)));
        } else if (table === "komunitas") {
          setKomunitas((prev) => prev.map((k) => (k.id === id ? { ...k, status: "diarsipkan" } : k)));
        } else if (table === "tempat_lari") {
          setTempatLari((prev) => prev.map((l) => (l.id === id ? { ...l, status: "diarsipkan" } : l)));
        } else if (table === "blog_posts") {
          setBlogPosts((prev) => prev.map((b) => (b.id === id ? { ...b, status: "diarsipkan" } : b)));
        }
      } else {
        showToast(res.error || "Gagal mengarsipkan.");
      }
    });
  }

  function handlePulih(table: "events" | "komunitas" | "tempat_lari" | "blog_posts", id: number) {
    startTransition(async () => {
      const res = await changeContentStatus(table, id, "dipublikasikan");
      if (res.success) {
        showToast("Dipulihkan dan tampil di website");
        if (table === "events") {
          setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, status: "dipublikasikan" } : e)));
        } else if (table === "komunitas") {
          setKomunitas((prev) => prev.map((k) => (k.id === id ? { ...k, status: "dipublikasikan" } : k)));
        } else if (table === "tempat_lari") {
          setTempatLari((prev) => prev.map((l) => (l.id === id ? { ...l, status: "dipublikasikan" } : l)));
        } else if (table === "blog_posts") {
          setBlogPosts((prev) => prev.map((b) => (b.id === id ? { ...b, status: "dipublikasikan" } : b)));
        }
      } else {
        showToast(res.error || "Gagal memulihkan.");
      }
    });
  }

  function openDeleteModal(
    table: "events" | "komunitas" | "tempat_lari" | "blog_posts" | "usulan" | "submissions",
    id: number,
    title?: string
  ) {
    setModalData({ targetTable: table, targetId: id, targetTitle: title });
    setModalType("hapus");
  }

  async function handleConfirmDelete() {
    if (!modalData.targetTable || modalData.targetId == null) return;
    const table = modalData.targetTable;
    const id = Number(modalData.targetId);

    startTransition(async () => {
      const res =
        table === "submissions"
          ? await deleteRejectedSubmission(id)
          : await deleteAdminContent(table, id);
      if (res.success) {
        showToast("Data dihapus");
        if (table === "events") {
          setEvents((prev) => prev.filter((e) => e.id !== id));
        } else if (table === "komunitas") {
          setKomunitas((prev) => prev.filter((k) => k.id !== id));
        } else if (table === "tempat_lari") {
          setTempatLari((prev) => prev.filter((l) => l.id !== id));
        } else if (table === "blog_posts") {
          setBlogPosts((prev) => prev.filter((b) => b.id !== id));
        } else if (table === "usulan") {
          setUsulanList((prev) => prev.filter((u) => u.id !== id));
          if (activeTab === "usulan-buka") {
            navigateTo("usulan");
          }
        } else if (table === "submissions") {
          setSubmissions((prev) => prev.filter((s) => s.id !== id));
          if (activeTab === "pengajuan-buka") {
            navigateTo("pengajuan");
          }
        }
        setModalType("none");
      } else {
        showToast(res.error || "Gagal menghapus data.");
      }
    });
  }

  // Tandai Usulan Selesai (Fase S7)
  async function handleTandaiSelesaiUsulan(usulanId: number) {
    startTransition(async () => {
      const res = await markUsulanSelesai(usulanId);
      if (res.success) {
        showToast("Usulan ditandai selesai");
        setUsulanList((prev) =>
          prev.map((u) =>
            u.id === usulanId
              ? { ...u, status: "selesai", diselesaikan_pada: new Date().toISOString() }
              : u
          )
        );
        navigateTo("usulan");
      } else {
        showToast(res.error || "Gagal memperbarui usulan.");
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Action Handlers Moderasi Pengajuan (Fase S5)
  // ---------------------------------------------------------------------------
  const currentSub = submissions.find((s) => s.id === selectedSubId);

  async function handleTerbitkanPengajuan() {
    if (!currentSub) return;
    startTransition(async () => {
      const res = await approveSubmission(currentSub.id, editFormData);
      if (res.success) {
        showToast("Diterbitkan dan tampil di website");
        setSubmissions((prev) =>
          prev.map((s) =>
            s.id === currentSub.id
              ? { ...s, status: "dipublikasikan", data: { ...s.data, ...editFormData } }
              : s
          )
        );
        navigateTo("pengajuan");
      } else {
        showToast(res.error || "Gagal menerbitkan");
      }
    });
  }

  async function handleSimpanPengajuan() {
    if (!currentSub) return;
    startTransition(async () => {
      const res = await updateSubmissionAdmin(currentSub.id, editFormData);
      if (res.success) {
        showToast("Perubahan disimpan");
        setSubmissions((prev) =>
          prev.map((s) =>
            s.id === currentSub.id
              ? { ...s, data: { ...s.data, ...editFormData } }
              : s
          )
        );
      } else {
        showToast(res.error || "Gagal menyimpan");
      }
    });
  }

  async function handleConfirmTolak() {
    if (!currentSub) return;
    const v = alasanPenolakan.trim();
    if (!v) {
      setAlasanError(true);
      return;
    }
    startTransition(async () => {
      const res = await rejectSubmission(currentSub.id, v);
      if (res.success) {
        showToast("Pengajuan ditolak");
        setSubmissions((prev) =>
          prev.map((s) =>
            s.id === currentSub.id
              ? { ...s, status: "ditolak", alasan_penolakan: v }
              : s
          )
        );
        setModalType("none");
        navigateTo("pengajuan");
      } else {
        showToast(res.error || "Gagal menolak");
      }
    });
  }

  async function handleConfirmBlokir() {
    const target = modalData.targetId ? String(modalData.targetId) : modalData.targetEmail;
    if (!target) return;

    startTransition(async () => {
      const res = await blockUserAction(target);
      if (res.success) {
        showToast("Akun diblokir");
        if (modalData.targetEmail && !blockedUsers.some((b) => b.email === modalData.targetEmail)) {
          setBlockedUsers((prev) => [
            {
              id: String(modalData.targetId || Date.now()),
              nama: modalData.targetName || "Pengguna",
              email: modalData.targetEmail || "",
              dibuat_pada: new Date().toISOString(),
              diperbarui_pada: new Date().toISOString(),
            },
            ...prev,
          ]);
        }
        setModalType("none");
      } else {
        showToast(res.error || "Gagal memblokir akun");
      }
    });
  }

  async function handleUnblock(email: string, id: string) {
    startTransition(async () => {
      const res = await unblockUserAction(id || email);
      if (res.success) {
        showToast("Blokir dibuka");
        setBlockedUsers((prev) => prev.filter((b) => b.email !== email && b.id !== id));
      } else {
        showToast(res.error || "Gagal membuka blokir");
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Action Handlers Simpan Formulir Katalog (Fase S6)
  // ---------------------------------------------------------------------------
  async function handleSaveEvent() {
    const val = normalizeEventFormFromRecord(editFormData, editFormData.status);
    const validation = validateEventForm(val, "admin");
    if (validation.firstKey) {
      setEventShowErrors(true);
      setEventErrors(validation.errors);
      showToast(`Periksa isian: ${validation.fieldLabels.join(", ")}.`);
      return;
    }

    setEventShowErrors(false);
    setEventErrors({});
    startTransition(async () => {
      const res = await saveAdminEvent(editFormData, editingId ?? undefined);
      if (res.success && res.event) {
        showToast("Tersimpan");
        const ev = res.event as unknown as AdminEventItem;
        setEvents((prev) => {
          if (editingId) {
            return prev.map((e) => (e.id === editingId ? { ...e, ...ev } : e));
          }
          return [ev, ...prev];
        });
        if (Array.isArray(ev.jenis_list)) {
          setAvailableEventJenis((prev) =>
            Array.from(new Set([...prev, ...ev.jenis_list]))
          );
        }
        navigateTo("event");
      } else {
        showToast(res.error || "Gagal menyimpan event");
      }
    });
  }

  async function handleSaveKomunitas() {
    const val = normalizeKomunitasFormFromRecord(
      editFormData,
      editFormData.status
    );
    const validation = validateKomunitasForm(val, "admin");
    if (validation.firstKey) {
      setKomunitasShowErrors(true);
      setKomunitasErrors(validation.errors);
      showToast(`Periksa isian: ${validation.fieldLabels.join(", ")}.`);
      return;
    }

    setKomunitasShowErrors(false);
    setKomunitasErrors({});
    startTransition(async () => {
      const res = await saveAdminKomunitas(editFormData, editingId ?? undefined);
      if (res.success && res.komunitas) {
        showToast("Tersimpan");
        const km = res.komunitas as unknown as AdminKomunitasItem;
        setKomunitas((prev) => {
          if (editingId) {
            return prev.map((k) => (k.id === editingId ? { ...k, ...km } : k));
          }
          return [km, ...prev];
        });
        navigateTo("komunitas");
      } else {
        showToast(res.error || "Gagal menyimpan komunitas");
      }
    });
  }

  async function handleSaveLokasi() {
    const val = normalizeLokasiFormFromRecord(
      editFormData,
      editFormData.status
    );
    const validation = validateLokasiForm(val, "admin");
    if (validation.firstKey) {
      setLokasiShowErrors(true);
      setLokasiErrors(validation.errors);
      showToast(`Periksa isian: ${validation.fieldLabels.join(", ")}.`);
      return;
    }

    setLokasiShowErrors(false);
    setLokasiErrors({});
    startTransition(async () => {
      const res = await saveAdminTempatLari(editFormData, editingId ?? undefined);
      if (res.success && res.tempatLari) {
        showToast("Tersimpan");
        const tl = res.tempatLari as unknown as AdminTempatLariItem;
        setTempatLari((prev) => {
          if (editingId) {
            return prev.map((l) => (l.id === editingId ? { ...l, ...tl } : l));
          }
          return [tl, ...prev];
        });
        navigateTo("lokasi");
      } else {
        showToast(res.error || "Gagal menyimpan lokasi lari");
      }
    });
  }

  async function handleSaveBlog(targetStatus: "draf" | "dipublikasikan") {
    startTransition(async () => {
      const payload = { ...editFormData, status: targetStatus };
      const res = await saveAdminBlogPost(payload, editingId ?? undefined);
      if (res.success && res.blogPost) {
        showToast(targetStatus === "draf" ? "Disimpan sebagai draf" : "Artikel diterbitkan");
        const bp = res.blogPost as unknown as AdminBlogPostItem;
        setBlogPosts((prev) => {
          if (editingId) {
            return prev.map((b) => (b.id === editingId ? { ...b, ...bp } : b));
          }
          return [bp, ...prev];
        });
        navigateTo("blog");
      } else {
        showToast(res.error || "Gagal menyimpan artikel");
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Status & Lencana Helper
  // ---------------------------------------------------------------------------
  const getStatusBadge = (status: string) => {
    const s = String(status || "").toLowerCase().replace(" ", "_");
    if (s === "menunggu_review") return <span className="lb o">Menunggu review</span>;
    if (s === "dipublikasikan") return <span className="lb g">Dipublikasikan</span>;
    if (s === "ditolak") return <span className="lb r">Ditolak</span>;
    if (s === "diarsipkan") return <span className="lb x2">Diarsipkan</span>;
    if (s === "draf") return <span className="lb x">Draf</span>;
    if (s === "baru") return <span className="lb o">Baru</span>;
    if (s === "selesai") return <span className="lb g">Selesai</span>;
    return <span className="lb x">{status}</span>;
  };

  const getJenisLabel = (jenis: string) => {
    const map: Record<string, string> = {
      event: "Event",
      komunitas: "Komunitas",
      lokasi: "Lokasi",
    };
    return map[jenis] || jenis;
  };

  // Helper render tombol aksi baris tabel (satu komponen sama untuk Event, Komunitas, Lokasi Lari, Blog)
  const renderRowActions = (
    table: "events" | "komunitas" | "tempat_lari" | "blog_posts",
    id: number,
    status: string,
    title: string
  ) => {
    return (
      <AdminTableActions
        status={status}
        disabled={isPending}
        onEdit={() => {
          if (table === "events") navigateTo("event-form", id);
          else if (table === "komunitas") navigateTo("komunitas-form", id);
          else if (table === "tempat_lari") navigateTo("lokasi-form", id);
          else if (table === "blog_posts") navigateTo("blog-form", id);
        }}
        onArchive={() => handleArsip(table, id)}
        onRestore={() => handlePulih(table, id)}
        onDelete={() => openDeleteModal(table, id, title)}
      />
    );
  };

  const countMenungguReview = submissions.filter(
    (s) => s.status === "menunggu_review"
  ).length;
  const countUsulanBaru = usulanList.filter((u) => u.status === "baru").length;

  // ---------------------------------------------------------------------------
  // 1. HALAMAN TAB EVENT
  // ---------------------------------------------------------------------------
  const renderEventList = () => {
    const filteredEvents = events.filter((e) => {
      const matchStatus =
        es === "Semua" ||
        e.status.toLowerCase().replace(" ", "_") === es.toLowerCase().replace(" ", "_");
      const matchQuery =
        !eq.trim() || e.judul.toLowerCase().includes(eq.toLowerCase());
      return matchStatus && matchQuery;
    });

    return (
      <div>
        <div className="chips">
          {STS.map((tab) => {
            const cnt =
              tab === "Semua"
                ? events.length
                : events.filter(
                    (e) =>
                      e.status.toLowerCase().replace(" ", "_") ===
                      tab.toLowerCase().replace(" ", "_")
                  ).length;
            return (
              <button
                key={tab}
                type="button"
                className={`chip ${es === tab ? "on" : ""}`}
                onClick={() => setEs(tab)}
              >
                {tab}
                <i>{cnt}</i>
              </button>
            );
          })}
        </div>

        <div className="bar">
          <input
            placeholder="Cari…"
            value={eq}
            onChange={(e) => setEq(e.target.value)}
            aria-label="Cari event"
          />
          <select
            value={es}
            onChange={(e) => setEs(e.target.value)}
            aria-label="Filter status"
          >
            <option value="Semua">Semua status</option>
            {STS.filter((x) => x !== "Semua").map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <span className="sp" />
          <button
            type="button"
            className="btn"
            onClick={() => navigateTo("event-form", null)}
          >
            Tambah Event
          </button>
        </div>

        {filteredEvents.length ? (
          <div className="card t">
            <table className="tbl-content">
              <thead>
                <tr>
                  <th></th>
                  <th>Judul</th>
                  <th>Tanggal mulai</th>
                  <th>Area</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td data-l="Miniatur">
                      <div className="th">
                        {isRealImageUrl(ev.poster) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={ev.poster} alt={ev.judul} />
                        ) : null}
                      </div>
                    </td>
                    <td className="nw" data-l="Judul">{ev.judul}</td>
                    <td className="nw" data-l="Tanggal mulai">
                      {ev.tgl_mulai ? formatDate(ev.tgl_mulai) : "Belum diumumkan"}
                    </td>
                    <td className="nw" data-l="Area">{ev.area}</td>
                    <td className="nw" data-l="Status">{getStatusBadge(ev.status)}</td>
                    <td className="nw" data-l="Aksi">
                      {renderRowActions("events", ev.id, ev.status, ev.judul)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="card">
            <div className="empty">Belum ada data event</div>
          </div>
        )}
      </div>
    );
  };

  // Sinkronisasi perubahan EventFormFields kembali ke state editFormData Admin
  const handleAdminEventFormChange = (next: EventFormValue) => {
    setEditFormData((prev) => ({
      ...prev,
      ...next,
      jenis: next.jenis_list[0] || "",
      kontak_whatsapp: next.whatsapp,
      kontak_instagram: next.instagram,
      kontak_sosmed_lain: next.extra_sosmed,
      tgl_buka_daftar: next.tgl_buka || null,
      tgl_tutup_daftar: next.pendaftaran_mode === "kuota" ? null : next.tgl_tutup || null,
      link_maps: next.link_maps,
      link_daftar: next.link_daftar,
      link_guidebook: next.link_guidebook,
    }));
  };

  // ---------------------------------------------------------------------------
  // 2. HALAMAN FORM EVENT (Tambah / Edit)
  // ---------------------------------------------------------------------------
  const renderEventForm = () => {
    const eventVal = normalizeEventFormFromRecord(
      editFormData,
      editFormData.status || "dipublikasikan"
    );
    return (
      <div>
        <div className="hd">
          <button
            type="button"
            onClick={() => navigateTo("event")}
            style={{
              background: "none",
              border: 0,
              padding: 0,
              color: "var(--b1)",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            ← Kembali ke Event
          </button>
        </div>

        <div className="card">
          <div className="fr fr-single">
            <EventFormFields
              mode="admin"
              value={eventVal}
              onChange={handleAdminEventFormChange}
              availableJenis={availableEventJenis}
              onJenisAdded={(nama) =>
                setAvailableEventJenis((prev) =>
                  prev.some((j) => j.toLowerCase() === nama.toLowerCase())
                    ? prev
                    : [...prev, nama]
                )
              }
              errors={eventErrors}
              showErrors={eventShowErrors}
              showStatus={true}
              onAdminUploadPoster={(file) => void handleImageUpload("poster", file)}
            />
          </div>
        </div>

        <div className="fbar">
          <button
            type="button"
            className="btn"
            disabled={isPending}
            onClick={handleSaveEvent}
          >
            Simpan
          </button>
        </div>
      </div>
    );
  };

  // ---------------------------------------------------------------------------
  // 3. HALAMAN TAB KOMUNITAS
  // ---------------------------------------------------------------------------
  const renderKomunitasList = () => {
    const filteredKomunitas = komunitas.filter((k) => {
      const matchStatus =
        ks === "Semua" ||
        k.status.toLowerCase().replace(" ", "_") === ks.toLowerCase().replace(" ", "_");
      const matchQuery =
        !kq.trim() || k.nama.toLowerCase().includes(kq.toLowerCase());
      return matchStatus && matchQuery;
    });

    return (
      <div>
        <div className="chips">
          {STS.map((tab) => {
            const cnt =
              tab === "Semua"
                ? komunitas.length
                : komunitas.filter(
                    (k) =>
                      k.status.toLowerCase().replace(" ", "_") ===
                      tab.toLowerCase().replace(" ", "_")
                  ).length;
            return (
              <button
                key={tab}
                type="button"
                className={`chip ${ks === tab ? "on" : ""}`}
                onClick={() => setKs(tab)}
              >
                {tab}
                <i>{cnt}</i>
              </button>
            );
          })}
        </div>

        <div className="bar">
          <input
            placeholder="Cari…"
            value={kq}
            onChange={(e) => setKq(e.target.value)}
            aria-label="Cari komunitas"
          />
          <select
            value={ks}
            onChange={(e) => setKs(e.target.value)}
            aria-label="Filter status"
          >
            <option value="Semua">Semua status</option>
            {STS.filter((x) => x !== "Semua").map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <span className="sp" />
          <button
            type="button"
            className="btn"
            onClick={() => navigateTo("komunitas-form", null)}
          >
            Tambah Komunitas
          </button>
        </div>

        {filteredKomunitas.length ? (
          <div className="card t">
            <table className="tbl-content">
              <thead>
                <tr>
                  <th></th>
                  <th>Nama</th>
                  <th>Area</th>
                  <th>Jumlah anggota</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredKomunitas.map((km) => (
                  <tr key={km.id}>
                    <td data-l="Miniatur">
                      <div className="th f">
                        {isRealImageUrl(km.foto) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={km.foto} alt={km.nama} />
                        ) : null}
                      </div>
                    </td>
                    <td className="nw" data-l="Nama">{km.nama}</td>
                    <td className="nw" data-l="Area">{km.area}</td>
                    <td className="nw" data-l="Jumlah anggota">{km.jumlah_anggota}</td>
                    <td className="nw" data-l="Status">{getStatusBadge(km.status)}</td>
                    <td className="nw" data-l="Aksi">
                      {renderRowActions("komunitas", km.id, km.status, km.nama)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="card">
            <div className="empty">Belum ada data komunitas</div>
          </div>
        )}
      </div>
    );
  };

  // Sinkronisasi perubahan KomunitasFormFields kembali ke editFormData Admin
  const handleAdminKomunitasFormChange = (next: KomunitasFormValue) => {
    setEditFormData((prev) => ({
      ...prev,
      ...next,
      keanggotaan: next.keanggotaan === "Khusus" ? "khusus" : "umum",
      kontak_whatsapp: next.whatsapp,
      kontak_instagram: next.instagram,
      kontak_email: next.email,
      kontak_website: next.website,
      kontak_sosmed_lain: next.extra_sosmed,
    }));
  };

  // Sinkronisasi perubahan LokasiFormFields kembali ke editFormData Admin
  const handleAdminLokasiFormChange = (next: LokasiFormValue) => {
    setEditFormData((prev) => ({
      ...prev,
      ...next,
      mapsUrl: next.link_maps,
    }));
  };

  // ---------------------------------------------------------------------------
  // 4. HALAMAN FORM KOMUNITAS (Tambah / Edit)
  // ---------------------------------------------------------------------------
  const renderKomunitasForm = () => {
    const komunitasVal = normalizeKomunitasFormFromRecord(
      editFormData,
      editFormData.status || "dipublikasikan"
    );
    return (
      <div>
        <div className="hd">
          <button
            type="button"
            onClick={() => navigateTo("komunitas")}
            style={{
              background: "none",
              border: 0,
              padding: 0,
              color: "var(--b1)",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            ← Kembali ke Komunitas
          </button>
        </div>

        <div className="card">
          <div className="fr fr-single">
            <KomunitasFormFields
              mode="admin"
              value={komunitasVal}
              onChange={handleAdminKomunitasFormChange}
              errors={komunitasErrors}
              showErrors={komunitasShowErrors}
              showStatus={true}
              onAdminUploadFile={(field, file) =>
                void handleImageUpload(field, file)
              }
            />
          </div>
        </div>

        <div className="fbar">
          <button
            type="button"
            className="btn"
            disabled={isPending}
            onClick={handleSaveKomunitas}
          >
            Simpan
          </button>
        </div>
      </div>
    );
  };

  // ---------------------------------------------------------------------------
  // 5. HALAMAN TAB LOKASI LARI
  // ---------------------------------------------------------------------------
  const renderLokasiList = () => {
    const filteredLokasi = tempatLari.filter((l) => {
      const matchStatus =
        ls === "Semua" ||
        l.status.toLowerCase().replace(" ", "_") === ls.toLowerCase().replace(" ", "_");
      const matchQuery =
        !lq.trim() ||
        l.nama.toLowerCase().includes(lq.toLowerCase()) ||
        l.alamat.toLowerCase().includes(lq.toLowerCase());
      return matchStatus && matchQuery;
    });

    return (
      <div>
        <div className="chips">
          {STS.map((tab) => {
            const cnt =
              tab === "Semua"
                ? tempatLari.length
                : tempatLari.filter(
                    (l) =>
                      l.status.toLowerCase().replace(" ", "_") ===
                      tab.toLowerCase().replace(" ", "_")
                  ).length;
            return (
              <button
                key={tab}
                type="button"
                className={`chip ${ls === tab ? "on" : ""}`}
                onClick={() => setLs(tab)}
              >
                {tab}
                <i>{cnt}</i>
              </button>
            );
          })}
        </div>

        <div className="bar">
          <input
            placeholder="Cari…"
            value={lq}
            onChange={(e) => setLq(e.target.value)}
            aria-label="Cari tempat lari"
          />
          <select
            value={ls}
            onChange={(e) => setLs(e.target.value)}
            aria-label="Filter status"
          >
            <option value="Semua">Semua status</option>
            {STS.filter((x) => x !== "Semua").map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <span className="sp" />
          <button
            type="button"
            className="btn"
            onClick={() => navigateTo("lokasi-form", null)}
          >
            Tambah Lokasi
          </button>
        </div>

        {filteredLokasi.length ? (
          <div className="card t">
            <table className="tbl-content">
              <thead>
                <tr>
                  <th></th>
                  <th>Nama</th>
                  <th>Alamat</th>
                  <th>Area</th>
                  <th>Koordinat (lat, lng)</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredLokasi.map((lk) => (
                  <tr key={lk.id}>
                    <td data-l="Miniatur">
                      <div className="th f">
                        {isRealImageUrl(lk.foto) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={lk.foto} alt={lk.nama} />
                        ) : null}
                      </div>
                    </td>
                    <td className="nw" data-l="Nama">{lk.nama}</td>
                    <td data-l="Alamat">{lk.alamat}</td>
                    <td className="nw" data-l="Area">{lk.area}</td>
                    <td className="nw" data-l="Koordinat (lat, lng)">
                      {lk.lat != null ? `${lk.lat}, ${lk.lng}` : "-"}
                    </td>
                    <td className="nw" data-l="Status">{getStatusBadge(lk.status)}</td>
                    <td className="nw" data-l="Aksi">
                      {renderRowActions("tempat_lari", lk.id, lk.status, lk.nama)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="card">
            <div className="empty">Belum ada data lokasi lari</div>
          </div>
        )}
      </div>
    );
  };

  // ---------------------------------------------------------------------------
  // 6. HALAMAN FORM LOKASI LARI (Tambah / Edit dengan Peta Leaflet + Nominatim)
  // ---------------------------------------------------------------------------
  const renderLokasiForm = () => {
    const lokasiVal = normalizeLokasiFormFromRecord(
      editFormData,
      editFormData.status || "dipublikasikan"
    );
    return (
      <div>
        <div className="hd">
          <button
            type="button"
            onClick={() => navigateTo("lokasi")}
            style={{
              background: "none",
              border: 0,
              padding: 0,
              color: "var(--b1)",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            ← Kembali ke Lokasi Lari
          </button>
        </div>

        <div className="card">
          <div className="fr fr-single">
            <LokasiFormFields
              mode="admin"
              value={lokasiVal}
              onChange={handleAdminLokasiFormChange}
              errors={lokasiErrors}
              showErrors={lokasiShowErrors}
              showStatus={true}
              onAdminUploadFoto={(file) => void handleImageUpload("foto", file)}
            />

            {/* SEKSI PETA INTERAKTIF LEAFLET + NOMINATIM (tetap tersedia untuk Admin) */}
            <div className="fg">
              <label>Titik di Peta (Leaflet + Esri World Street Map)</label>
              <AdminLocationPickerMap
                lat={
                  editFormData.lat != null && editFormData.lat !== ""
                    ? Number(editFormData.lat)
                    : null
                }
                lng={
                  editFormData.lng != null && editFormData.lng !== ""
                    ? Number(editFormData.lng)
                    : null
                }
                onChange={(lat, lng) => {
                  setEditFormData((prev) => ({
                    ...prev,
                    lat,
                    lng,
                  }));
                }}
                onToast={showToast}
              />
              <div className="two" style={{ marginTop: "8px" }}>
                <div>
                  <label className="sm mut">Latitude</label>
                  <input
                    type="number"
                    step="any"
                    placeholder="Contoh: -7.2602"
                    value={editFormData.lat != null ? editFormData.lat : ""}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, lat: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="sm mut">Longitude</label>
                  <input
                    type="number"
                    step="any"
                    placeholder="Contoh: 112.7501"
                    value={editFormData.lng != null ? editFormData.lng : ""}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, lng: e.target.value })
                    }
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="fbar">
          <button
            type="button"
            className="btn"
            disabled={isPending}
            onClick={handleSaveLokasi}
          >
            Simpan
          </button>
        </div>
      </div>
    );
  };

  // ---------------------------------------------------------------------------
  // 7. HALAMAN TAB BLOG
  // ---------------------------------------------------------------------------
  const renderBlogList = () => {
    const filteredBlog = blogPosts.filter((b) => {
      const matchKategori = bk === "Semua" || b.kategori === bk;
      const matchStatus =
        bs === "Semua" ||
        b.status.toLowerCase() === bs.toLowerCase();
      const matchQuery =
        !bq.trim() || b.judul.toLowerCase().includes(bq.toLowerCase());
      return matchKategori && matchStatus && matchQuery;
    });

    return (
      <div>
        <div className="bar">
          <input
            placeholder="Cari artikel…"
            value={bq}
            onChange={(e) => setBq(e.target.value)}
            aria-label="Cari artikel"
          />
          <select
            value={bk}
            onChange={(e) => setBk(e.target.value)}
            aria-label="Filter kategori artikel"
          >
            <option value="Semua">Semua kategori</option>
            {["Panduan", "Tips", "Cerita"].map((kat) => (
              <option key={kat} value={kat}>
                {kat}
              </option>
            ))}
          </select>
          <select
            value={bs}
            onChange={(e) => setBs(e.target.value)}
            aria-label="Filter status artikel"
          >
            <option value="Semua">Semua status</option>
            {["Draf", "Dipublikasikan", "Diarsipkan"].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <span className="sp" />
          <button
            type="button"
            className="btn"
            onClick={() => navigateTo("blog-form", null)}
          >
            Tulis Artikel
          </button>
        </div>

        {filteredBlog.length ? (
          <div className="card t">
            <table className="tbl-content">
              <thead>
                <tr>
                  <th></th>
                  <th>Judul</th>
                  <th>Kategori</th>
                  <th>Tanggal terbit</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredBlog.map((bp) => (
                  <tr key={bp.id}>
                    <td data-l="Miniatur">
                      <div className="th b">
                        {isRealImageUrl(bp.gambar_sampul) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={bp.gambar_sampul} alt={bp.judul} />
                        ) : null}
                      </div>
                    </td>
                    <td className="nw" data-l="Judul">{bp.judul}</td>
                    <td className="nw" data-l="Kategori">{bp.kategori}</td>
                    <td className="nw" data-l="Tanggal terbit">{formatDate(bp.tanggal_terbit)}</td>
                    <td className="nw" data-l="Status">{getStatusBadge(bp.status)}</td>
                    <td className="nw" data-l="Aksi">
                      {renderRowActions("blog_posts", bp.id, bp.status, bp.judul)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="card">
            <div className="empty">Belum ada artikel blog</div>
          </div>
        )}
      </div>
    );
  };

  // ---------------------------------------------------------------------------
  // 8. HALAMAN FORM BLOG (Split Editor & Pratinjau Aman)
  // ---------------------------------------------------------------------------
  const renderBlogForm = () => {
    const isiText = String(editFormData.isi || "");

    const insertFormatting = (prefix: string, suffix: string = "") => {
      const textarea = document.getElementById("mdt") as HTMLTextAreaElement;
      if (!textarea) return;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const selected = textarea.value.substring(start, end);
      const replacement = prefix + (selected || "teks") + suffix;
      const newText =
        textarea.value.substring(0, start) +
        replacement +
        textarea.value.substring(end);
      setEditFormData({ ...editFormData, isi: newText });
      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(
          start + prefix.length,
          start + prefix.length + (selected.length || 4)
        );
      }, 0);
    };

    return (
      <div>
        <div className="hd">
          <button
            type="button"
            onClick={() => navigateTo("blog")}
            style={{
              background: "none",
              border: 0,
              padding: 0,
              color: "var(--b1)",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            ← Kembali ke Blog
          </button>
        </div>

        <div className="card">
          <div className="fr">
            <div className="fg">
              <label>Judul</label>
              <input
                value={editFormData.judul || ""}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, judul: e.target.value })
                }
              />
            </div>
            <div className="fg">
              <label>Kategori</label>
              <select
                value={editFormData.kategori || "Panduan"}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, kategori: e.target.value })
                }
              >
                {["Panduan", "Tips", "Cerita"].map((kat) => (
                  <option key={kat} value={kat}>
                    {kat}
                  </option>
                ))}
              </select>
            </div>
            <div className="fg">
              <label>Gambar Sampul</label>
              {editFormData.gambar_sampul ? (
                <div className="pv">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={editFormData.gambar_sampul} alt="Sampul" />
                  <div className="ac">
                    <label className="btn sc s" style={{ cursor: "pointer" }}>
                      Ganti
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={(e) =>
                          e.target.files?.[0] &&
                          handleImageUpload("gambar_sampul", e.target.files[0])
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="btn rd s"
                      onClick={() =>
                        setEditFormData({ ...editFormData, gambar_sampul: "" })
                      }
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ) : (
                <label className="up" style={{ display: "block" }}>
                  Unggah gambar sampul (PNG/JPG/WEBP, maks. 5 MB)
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={(e) =>
                      e.target.files?.[0] &&
                      handleImageUpload("gambar_sampul", e.target.files[0])
                    }
                  />
                </label>
              )}
            </div>
            <div className="fg">
              <label>Tanggal Terbit</label>
              <input
                type="date"
                value={
                  getWibDateVal(editFormData.tanggal_terbit || editFormData.tgl) ||
                  new Date().toISOString().split("T")[0]
                }
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    tanggal_terbit: e.target.value,
                    tgl: e.target.value,
                  })
                }
              />
            </div>
          </div>

          {/* Split Layout: Markdown Editor di kiri, Pratinjau di kanan */}
          <div className="split" style={{ marginTop: "16px" }}>
            <div className="fg">
              <label>Isi artikel (Markdown)</label>
              <div className="tl">
                <button
                  type="button"
                  style={{ background: "none", border: 0, fontWeight: 700 }}
                  onClick={() => insertFormatting("## ")}
                  title="Heading 2"
                >
                  #
                </button>
                <button
                  type="button"
                  style={{ background: "none", border: 0, fontWeight: 700 }}
                  onClick={() => insertFormatting("**", "**")}
                  title="Bold"
                >
                  **B**
                </button>
                <button
                  type="button"
                  style={{ background: "none", border: 0, fontStyle: "italic" }}
                  onClick={() => insertFormatting("*", "*")}
                  title="Italic"
                >
                  *i*
                </button>
                <button
                  type="button"
                  style={{ background: "none", border: 0 }}
                  onClick={() => insertFormatting("- ")}
                  title="Daftar poin"
                >
                  - daftar
                </button>
              </div>
              <textarea
                id="mdt"
                rows={12}
                style={{ borderRadius: "0 0 12px 12px" }}
                value={isiText}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, isi: e.target.value })
                }
              />
            </div>
            <div className="fg">
              <label>Pratinjau</label>
              <div
                className="prev"
                dangerouslySetInnerHTML={{
                  __html:
                    renderSafeMarkdown(isiText) ||
                    "<p class='mut sm'>Pratinjau artikel akan tampil di sini saat kamu mengetik.</p>",
                }}
              />
            </div>
          </div>

          <div className="fbar">
            <button
              type="button"
              className="btn sc"
              disabled={isPending}
              onClick={() => handleSaveBlog("draf")}
            >
              Simpan sebagai Draf
            </button>
            <button
              type="button"
              className="btn gr"
              disabled={isPending}
              onClick={() => handleSaveBlog("dipublikasikan")}
            >
              Terbitkan
            </button>
          </div>
        </div>
      </div>
    );
  };

  // ---------------------------------------------------------------------------
  // 9. HALAMAN TAB PENGAJUAN (Fase S5)
  // ---------------------------------------------------------------------------
  const renderPengajuan = () => {
    const isTabBlokir = ptab === "Akun Diblokir";

    const getCountForTab = (tab: string) => {
      if (tab === "Semua") return submissions.length;
      if (tab === "Menunggu review")
        return submissions.filter((s) => s.status === "menunggu_review").length;
      if (tab === "Dipublikasikan")
        return submissions.filter((s) => s.status === "dipublikasikan").length;
      if (tab === "Ditolak")
        return submissions.filter((s) => s.status === "ditolak").length;
      if (tab === "Akun Diblokir") return blockedUsers.length;
      return 0;
    };

    const filteredSubmissions = submissions.filter((s) => {
      const matchesTab = (() => {
        if (ptab === "Semua") return true;
        if (ptab === "Menunggu review") return s.status === "menunggu_review";
        if (ptab === "Dipublikasikan") return s.status === "dipublikasikan";
        if (ptab === "Ditolak") return s.status === "ditolak";
        return true;
      })();
      if (!matchesTab) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const judul = String(s.data.judul || s.data.nama || "").toLowerCase();
      const pengaju = (s.pengaju_nama + " " + s.pengaju_email).toLowerCase();
      return judul.includes(q) || pengaju.includes(q);
    });

    return (
      <div>
        <div className="chips">
          {["Semua", "Menunggu review", "Dipublikasikan", "Ditolak", "Akun Diblokir"].map(
            (tab) => (
              <button
                key={tab}
                type="button"
                className={`chip ${ptab === tab ? "on" : ""}`}
                onClick={() => setPtab(tab)}
              >
                {tab}
                <i>{getCountForTab(tab)}</i>
              </button>
            )
          )}
        </div>

        {isTabBlokir ? (
          blockedUsers.length ? (
            <div className="card t">
              <table>
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Email</th>
                    <th>Tanggal blokir</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {blockedUsers.map((b) => (
                    <tr key={b.id}>
                      <td data-l="Nama">{b.nama}</td>
                      <td data-l="Email">{b.email}</td>
                      <td data-l="Tanggal blokir">{formatDate(b.diperbarui_pada || b.dibuat_pada)}</td>
                      <td data-l="Aksi">
                        <button
                          type="button"
                          className="btn gr s"
                          disabled={isPending}
                          onClick={() => handleUnblock(b.email, b.id)}
                        >
                          Buka Blokir
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="card">
              <div className="empty">Belum ada akun yang diblokir</div>
            </div>
          )
        ) : (
          <>
            <div className="bar">
              <input
                placeholder="Cari pengajuan…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Cari pengajuan"
              />
            </div>

            {filteredSubmissions.length ? (
              <div className="card t">
                <table>
                  <thead>
                    <tr>
                      <th>Jenis</th>
                      <th>Judul atau nama</th>
                      <th>Pengaju</th>
                      <th>Dikirim</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSubmissions.map((s) => {
                      const title = String(s.data.judul || s.data.nama || "-");
                      return (
                        <tr key={s.id}>
                          <td data-l="Jenis">
                            <span className="lb b">{getJenisLabel(s.jenis)}</span>
                          </td>
                          <td data-l="Judul atau nama">{title}</td>
                          <td data-l="Pengaju">
                            {s.pengaju_nama}
                            <br />
                            <span className="mut sm">{s.pengaju_email}</span>
                          </td>
                          <td data-l="Dikirim">{formatDate(s.dibuat_pada)}</td>
                          <td data-l="Status">{getStatusBadge(s.status)}</td>
                          <td data-l="Aksi">
                            <div className="ac">
                              <button
                                type="button"
                                className="btn sc s"
                                onClick={() => navigateTo("pengajuan-buka", s.id)}
                              >
                                Buka
                              </button>
                              {s.status === "ditolak" && (
                                <button
                                  type="button"
                                  className="btn rd s"
                                  disabled={isPending}
                                  onClick={() => openDeleteModal("submissions", s.id, title)}
                                >
                                  Hapus
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="card">
                <div className="empty">Belum ada data pengajuan</div>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  // ---------------------------------------------------------------------------
  // 10. HALAMAN BUKA PENGAJUAN
  // ---------------------------------------------------------------------------
  const renderBukaPengajuan = () => {
    if (!currentSub) {
      return (
        <div className="card">
          <div className="empty">
            Pengajuan tidak ditemukan.{" "}
            <button
              type="button"
              className="btn sc s"
              onClick={() => navigateTo("pengajuan")}
            >
              Kembali
            </button>
          </div>
        </div>
      );
    }

    const title = String(editFormData.judul || editFormData.nama || "-");
    const isTargetAdmin =
      currentSub.pengaju_is_admin || adminList.includes(currentSub.pengaju_email);
    const isTargetBlocked = blockedUsers.some(
      (b) => b.email === currentSub.pengaju_email || b.id === currentSub.pengaju_id
    );

    return (
      <div>
        <div className="hd">
          <button
            type="button"
            onClick={() => navigateTo("pengajuan")}
            style={{
              background: "none",
              border: 0,
              padding: 0,
              color: "var(--b1)",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            ← Kembali ke Pengajuan
          </button>
          {getStatusBadge(currentSub.status)}
        </div>

        <div className="card" style={{ marginBottom: "16px" }}>
          <h2 style={{ fontSize: "20px" }}>{title}</h2>
          <p className="mut" style={{ margin: "4px 0 0" }}>
            <span className="lb b">{getJenisLabel(currentSub.jenis)}</span> Dikirim{" "}
            {formatDate(currentSub.dibuat_pada)} oleh {currentSub.pengaju_nama} (
            {currentSub.pengaju_email})
          </p>
          {currentSub.alasan_penolakan ? (
            <p className="sm" style={{ color: "#B3261E", marginTop: "6px" }}>
              Alasan penolakan: {currentSub.alasan_penolakan}
            </p>
          ) : null}
        </div>

        <div className="card">
          <div className="fr fr-single">
            {currentSub.jenis === "event" && (
              <EventFormFields
                mode="admin"
                value={normalizeEventFormFromRecord(editFormData)}
                onChange={handleAdminEventFormChange}
                availableJenis={availableEventJenis}
                onJenisAdded={(nama) =>
                  setAvailableEventJenis((prev) =>
                    prev.some((j) => j.toLowerCase() === nama.toLowerCase())
                      ? prev
                      : [...prev, nama]
                  )
                }
                errors={eventErrors}
                showErrors={eventShowErrors}
                showStatus={false}
                onAdminUploadPoster={(file) => void handleImageUpload("poster", file)}
              />
            )}

            {currentSub.jenis === "komunitas" && (
              <KomunitasFormFields
                mode="admin"
                value={normalizeKomunitasFormFromRecord(editFormData)}
                onChange={handleAdminKomunitasFormChange}
                errors={komunitasErrors}
                showErrors={komunitasShowErrors}
                showStatus={false}
                onAdminUploadFile={(field, file) =>
                  void handleImageUpload(field, file)
                }
              />
            )}

            {currentSub.jenis === "lokasi" && (
              <>
                <LokasiFormFields
                  mode="admin"
                  value={normalizeLokasiFormFromRecord(editFormData)}
                  onChange={handleAdminLokasiFormChange}
                  errors={lokasiErrors}
                  showErrors={lokasiShowErrors}
                  showStatus={false}
                  onAdminUploadFoto={(file) => void handleImageUpload("foto", file)}
                />
                <div className="fg">
                  <label>Titik di Peta (Leaflet + Esri World Street Map)</label>
                  <AdminLocationPickerMap
                    lat={
                      editFormData.lat != null && editFormData.lat !== ""
                        ? Number(editFormData.lat)
                        : null
                    }
                    lng={
                      editFormData.lng != null && editFormData.lng !== ""
                        ? Number(editFormData.lng)
                        : null
                    }
                    onChange={(lat, lng) => {
                      setEditFormData((prev) => ({
                        ...prev,
                        lat,
                        lng,
                      }));
                    }}
                    onToast={showToast}
                  />
                  <div className="two" style={{ marginTop: "8px" }}>
                    <div>
                      <label className="sm mut">Latitude</label>
                      <input
                        type="number"
                        step="any"
                        placeholder="Contoh: -7.2602"
                        value={editFormData.lat != null ? editFormData.lat : ""}
                        onChange={(e) =>
                          setEditFormData({ ...editFormData, lat: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <label className="sm mut">Longitude</label>
                      <input
                        type="number"
                        step="any"
                        placeholder="Contoh: 112.7501"
                        value={editFormData.lng != null ? editFormData.lng : ""}
                        onChange={(e) =>
                          setEditFormData({ ...editFormData, lng: e.target.value })
                        }
                      />
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="fbar">
          <button
            type="button"
            className="btn gr"
            disabled={isPending}
            onClick={handleTerbitkanPengajuan}
          >
            Terbitkan
          </button>
          <button
            type="button"
            className="btn rd"
            disabled={isPending}
            onClick={() => {
              setAlasanPenolakan("");
              setAlasanError(false);
              setModalType("tolak");
            }}
          >
            Tolak
          </button>
          <button
            type="button"
            className="btn"
            disabled={isPending}
            onClick={handleSimpanPengajuan}
          >
            Simpan Perubahan
          </button>
          {currentSub.status === "ditolak" && (
            <button
              type="button"
              className="btn rd"
              disabled={isPending}
              onClick={() => openDeleteModal("submissions", currentSub.id, title)}
            >
              Hapus
            </button>
          )}
          {isTargetAdmin ? (
            <span className="mut sm" style={{ alignSelf: "center" }}>
              Akun admin tidak bisa diblokir.
            </span>
          ) : isTargetBlocked ? (
            <span className="lb x2" style={{ alignSelf: "center" }}>
              Akun sudah diblokir
            </span>
          ) : (
            <button
              type="button"
              className="btn rd"
              disabled={isPending}
              onClick={() => {
                setModalData({
                  targetName: currentSub.pengaju_nama,
                  targetEmail: currentSub.pengaju_email,
                  targetId: currentSub.pengaju_id,
                });
                setModalType("blokir");
              }}
            >
              Blokir Akun Pengaju
            </button>
          )}
        </div>
      </div>
    );
  };

  // ---------------------------------------------------------------------------
  // 11. TAB RINGKASAN & PROFIL (Fase S8: Data Analitik Nyata + Grafik SVG)
  // ---------------------------------------------------------------------------
  const buildRingkasanSeries = () => {
    const analytics = initialData.analytics || {
      daily: {},
      monthly: {},
      earliestDate: null,
      todayWib: "2026-12-02",
    };

    const emptyBucket: AnalyticsMetricBucket = {
      web: 0,
      ev: 0,
      km: 0,
      tl: 0,
      fl: 0,
      kb: 0,
    };

    const [tYear, tMonth, tDay] = analytics.todayWib.split("-").map(Number);
    const labels: string[] = [];
    const buckets: AnalyticsMetricBucket[] = [];

    if (per === 0 || per === 1) {
      const n = per === 1 ? 30 : 7;
      for (let i = 0; i < n; i++) {
        const d = new Date(Date.UTC(tYear, tMonth - 1, tDay - (n - 1 - i)));
        const key = d.toISOString().slice(0, 10);
        labels.push(`${d.getUTCDate()} ${BLN[d.getUTCMonth()]} ${d.getUTCFullYear()}`);
        buckets.push(analytics.daily[key] || emptyBucket);
      }
    } else if (per === 2) {
      if (mo < 0) {
        for (let m = 0; m < 12; m++) {
          const key = `${yr}-${String(m + 1).padStart(2, "0")}`;
          labels.push(`${BLN[m]} ${yr}`);
          buckets.push(analytics.monthly[key] || emptyBucket);
        }
      } else {
        const daysInMonth = new Date(Date.UTC(yr, mo + 1, 0)).getUTCDate();
        for (let day = 1; day <= daysInMonth; day++) {
          const key = `${yr}-${String(mo + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          labels.push(`${day} ${BLN[mo]} ${yr}`);
          buckets.push(analytics.daily[key] || emptyBucket);
        }
      }
    } else {
      // Semua Waktu: mulai dari bulan paling awal (minimal 6 bulan ke belakang agar garis grafik terbaca jelas)
      const earliestYearMonth = analytics.earliestDate
        ? analytics.earliestDate.slice(0, 7)
        : null;
      const defaultStart = new Date(Date.UTC(tYear, tMonth - 6, 1));
      let startY = defaultStart.getUTCFullYear();
      let startM = defaultStart.getUTCMonth();

      if (earliestYearMonth) {
        const [ey, em] = earliestYearMonth.split("-").map(Number);
        if (ey * 12 + (em - 1) < startY * 12 + startM) {
          startY = ey;
          startM = em - 1;
        }
      }

      const endTotalMonths = tYear * 12 + (tMonth - 1);
      for (let cur = startY * 12 + startM; cur <= endTotalMonths; cur++) {
        const curY = Math.floor(cur / 12);
        const curM = cur % 12;
        const key = `${curY}-${String(curM + 1).padStart(2, "0")}`;
        labels.push(`${BLN[curM]} ${curY}`);
        buckets.push(analytics.monthly[key] || emptyBucket);
      }
    }

    const earliestYear = analytics.earliestDate
      ? Number(analytics.earliestDate.slice(0, 4))
      : tYear;
    const minYear = Math.min(earliestYear, tYear - 1);
    const availableYears: number[] = [];
    for (let y = minYear; y <= tYear; y++) {
      availableYears.push(y);
    }

    return {
      labels,
      web: buckets.map((b) => b.web),
      ev: buckets.map((b) => b.ev),
      km: buckets.map((b) => b.km),
      tl: buckets.map((b) => b.tl),
      fl: buckets.map((b) => b.fl),
      kb: buckets.map((b) => b.kb),
      availableYears,
    };
  };

  const renderRingkasan = () => {
    const recentSubmissions = submissions.filter(
      (s) => s.status === "menunggu_review"
    );

    const series = buildRingkasanSeries();
    const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);

    const smallChartCard = (title: string, values: number[], color: string) => (
      <div className="card chart">
        <div className="hd2">
          <b>{title}</b>
          <span>Total {sum(values)}</span>
        </div>
        <RingkasanChart values={values} labels={series.labels} color={color} />
        <div className="cl">
          <span>{series.labels[0] || "-"}</span>
          <span>{series.labels[series.labels.length - 1] || "-"}</span>
        </div>
      </div>
    );

    return (
      <div>
        <div className="hd">
          <h2>Pengunjung dan penggunaan website</h2>
          <div className="bar" style={{ margin: 0 }}>
            <select
              value={per}
              onChange={(e) => setPer(Number(e.target.value))}
              style={{ width: "auto", borderRadius: "999px" }}
              aria-label="Periode"
            >
              {PER.map((label, i) => (
                <option key={label} value={i}>
                  {label}
                </option>
              ))}
            </select>

            {per === 2 && (
              <>
                <select
                  value={yr}
                  onChange={(e) => setYr(Number(e.target.value))}
                  style={{ width: "auto", borderRadius: "999px" }}
                  aria-label="Tahun"
                >
                  {series.availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
                <select
                  value={mo}
                  onChange={(e) => setMo(Number(e.target.value))}
                  style={{ width: "auto", borderRadius: "999px" }}
                  aria-label="Bulan"
                >
                  <option value={-1}>Semua Bulan</option>
                  {BNF.map((mLabel, i) => (
                    <option key={mLabel} value={i}>
                      {mLabel}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        </div>

        {/* Kartu Highlight Pengunjung Website */}
        <div className="card chart hl">
          <div className="hd2">
            <b>Pengunjung Website</b>
            <span>Kunjungan ke seluruh website</span>
          </div>
          <div className="big">{sum(series.web)}</div>
          <RingkasanChart values={series.web} labels={series.labels} color="#34C77B" />
          <div className="cl">
            <span>{series.labels[0] || "-"}</span>
            <span>{series.labels[series.labels.length - 1] || "-"}</span>
          </div>
        </div>

        {/* Tiga Grafik Sejajar (Event, Komunitas, Tempat Lari) */}
        <div className="g3c">
          {smallChartCard("Pengunjung Halaman Event", series.ev, "#1D63D8")}
          {smallChartCard("Pengunjung Halaman Komunitas", series.km, "#1D63D8")}
          {smallChartCard("Pengunjung Halaman Tempat Lari", series.tl, "#1D63D8")}
        </div>

        {/* Dua Grafik Sejajar (Memakai Filter, Kembali ke Website) */}
        <div className="g2c gm">
          {smallChartCard("Memakai Filter", series.fl, "#1FA85A")}
          {smallChartCard("Kembali ke Website", series.kb, "#1FA85A")}
        </div>

        {/* Empat Kartu Angka Konten Tayang */}
        <div className="g4n gm">
          <div className="card h">
            <div className="mut sm" style={{ fontWeight: 600 }}>
              Event Tayang
            </div>
            <div className="big2">
              {events.filter((e) => e.status === "dipublikasikan").length}
            </div>
          </div>
          <div className="card h">
            <div className="mut sm" style={{ fontWeight: 600 }}>
              Komunitas Tayang
            </div>
            <div className="big2">
              {komunitas.filter((k) => k.status === "dipublikasikan").length}
            </div>
          </div>
          <div className="card h">
            <div className="mut sm" style={{ fontWeight: 600 }}>
              Tempat Lari Tayang
            </div>
            <div className="big2">
              {tempatLari.filter((l) => l.status === "dipublikasikan").length}
            </div>
          </div>
          <div className="card h">
            <div className="mut sm" style={{ fontWeight: 600 }}>
              Artikel Tayang
            </div>
            <div className="big2">
              {blogPosts.filter((b) => b.status === "dipublikasikan").length}
            </div>
          </div>
        </div>

        {/* Dua Kartu Angka Moderasi */}
        <div className="g2c gm">
          <div className="card h">
            <div className="mut sm" style={{ fontWeight: 600 }}>
              Pengajuan Baru
            </div>
            <div className="big2">{countMenungguReview}</div>
            {countMenungguReview > 0 ? (
              <a
                href="#pengajuan"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo("pengajuan");
                }}
                className="sm"
              >
                Lihat pengajuan
              </a>
            ) : (
              <div className="mut sm">Belum ada pengajuan baru</div>
            )}
          </div>
          <div className="card h">
            <div className="mut sm" style={{ fontWeight: 600 }}>
              Usulan Baru
            </div>
            <div className="big2">{countUsulanBaru}</div>
            <a
              href="#usulan"
              onClick={(e) => {
                e.preventDefault();
                navigateTo("usulan");
              }}
              className="sm"
            >
              Lihat usulan
            </a>
          </div>
        </div>

        <div className="hd" style={{ marginTop: "24px" }}>
          <h2>Pengajuan Terbaru</h2>
        </div>
        {recentSubmissions.length ? (
          <div className="card t">
            <table>
              <thead>
                <tr>
                  <th>Jenis</th>
                  <th>Judul atau nama</th>
                  <th>Pengaju</th>
                  <th>Dikirim</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {recentSubmissions.map((s) => (
                  <tr key={s.id}>
                    <td data-l="Jenis">
                      <span className="lb b">{getJenisLabel(s.jenis)}</span>
                    </td>
                    <td data-l="Judul atau nama">
                      {String(s.data.judul || s.data.nama || "-")}
                    </td>
                    <td data-l="Pengaju">
                      {s.pengaju_nama}
                      <br />
                      <span className="mut sm">{s.pengaju_email}</span>
                    </td>
                    <td data-l="Dikirim">{formatDate(s.dibuat_pada)}</td>
                    <td data-l="Aksi">
                      <button
                        type="button"
                        className="btn sc s"
                        onClick={() => navigateTo("pengajuan-buka", s.id)}
                      >
                        Buka
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="card">
            <div className="empty">Belum ada pengajuan baru</div>
          </div>
        )}
      </div>
    );
  };

  const renderHeaderAdmin = () => {
    const slides = headerSlidesMap[headerTab] || [];

    const updateSlide = (
      idx: number,
      patch: Partial<AdminHeaderSlideItem>
    ) => {
      setHeaderSlidesMap((prev) => {
        const list = [...(prev[headerTab] || [])];
        if (!list[idx]) return prev;
        list[idx] = { ...list[idx], ...patch };
        return { ...prev, [headerTab]: list };
      });
    };

    const moveSlide = (idx: number, dir: -1 | 1) => {
      setHeaderSlidesMap((prev) => {
        const list = [...(prev[headerTab] || [])];
        const target = idx + dir;
        if (target < 0 || target >= list.length) return prev;
        const temp = list[idx];
        list[idx] = list[target];
        list[target] = temp;
        return { ...prev, [headerTab]: list };
      });
    };

    const removeSlide = (idx: number) => {
      setHeaderSlidesMap((prev) => {
        const list = (prev[headerTab] || []).filter((_, i) => i !== idx);
        return { ...prev, [headerTab]: list };
      });
    };

    const addSlide = () => {
      setHeaderSlidesMap((prev) => {
        const list = [...(prev[headerTab] || [])];
        list.push({
          halaman: headerTab,
          urutan: list.length + 1,
          poster: "",
          judul: "",
          deskripsi: "",
          tombol_teks: "",
          tombol_tautan: "",
          latar_mode: "warna",
          latar_gambar: "",
        });
        return { ...prev, [headerTab]: list };
      });
    };

    const handleHeaderUpload = async (
      idx: number,
      field: "poster" | "latar_gambar",
      file: File
    ) => {
      if (!file) return;
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
        showToast("Gambar harus PNG, JPG, atau WEBP.");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        showToast("Ukuran gambar maksimal 5 MB.");
        return;
      }
      const res = await uploadMedia(file, "headers", currentUser.id);
      if (res.success && res.url) {
        updateSlide(
          idx,
          field === "latar_gambar"
            ? { latar_mode: "gambar", latar_gambar: res.url }
            : { poster: res.url }
        );
        showToast("Gambar berhasil diunggah.");
      } else {
        showToast(res.error || "Gagal mengunggah gambar ke storage.");
      }
    };

    const handleSaveHeader = () => {
      const pageLabel =
        HEADER_PAGES.find((p) => p.key === headerTab)?.label || headerTab;
      const list = headerSlidesMap[headerTab] || [];
      startTransition(async () => {
        const res = await saveAdminHeaderSlides(headerTab, list);
        if (res.success) {
          if (res.slides) {
            setHeaderSlidesMap((prev) => ({
              ...prev,
              [headerTab]: res.slides!,
            }));
          }
          showToast(`Header ${pageLabel} disimpan`);
        } else {
          showToast(res.error || "Gagal menyimpan header.");
        }
      });
    };

    return (
      <div>
        <p className="mut" style={{ maxWidth: "760px", marginBottom: "14px" }}>
          Atur header carousel tiap halaman publik secara terpisah. Header di
          halaman publik mengikuti perubahan setelah disimpan.
        </p>

        {/* Tab Halaman Publik */}
        <div className="chips">
          {HEADER_PAGES.map((p) => (
            <button
              key={p.key}
              type="button"
              className={`chip ${headerTab === p.key ? "on" : ""}`}
              onClick={() => setHeaderTab(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Daftar Slide Halaman Terpilih */}
        {slides.length > 0 ? (
          slides.map((x, i) => (
            <div
              key={x.id ?? `new-${i}`}
              className="card hds"
              style={{ marginBottom: "14px", maxWidth: "760px" }}
            >
              <div className="hd">
                <h3>Slide {i + 1}</h3>
                <div style={{ display: "flex", gap: "6px" }}>
                  <button
                    type="button"
                    className="chip"
                    disabled={i === 0}
                    aria-label="Naikkan urutan"
                    onClick={() => moveSlide(i, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="chip"
                    disabled={i === slides.length - 1}
                    aria-label="Turunkan urutan"
                    onClick={() => moveSlide(i, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="chip"
                    aria-label="Hapus slide"
                    onClick={() => removeSlide(i)}
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="fr fr-single">
                {/* Poster Sisi Kiri (opsional) */}
                <div className="fg">
                  <label>Poster sisi kiri (opsional)</label>
                  {isRealImageUrl(x.poster) ? (
                    <div className="pv">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={x.poster} alt={`Poster Slide ${i + 1}`} />
                      <div className="ac">
                        <label className="btn sc s" style={{ cursor: "pointer" }}>
                          Ganti
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            hidden
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleHeaderUpload(i, "poster", f);
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          className="btn rd s"
                          onClick={() => updateSlide(i, { poster: "" })}
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="up" style={{ display: "block" }}>
                      Unggah poster (PNG/JPG/WEBP, maks. 5 MB)
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleHeaderUpload(i, "poster", f);
                        }}
                      />
                    </label>
                  )}
                  <small className="mut">
                    Bila tidak diunggah, sisi kiri tidak ditampilkan.
                  </small>
                </div>

                {/* Judul */}
                <div className="fg">
                  <label>Judul</label>
                  <input
                    value={x.judul}
                    onChange={(e) => updateSlide(i, { judul: e.target.value })}
                  />
                </div>

                {/* Deskripsi */}
                <div className="fg">
                  <label>Deskripsi</label>
                  <textarea
                    rows={3}
                    value={x.deskripsi}
                    onChange={(e) =>
                      updateSlide(i, { deskripsi: e.target.value })
                    }
                  />
                </div>

                {/* Tulisan Tombol */}
                <div className="fg">
                  <label>Tulisan tombol</label>
                  <input
                    value={x.tombol_teks}
                    onChange={(e) =>
                      updateSlide(i, { tombol_teks: e.target.value })
                    }
                  />
                </div>

                {/* Tautan Tombol */}
                <div className="fg">
                  <label>Tautan tombol</label>
                  <input
                    value={x.tombol_tautan}
                    placeholder="Mis. /event atau https://..."
                    onChange={(e) =>
                      updateSlide(i, { tombol_tautan: e.target.value })
                    }
                  />
                </div>

                {/* Latar Header */}
                <div className="fg">
                  <label>Latar header</label>
                  <select
                    value={x.latar_mode === "gambar" ? "gambar" : "warna"}
                    onChange={(e) =>
                      updateSlide(i, {
                        latar_mode:
                          e.target.value === "gambar" ? "gambar" : "warna",
                      })
                    }
                  >
                    <option value="warna">Tetap pakai latar warna sekarang</option>
                    <option value="gambar">Unggah gambar sebagai latar</option>
                  </select>

                  {x.latar_mode === "gambar" && (
                    <div className="hdbgi" style={{ marginTop: "8px" }}>
                      {isRealImageUrl(x.latar_gambar) ? (
                        <div className="pv">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={x.latar_gambar}
                            alt={`Latar Slide ${i + 1}`}
                          />
                          <div className="ac">
                            <label
                              className="btn sc s"
                              style={{ cursor: "pointer" }}
                            >
                              Ganti
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                hidden
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f)
                                    void handleHeaderUpload(
                                      i,
                                      "latar_gambar",
                                      f
                                    );
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              className="btn rd s"
                              onClick={() =>
                                updateSlide(i, { latar_gambar: "" })
                              }
                            >
                              Hapus
                            </button>
                          </div>
                        </div>
                      ) : (
                        <label className="up" style={{ display: "block" }}>
                          Unggah gambar latar (PNG/JPG/WEBP, maks. 5 MB)
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            hidden
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f)
                                void handleHeaderUpload(i, "latar_gambar", f);
                            }}
                          />
                        </label>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))
        ) : (
          <div
            className="card"
            style={{ maxWidth: "760px", marginBottom: "14px" }}
          >
            <p className="mut" style={{ margin: 0 }}>
              Belum ada slide untuk halaman ini. Halaman publik memakai header
              bawaan.
            </p>
          </div>
        )}

        {/* Tombol Tambah Slide & Simpan */}
        <div className="fbar" style={{ maxWidth: "760px" }}>
          <button type="button" className="btn sc" onClick={addSlide}>
            + Tambah Slide
          </button>
          <button
            type="button"
            className="btn gr"
            disabled={isPending}
            onClick={handleSaveHeader}
          >
            {isPending ? "Menyimpan..." : "Simpan Header"}
          </button>
        </div>
      </div>
    );
  };

  const renderProfil = () => {
    return (
      <div>
        <div className="card" style={{ maxWidth: "640px" }}>
          <div
            style={{
              display: "flex",
              gap: "16px",
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            <span
              className="av"
              style={{
                width: "72px",
                height: "72px",
                fontSize: "28px",
                borderColor: "var(--ln)",
              }}
            >
              {currentUser.foto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={currentUser.foto}
                  alt={currentUser.nama}
                  referrerPolicy="no-referrer"
                />
              ) : (
                (currentUser.nama || "A").charAt(0).toUpperCase()
              )}
            </span>
            <div>
              <h2 style={{ fontSize: "22px" }}>{currentUser.nama}</h2>
              <div className="mut">{currentUser.email}</div>
              <span className="lb b" style={{ marginTop: "6px" }}>
                Admin
              </span>
            </div>
          </div>
          <p className="mut sm" style={{ margin: "16px 0" }}>
            Foto, nama, dan email dibaca dari akun Google dan tidak bisa diedit.
          </p>
          <button
            type="button"
            className="out"
            style={{ maxWidth: "200px" }}
            onClick={handleLogout}
          >
            <SvgIcon name="out" />
            Keluar
          </button>
        </div>

        <div className="hd" style={{ marginTop: "20px" }}>
          <h2>Akun admin Run Connect</h2>
        </div>
        <div className="card" style={{ maxWidth: "640px" }}>
          {adminList.map((adminEmail, i) => (
            <div
              key={adminEmail}
              className="row"
              style={{
                borderBottom: i === adminList.length - 1 ? 0 : "1px solid var(--ln)",
              }}
            >
              <b
                style={{
                  minWidth: 0,
                  flex: 1,
                  color: "var(--tx)",
                  fontWeight: 500,
                }}
              >
                {adminEmail}
              </b>
              {adminEmail.toLowerCase() === currentUser.email.toLowerCase() ? (
                <span className="lb g">Anda</span>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    );
  };

  // ---------------------------------------------------------------------------
  // 12. TAB USULAN & HALAMAN BUKA USULAN (Fase S7)
  // ---------------------------------------------------------------------------
  const getUsulanJenisLabel = (jenis: string) => {
    const map: Record<string, string> = {
      sarankan_perubahan: "Sarankan Perubahan",
      koreksi_data: "Koreksi Data",
      usulan_website: "Usulan Website",
    };
    return map[jenis] || jenis;
  };

  const findUsulanTarget = (
    u: AdminUsulanItem
  ): { tab: "event-form" | "komunitas-form" | "lokasi-form"; id: number } | null => {
    const rawObj = (u.objek_dimaksud || "").trim();
    if (!rawObj) return null;
    const cleanObj = rawObj
      .replace(/\s*\((Lokasi|Event|Komunitas)\)\s*$/i, "")
      .trim()
      .toLowerCase();
    if (!cleanObj) return null;

    if (u.jenis === "sarankan_perubahan" || /\(Lokasi\)/i.test(rawObj)) {
      const loc =
        tempatLari.find((l) => l.nama.toLowerCase() === cleanObj) ||
        tempatLari.find((l) => l.nama.toLowerCase().includes(cleanObj));
      if (loc) return { tab: "lokasi-form", id: loc.id };
    }

    if (/\(Event\)/i.test(rawObj)) {
      const ev =
        events.find((e) => e.judul.toLowerCase() === cleanObj) ||
        events.find((e) => e.judul.toLowerCase().includes(cleanObj));
      if (ev) return { tab: "event-form", id: ev.id };
    }

    if (/\(Komunitas\)/i.test(rawObj)) {
      const km =
        komunitas.find((k) => k.nama.toLowerCase() === cleanObj) ||
        komunitas.find((k) => k.nama.toLowerCase().includes(cleanObj));
      if (km) return { tab: "komunitas-form", id: km.id };
    }

    const ev = events.find((e) => e.judul.toLowerCase() === cleanObj);
    if (ev) return { tab: "event-form", id: ev.id };

    const km = komunitas.find((k) => k.nama.toLowerCase() === cleanObj);
    if (km) return { tab: "komunitas-form", id: km.id };

    const loc = tempatLari.find((l) => l.nama.toLowerCase() === cleanObj);
    if (loc) return { tab: "lokasi-form", id: loc.id };

    return null;
  };

  const renderUsulan = () => {
    const filteredUsulan = usulanList.filter((u) => {
      if (utab === "Semua") return true;
      if (utab === "Baru") return u.status === "baru";
      if (utab === "Selesai") return u.status === "selesai";
      return true;
    });

    const getCountForTab = (tab: string) => {
      if (tab === "Semua") return usulanList.length;
      if (tab === "Baru") return usulanList.filter((u) => u.status === "baru").length;
      if (tab === "Selesai") return usulanList.filter((u) => u.status === "selesai").length;
      return 0;
    };

    return (
      <div>
        <div className="chips">
          {["Semua", "Baru", "Selesai"].map((tab) => (
            <button
              key={tab}
              type="button"
              className={`chip ${utab === tab ? "on" : ""}`}
              onClick={() => setUtab(tab)}
            >
              {tab}
              <i>{getCountForTab(tab)}</i>
            </button>
          ))}
        </div>

        {filteredUsulan.length ? (
          <div className="card t">
            <table>
              <thead>
                <tr>
                  <th>Jenis</th>
                  <th>Objek yang dimaksud</th>
                  <th>Isi usulan</th>
                  <th>Pengaju</th>
                  <th>Tanggal</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsulan.map((u) => {
                  const isWeb = u.jenis === "usulan_website";
                  const objekText = isWeb || !u.objek_dimaksud ? "—" : u.objek_dimaksud;
                  const isiPreview =
                    u.isi.length > 48 ? `${u.isi.slice(0, 48)}…` : u.isi;

                  return (
                    <tr key={u.id}>
                      <td data-l="Jenis">
                        <span className="lb b">{getUsulanJenisLabel(u.jenis)}</span>
                      </td>
                      <td data-l="Objek yang dimaksud">{objekText}</td>
                      <td data-l="Isi usulan">{isiPreview}</td>
                      <td data-l="Pengaju">{u.pengaju_nama}</td>
                      <td data-l="Tanggal">{formatDate(u.dibuat_pada)}</td>
                      <td data-l="Status">{getStatusBadge(u.status)}</td>
                      <td data-l="Aksi">
                        <button
                          type="button"
                          className="btn sc s"
                          onClick={() => navigateTo("usulan-buka", u.id)}
                        >
                          Buka
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="card">
            <div className="empty">Belum ada data</div>
          </div>
        )}
      </div>
    );
  };

  const renderBukaUsulan = () => {
    const currentUsulan = usulanList.find((u) => u.id === selectedUsulanId);
    if (!currentUsulan) {
      return (
        <div className="card">
          <div className="empty">Belum ada data</div>
        </div>
      );
    }

    const isWeb = currentUsulan.jenis === "usulan_website";
    const title = isWeb
      ? currentUsulan.subjek || "Usulan Website"
      : currentUsulan.objek_dimaksud ||
        currentUsulan.subjek ||
        getUsulanJenisLabel(currentUsulan.jenis);
    const targetLink = isWeb ? null : findUsulanTarget(currentUsulan);

    const isTargetAdmin =
      currentUsulan.pengaju_is_admin ||
      adminList.some(
        (email) => email.toLowerCase() === currentUsulan.pengaju_email.toLowerCase()
      );
    const isTargetBlocked = blockedUsers.some(
      (b) =>
        (currentUsulan.pengaju_email &&
          b.email.toLowerCase() === currentUsulan.pengaju_email.toLowerCase()) ||
        (currentUsulan.pengaju_id && b.id === currentUsulan.pengaju_id)
    );

    const hasValidHttpsBukti =
      currentUsulan.bukti && /^https:\/\//i.test(currentUsulan.bukti.trim());

    return (
      <div>
        <div className="hd">
          <a
            href="#usulan"
            onClick={(e) => {
              e.preventDefault();
              navigateTo("usulan");
            }}
          >
            ← Kembali ke Usulan
          </a>
          {getStatusBadge(currentUsulan.status)}
        </div>

        <div className="card">
          <span className="lb b">{getUsulanJenisLabel(currentUsulan.jenis)}</span>
          <h2 style={{ fontSize: "20px", margin: "8px 0" }}>{title}</h2>

          {isWeb && (
            <div className="row">
              <b>Subjek</b>
              <span>{currentUsulan.subjek || "—"}</span>
            </div>
          )}

          {!isWeb && currentUsulan.bagian && currentUsulan.bagian.length > 0 && (
            <div className="row">
              <b>Bagian</b>
              <span>{currentUsulan.bagian.join(", ")}</span>
            </div>
          )}

          <div className="row">
            <b>Isi usulan</b>
            <span style={{ whiteSpace: "pre-line" }}>{currentUsulan.isi}</span>
          </div>

          {currentUsulan.bukti && (
            <div className="row">
              <b>Bukti</b>
              <span>
                {hasValidHttpsBukti ? (
                  <a
                    href={currentUsulan.bukti.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {currentUsulan.bukti.trim()}
                  </a>
                ) : (
                  currentUsulan.bukti
                )}
              </span>
            </div>
          )}

          <div className="row">
            <b>Pengusul</b>
            <span>
              {currentUsulan.pengaju_nama}
              {currentUsulan.pengaju_email ? ` (${currentUsulan.pengaju_email})` : ""}
            </span>
          </div>

          <div className="row" style={isWeb ? { border: 0 } : undefined}>
            <b>Tanggal</b>
            <span>{formatDate(currentUsulan.dibuat_pada)}</span>
          </div>

          {!isWeb && (
            <div className="row" style={{ border: 0 }}>
              <b>Data yang dimaksud</b>
              <span>
                {targetLink ? (
                  <a
                    href={`#${targetLink.tab}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo(targetLink.tab, targetLink.id);
                    }}
                  >
                    Buka data di dashboard
                  </a>
                ) : currentUsulan.jenis === "sarankan_perubahan" ? (
                  <a
                    href="#lokasi"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo("lokasi");
                    }}
                  >
                    Buka daftar Lokasi Lari di dashboard
                  </a>
                ) : (
                  <a
                    href="#pengajuan"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo("pengajuan");
                    }}
                  >
                    Lihat data di dashboard
                  </a>
                )}
              </span>
            </div>
          )}

          <div className="fbar">
            {currentUsulan.status === "baru" ? (
              <button
                type="button"
                className="btn gr"
                disabled={isPending}
                onClick={() => handleTandaiSelesaiUsulan(currentUsulan.id)}
              >
                Tandai Selesai
              </button>
            ) : (
              <button
                type="button"
                className="btn rd"
                disabled={isPending}
                onClick={() => openDeleteModal("usulan", currentUsulan.id, title)}
              >
                Hapus
              </button>
            )}

            {isTargetAdmin ? (
              <span className="mut sm" style={{ alignSelf: "center" }}>
                Akun admin tidak bisa diblokir.
              </span>
            ) : isTargetBlocked ? (
              <span className="lb x2" style={{ alignSelf: "center" }}>
                Akun sudah diblokir
              </span>
            ) : currentUsulan.pengaju_id || currentUsulan.pengaju_email ? (
              <button
                type="button"
                className="btn rd"
                disabled={isPending}
                onClick={() => {
                  setModalData({
                    targetName: currentUsulan.pengaju_nama,
                    targetEmail: currentUsulan.pengaju_email,
                    targetId: currentUsulan.pengaju_id || undefined,
                  });
                  setModalType("blokir");
                }}
              >
                Blokir Akun Pengusul
              </button>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="admin-body">
      {/* Sidebar Desktop & Mobile Slide-over */}
      <aside className={`side ${sideOpen ? "open" : ""}`} aria-label="Menu admin">
        <div className="brand">
          <Image
            src="/brand/run-connect-logo.svg"
            alt="Run Connect"
            width={40}
            height={40}
            priority
          />
          <div>
            <b>Run Connect</b>
            <small>{currentUser.email}</small>
          </div>
        </div>

        <nav className="admin-menu">
          {MENU_ITEMS.map((item) => {
            const isItemOn =
              activeTab === item.id ||
              (item.id === "pengajuan" && activeTab === "pengajuan-buka") ||
              (item.id === "usulan" && activeTab === "usulan-buka") ||
              (item.id === "event" && activeTab === "event-form") ||
              (item.id === "komunitas" && activeTab === "komunitas-form") ||
              (item.id === "lokasi" && activeTab === "lokasi-form") ||
              (item.id === "blog" && activeTab === "blog-form");

            const badgeCount =
              item.id === "pengajuan"
                ? countMenungguReview
                : item.id === "usulan"
                ? countUsulanBaru
                : 0;

            return (
              <button
                key={item.id}
                type="button"
                className={isItemOn ? "on" : ""}
                onClick={() => navigateTo(item.id)}
              >
                <SvgIcon name={item.icon} />
                <span>{item.label}</span>
                {badgeCount > 0 && <span className="bd">{badgeCount}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sf">
          <Link href="/" target="_blank" rel="noopener">
            <SvgIcon name="ext" />
            <span>Lihat Website</span>
          </Link>
          <button type="button" className="out" onClick={handleLogout}>
            <SvgIcon name="out" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Overlay Backdrop Mobile */}
      <div
        id="ov"
        className={sideOpen ? "open" : ""}
        onClick={() => setSideOpen(false)}
      />

      {/* Main Content Area */}
      <div className="main">
        {/* Mobile Topbar */}
        <div className="mtop">
          <button
            type="button"
            aria-label="Buka menu"
            onClick={() => setSideOpen(true)}
          >
            <svg
              className="i"
              viewBox="0 0 24 24"
              style={{ width: "24px", height: "24px" }}
            >
              <path d="M3 6h18M3 12h18M3 18h18" />
            </svg>
          </button>
          <Image
            src="/brand/run-connect-logo.svg"
            alt="Run Connect"
            width={34}
            height={34}
            className="l"
            priority
          />
          <button
            type="button"
            className="av"
            aria-label="Profil admin"
            style={{ color: "#fff", border: 0, padding: 0 }}
            onClick={() => navigateTo("profil")}
          >
            {currentUser.foto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={currentUser.foto}
                alt={currentUser.nama}
                referrerPolicy="no-referrer"
              />
            ) : (
              (currentUser.nama || "A").charAt(0).toUpperCase()
            )}
          </button>
        </div>

        {/* Desktop Topbar */}
        <div className="tb">
          <h1>{TITLES[activeTab] || "Admin"}</h1>
          <button
            type="button"
            className="u"
            onClick={() => navigateTo("profil")}
            style={{ background: "none", border: 0, cursor: "pointer" }}
          >
            <span>{currentUser.nama}</span>
            <span className="av">
              {currentUser.foto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={currentUser.foto}
                  alt={currentUser.nama}
                  referrerPolicy="no-referrer"
                />
              ) : (
                (currentUser.nama || "A").charAt(0).toUpperCase()
              )}
            </span>
          </button>
        </div>

        {/* Content Container */}
        <div className="ct">
          <h1 className="pt">{TITLES[activeTab] || "Admin"}</h1>

          {activeTab === "ringkasan" && renderRingkasan()}
          {activeTab === "pengajuan" && renderPengajuan()}
          {activeTab === "pengajuan-buka" && renderBukaPengajuan()}
          {activeTab === "event" && renderEventList()}
          {activeTab === "event-form" && renderEventForm()}
          {activeTab === "komunitas" && renderKomunitasList()}
          {activeTab === "komunitas-form" && renderKomunitasForm()}
          {activeTab === "lokasi" && renderLokasiList()}
          {activeTab === "lokasi-form" && renderLokasiForm()}
          {activeTab === "blog" && renderBlogList()}
          {activeTab === "blog-form" && renderBlogForm()}
          {activeTab === "header" && renderHeaderAdmin()}
          {activeTab === "usulan" && renderUsulan()}
          {activeTab === "usulan-buka" && renderBukaUsulan()}
          {activeTab === "profil" && renderProfil()}
        </div>
      </div>

      {/* MODAL TOLAK PENGAJUAN */}
      <div id="md" className={modalType === "tolak" ? "open" : ""}>
        <div className="mbx" role="dialog" aria-modal="true">
          <h3>Tolak pengajuan</h3>
          <p className="mut" style={{ margin: "6px 0 12px" }}>
            Alasan wajib diisi dan akan tampil di Submission pengguna.
          </p>
          <textarea
            rows={3}
            placeholder="Tulis alasan penolakan"
            value={alasanPenolakan}
            onChange={(e) => {
              setAlasanPenolakan(e.target.value);
              if (e.target.value.trim()) setAlasanError(false);
            }}
          />
          {alasanError && (
            <div className="err" style={{ display: "block" }}>
              Alasan wajib diisi.
            </div>
          )}
          <div className="fbar">
            <button
              type="button"
              className="btn sc"
              onClick={() => setModalType("none")}
            >
              Batal
            </button>
            <button
              type="button"
              className="btn rd"
              disabled={isPending}
              onClick={handleConfirmTolak}
            >
              Tolak
            </button>
          </div>
        </div>
      </div>

      {/* MODAL BLOKIR AKUN */}
      <div id="md" className={modalType === "blokir" ? "open" : ""}>
        <div className="mbx" role="dialog" aria-modal="true">
          <h3>Blokir akun?</h3>
          <p className="mut" style={{ margin: "6px 0 12px" }}>
            Akun ini tidak bisa login lagi. Jika sedang login, sesinya diakhiri.
            Pengajuan lamanya yang masih Menunggu review tetap ada.
          </p>
          <div className="row">
            <b style={{ minWidth: "70px" }}>Nama</b>
            <span>{modalData.targetName || "-"}</span>
          </div>
          <div className="row" style={{ border: 0 }}>
            <b style={{ minWidth: "70px" }}>Email</b>
            <span>{modalData.targetEmail || "-"}</span>
          </div>
          <div className="fbar">
            <button
              type="button"
              className="btn sc"
              onClick={() => setModalType("none")}
            >
              Batal
            </button>
            <button
              type="button"
              className="btn rd"
              disabled={isPending}
              onClick={handleConfirmBlokir}
            >
              Blokir
            </button>
          </div>
        </div>
      </div>

      {/* MODAL HAPUS DATA */}
      <div id="md" className={modalType === "hapus" ? "open" : ""}>
        <div className="mbx" role="dialog" aria-modal="true">
          <h3>Hapus data?</h3>
          <p className="mut" style={{ margin: "6px 0 12px" }}>
            Data yang dihapus tidak bisa dikembalikan.
          </p>
          {modalData.targetTitle && (
            <p style={{ margin: "0 0 14px", fontWeight: 600 }}>
              &ldquo;{modalData.targetTitle}&rdquo;
            </p>
          )}
          <div className="fbar">
            <button
              type="button"
              className="btn sc"
              onClick={() => setModalType("none")}
            >
              Batal
            </button>
            <button
              type="button"
              className="btn rd"
              disabled={isPending}
              onClick={handleConfirmDelete}
            >
              Hapus
            </button>
          </div>
        </div>
      </div>

      {/* TOAST NOTIFIKASI */}
      {toastMsg && <div className="toast">{toastMsg}</div>}
    </div>
  );
}
