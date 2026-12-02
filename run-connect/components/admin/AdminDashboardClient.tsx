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
  AnalyticsMetricBucket,
} from "@/lib/supabase/admin-queries";
import RingkasanChart from "@/components/admin/RingkasanChart";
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
  changeContentStatus,
  deleteAdminContent,
  markUsulanSelesai,
  deleteRejectedSubmission,
} from "@/lib/actions/admin";
import { uploadMedia } from "@/lib/supabase/storage";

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

// Helper ekstraksi tanggal (YYYY-MM-DD) dan jam (HH:mm) zona Asia/Jakarta (WIB) untuk input form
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

function getWibTimeVal(val: unknown, explicitJam?: unknown): string {
  if (explicitJam && String(explicitJam).trim()) {
    return String(explicitJam).trim().slice(0, 5);
  }
  if (!val) return "";
  const s = String(val).trim();
  if (!s.includes("T")) return "";
  const d = new Date(s);
  if (isNaN(d.getTime())) return "";
  // Jika tepat 00:00:00 UTC (bawaan data lama yang hanya menyimpan tanggal), biarkan kosong
  if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) {
    return "";
  }
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
}

function mergeWibDateTime(dateStr: string, timeStr: string): string {
  if (!dateStr) return "";
  if (!timeStr) return dateStr;
  return `${dateStr}T${timeStr}:00+07:00`;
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

const AREA_LIST = [
  "Surabaya Pusat",
  "Surabaya Barat",
  "Surabaya Timur",
  "Surabaya Utara",
  "Surabaya Selatan",
  "Kampus ITS",
];

const JENIS_EVENT_LIST = [
  "Fun Run",
  "Marathon",
  "Half Marathon",
  "Trail Run",
  "Ultra Marathon",
];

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
  { id: "profil", label: "Profil", icon: "user" },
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
  const [komunitas, setKomunitas] = useState<AdminKomunitasItem[]>(
    initialData.komunitas || []
  );
  const [tempatLari, setTempatLari] = useState<AdminTempatLariItem[]>(
    initialData.tempatLari || []
  );
  const [blogPosts, setBlogPosts] = useState<AdminBlogPostItem[]>(
    initialData.blogPosts || []
  );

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
        setEditFormData({ ...sub.data });
      }
      window.location.hash = "pengajuan-buka";
      setActiveTab("pengajuan-buka");
    } else if (tab === "usulan-buka" && targetId != null) {
      setSelectedUsulanId(targetId);
      window.location.hash = "usulan-buka";
      setActiveTab("usulan-buka");
    } else if (tab === "event-form") {
      setEditingId(targetId ?? null);
      if (targetId) {
        const item = events.find((e) => e.id === targetId);
        setEditFormData(item ? { ...item } : { status: "dipublikasikan" });
      } else {
        setEditFormData({
          status: "dipublikasikan",
          jenis: "Fun Run",
          area: "Surabaya Timur",
          biaya: {},
          benefit: [],
        });
      }
      window.location.hash = "event-form";
      setActiveTab("event-form");
    } else if (tab === "komunitas-form") {
      setEditingId(targetId ?? null);
      if (targetId) {
        const item = komunitas.find((k) => k.id === targetId);
        setEditFormData(item ? { ...item } : { status: "dipublikasikan" });
      } else {
        setEditFormData({
          status: "dipublikasikan",
          area: "Surabaya Timur",
          keanggotaan: "umum",
          jumlah_anggota: 0,
        });
      }
      window.location.hash = "komunitas-form";
      setActiveTab("komunitas-form");
    } else if (tab === "lokasi-form") {
      setEditingId(targetId ?? null);
      if (targetId) {
        const item = tempatLari.find((l) => l.id === targetId);
        setEditFormData(item ? { ...item } : { status: "dipublikasikan" });
      } else {
        setEditFormData({
          status: "dipublikasikan",
          area: "Surabaya Pusat",
          keramaian: "sedang",
          parkir_tipe: "Gratis",
          fasilitas: [],
          lat: -7.2756,
          lng: 112.7378,
        });
      }
      window.location.hash = "lokasi-form";
      setActiveTab("lokasi-form");
    } else if (tab === "blog-form") {
      setEditingId(targetId ?? null);
      if (targetId) {
        const item = blogPosts.find((b) => b.id === targetId);
        setEditFormData(item ? { ...item } : { status: "dipublikasikan" });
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
        navigateTo("event");
      } else {
        showToast(res.error || "Gagal menyimpan event");
      }
    });
  }

  async function handleSaveKomunitas() {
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

  // Helper render tombol aksi baris tabel (Edit, Arsipkan/Pulihkan, Hapus)
  const renderRowActions = (
    table: "events" | "komunitas" | "tempat_lari" | "blog_posts",
    id: number,
    status: string,
    title: string
  ) => {
    const s = String(status || "").toLowerCase().replace(" ", "_");
    const isPub = s === "dipublikasikan";
    const isArs = s === "diarsipkan";

    return (
      <div className="ac">
        <button
          type="button"
          className="btn sc s"
          onClick={() => {
            if (table === "events") navigateTo("event-form", id);
            else if (table === "komunitas") navigateTo("komunitas-form", id);
            else if (table === "tempat_lari") navigateTo("lokasi-form", id);
            else if (table === "blog_posts") navigateTo("blog-form", id);
          }}
        >
          Edit
        </button>
        {isPub && (
          <button
            type="button"
            className="btn sc s"
            disabled={isPending}
            onClick={() => handleArsip(table, id)}
          >
            Arsipkan
          </button>
        )}
        {isArs && (
          <button
            type="button"
            className="btn gr s"
            disabled={isPending}
            onClick={() => handlePulih(table, id)}
          >
            Pulihkan
          </button>
        )}
        <button
          type="button"
          className="btn rd s"
          disabled={isPending}
          onClick={() => openDeleteModal(table, id, title)}
        >
          Hapus
        </button>
      </div>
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
            <table>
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
                        {ev.poster ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={ev.poster} alt={ev.judul} />
                        ) : null}
                      </div>
                    </td>
                    <td data-l="Judul">{ev.judul}</td>
                    <td data-l="Tanggal mulai">{formatDate(ev.tgl_mulai)}</td>
                    <td data-l="Area">{ev.area}</td>
                    <td data-l="Status">{getStatusBadge(ev.status)}</td>
                    <td data-l="Aksi">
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

  // ---------------------------------------------------------------------------
  // 2. HALAMAN FORM EVENT (Tambah / Edit)
  // ---------------------------------------------------------------------------
  const renderEventForm = () => {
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
          <div className="fr">
            <div className="fg">
              <label>Judul Event</label>
              <input
                value={editFormData.judul || ""}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, judul: e.target.value })
                }
              />
            </div>
            <div className="fg w">
              <label>Deskripsi Event</label>
              <textarea
                rows={3}
                value={editFormData.deskripsi || ""}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, deskripsi: e.target.value })
                }
              />
            </div>
            <div className="fg">
              <label>Nama Organizer</label>
              <input
                value={editFormData.organizer || ""}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, organizer: e.target.value })
                }
              />
            </div>
            <div className="fg">
              <label>Gambar Poster</label>
              {editFormData.poster ? (
                <div className="pv">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={editFormData.poster} alt="Poster" />
                  <div className="ac">
                    <label className="btn sc s" style={{ cursor: "pointer" }}>
                      Ganti
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={(e) =>
                          e.target.files?.[0] &&
                          handleImageUpload("poster", e.target.files[0])
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="btn rd s"
                      onClick={() => setEditFormData({ ...editFormData, poster: "" })}
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ) : (
                <label className="up" style={{ display: "block" }}>
                  PNG/JPG/WEBP maks. 5 MB, rasio 4:5
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={(e) =>
                      e.target.files?.[0] &&
                      handleImageUpload("poster", e.target.files[0])
                    }
                  />
                </label>
              )}
            </div>
            <div className="fg">
              <label>WhatsApp (link)</label>
              <input
                value={editFormData.kontak_whatsapp || editFormData.wa || ""}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    kontak_whatsapp: e.target.value,
                    wa: e.target.value,
                  })
                }
              />
            </div>
            <div className="fg">
              <label>Instagram (link)</label>
              <input
                value={editFormData.kontak_instagram || editFormData.ig || ""}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    kontak_instagram: e.target.value,
                    ig: e.target.value,
                  })
                }
              />
            </div>
            <div className="fg">
              <label>Tanggal Pembukaan Pendaftaran</label>
              <input
                type="date"
                value={editFormData.tgl_buka_daftar || editFormData.tgl_buka || ""}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    tgl_buka_daftar: e.target.value,
                    tgl_buka: e.target.value,
                  })
                }
              />
            </div>
            <div className="fg">
              <label>Tanggal Penutupan Pendaftaran</label>
              <input
                type="date"
                value={editFormData.tgl_tutup_daftar || editFormData.tgl_tutup || ""}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    tgl_tutup_daftar: e.target.value,
                    tgl_tutup: e.target.value,
                  })
                }
              />
            </div>
            <div className="fg">
              <label>Tanggal &amp; Jam Mulai Event *</label>
              <div className="two">
                <input
                  type="date"
                  value={getWibDateVal(editFormData.tgl_mulai)}
                  onChange={(e) => {
                    const jam = getWibTimeVal(editFormData.tgl_mulai, editFormData.jam_mulai);
                    setEditFormData({
                      ...editFormData,
                      tgl_mulai: mergeWibDateTime(e.target.value, jam),
                      jam_mulai: jam,
                    });
                  }}
                />
                <input
                  type="time"
                  aria-label="Jam Mulai Event (WIB)"
                  value={getWibTimeVal(editFormData.tgl_mulai, editFormData.jam_mulai)}
                  onChange={(e) => {
                    const tgl = getWibDateVal(editFormData.tgl_mulai);
                    setEditFormData({
                      ...editFormData,
                      jam_mulai: e.target.value,
                      tgl_mulai: mergeWibDateTime(tgl, e.target.value),
                    });
                  }}
                />
              </div>
            </div>
            <div className="fg">
              <label>Tanggal &amp; Jam Selesai Event *</label>
              <div className="two">
                <input
                  type="date"
                  value={getWibDateVal(editFormData.tgl_selesai)}
                  onChange={(e) => {
                    const jam = getWibTimeVal(editFormData.tgl_selesai, editFormData.jam_selesai);
                    setEditFormData({
                      ...editFormData,
                      tgl_selesai: mergeWibDateTime(e.target.value, jam),
                      jam_selesai: jam,
                    });
                  }}
                />
                <input
                  type="time"
                  aria-label="Jam Selesai Event (WIB)"
                  value={getWibTimeVal(editFormData.tgl_selesai, editFormData.jam_selesai)}
                  onChange={(e) => {
                    const tgl = getWibDateVal(editFormData.tgl_selesai);
                    setEditFormData({
                      ...editFormData,
                      jam_selesai: e.target.value,
                      tgl_selesai: mergeWibDateTime(tgl, e.target.value),
                    });
                  }}
                />
              </div>
            </div>
            <div className="fg">
              <label>Alamat Lengkap</label>
              <input
                value={editFormData.alamat || ""}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, alamat: e.target.value })
                }
              />
            </div>
            <div className="fg">
              <label>Link Google Maps</label>
              <input
                value={editFormData.link_maps || editFormData.maps || ""}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    link_maps: e.target.value,
                    maps: e.target.value,
                  })
                }
              />
            </div>
            <div className="fg">
              <label>Area</label>
              <select
                value={editFormData.area || ""}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, area: e.target.value })
                }
              >
                <option value="">Pilih…</option>
                {AREA_LIST.map((ar) => (
                  <option key={ar} value={ar}>
                    {ar}
                  </option>
                ))}
              </select>
            </div>
            <div className="fg">
              <label>Wilayah</label>
              <div className="two">
                <input
                  placeholder="Kecamatan"
                  value={editFormData.kecamatan || editFormData.kec || ""}
                  onChange={(e) =>
                    setEditFormData({
                      ...editFormData,
                      kecamatan: e.target.value,
                      kec: e.target.value,
                    })
                  }
                />
                <input
                  placeholder="Kabupaten/Kota"
                  value={editFormData.kabupaten || editFormData.kab || "Kota Surabaya"}
                  onChange={(e) =>
                    setEditFormData({
                      ...editFormData,
                      kabupaten: e.target.value,
                      kab: e.target.value,
                    })
                  }
                />
              </div>
            </div>
            <div className="fg">
              <label>Jenis Event</label>
              <select
                value={editFormData.jenis_event || editFormData.jenis || "Fun Run"}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    jenis_event: e.target.value,
                    jenis: e.target.value,
                  })
                }
              >
                {JENIS_EVENT_LIST.map((je) => (
                  <option key={je} value={je}>
                    {je}
                  </option>
                ))}
              </select>
            </div>
            <div className="fg">
              <label>Status</label>
              <select
                value={
                  editFormData.status === "menunggu_review"
                    ? "Menunggu review"
                    : editFormData.status === "diarsipkan"
                    ? "Diarsipkan"
                    : editFormData.status === "ditolak"
                    ? "Ditolak"
                    : "Dipublikasikan"
                }
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    status: e.target.value.toLowerCase().replace(" ", "_"),
                  })
                }
              >
                <option value="Dipublikasikan">Dipublikasikan</option>
                <option value="Menunggu review">Menunggu review</option>
                <option value="Diarsipkan">Diarsipkan</option>
                <option value="Ditolak">Ditolak</option>
              </select>
            </div>
            <div className="fg w">
              <label>Kategori Jarak</label>
              <div className="chips" style={{ margin: 0 }}>
                {["5K", "10K", "21K", "42K"].map((cat) => {
                  const selectedCats: string[] = Array.isArray(editFormData.kategori_jarak)
                    ? editFormData.kategori_jarak
                    : Array.isArray(editFormData.kategori)
                    ? editFormData.kategori
                    : [];
                  const isSelected = selectedCats.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      className={`chip ${isSelected ? "on" : ""}`}
                      onClick={() => {
                        const next = isSelected
                          ? selectedCats.filter((c) => c !== cat)
                          : [...selectedCats, cat];
                        setEditFormData({
                          ...editFormData,
                          kategori_jarak: next,
                          kategori: next,
                        });
                      }}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="fg w">
              <label>Biaya Registrasi (Rp)</label>
              <div className="two">
                {["5K", "10K", "21K", "42K"].map((cat) => {
                  const biayaObj =
                    typeof editFormData.biaya === "object" && editFormData.biaya !== null
                      ? editFormData.biaya
                      : {};
                  const val =
                    biayaObj[cat] != null
                      ? biayaObj[cat]
                      : Array.isArray(editFormData.biaya)
                      ? editFormData.biaya.find((b: { kategori: string; nominal: number }) => b.kategori === cat)?.nominal || ""
                      : "";
                  return (
                    <div key={cat} className="fx" style={{ marginBottom: "6px" }}>
                      <label style={{ minWidth: "44px" }}>{cat}</label>
                      <input
                        type="number"
                        min="0"
                        placeholder="Rp (isi 0 jika gratis)"
                        value={val}
                        onChange={(e) => {
                          const nextBiaya = { ...biayaObj, [cat]: Number(e.target.value) || 0 };
                          setEditFormData({ ...editFormData, biaya: nextBiaya });
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="fg w">
              <label>Fasilitas dan Benefit</label>
              <div style={{ display: "flex", gap: "8px", marginBottom: "8px" }}>
                <input
                  id="inp-ev-benefit"
                  placeholder="Mis. Medali finisher, Jersey, Snack"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const val = (e.currentTarget.value || "").trim();
                      if (val) {
                        const cur = Array.isArray(editFormData.benefit) ? editFormData.benefit : [];
                        setEditFormData({ ...editFormData, benefit: [...cur, val] });
                        e.currentTarget.value = "";
                      }
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn s"
                  onClick={() => {
                    const inp = document.getElementById("inp-ev-benefit") as HTMLInputElement;
                    if (inp && inp.value.trim()) {
                      const cur = Array.isArray(editFormData.benefit) ? editFormData.benefit : [];
                      setEditFormData({ ...editFormData, benefit: [...cur, inp.value.trim()] });
                      inp.value = "";
                    }
                  }}
                >
                  Tambah
                </button>
              </div>
              <ul className="bl">
                {(Array.isArray(editFormData.benefit) ? editFormData.benefit : []).map(
                  (item: string, idx: number) => (
                    <li key={idx}>
                      <span>{item}</span>
                      <button
                        type="button"
                        aria-label="Hapus"
                        onClick={() => {
                          const cur = Array.isArray(editFormData.benefit) ? editFormData.benefit : [];
                          setEditFormData({
                            ...editFormData,
                            benefit: cur.filter((_: string, i: number) => i !== idx),
                          });
                        }}
                      >
                        ✕
                      </button>
                    </li>
                  )
                )}
              </ul>
            </div>
            <div className="fg">
              <label>Link Pendaftaran</label>
              <input
                value={editFormData.link_daftar || editFormData.daftar || ""}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    link_daftar: e.target.value,
                    daftar: e.target.value,
                  })
                }
              />
            </div>
            <div className="fg">
              <label>Link Guidebook (opsional)</label>
              <input
                value={editFormData.link_guidebook || editFormData.guidebook || ""}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    link_guidebook: e.target.value,
                    guidebook: e.target.value,
                  })
                }
              />
            </div>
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
            <table>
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
                        {km.foto ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={km.foto} alt={km.nama} />
                        ) : null}
                      </div>
                    </td>
                    <td data-l="Nama">{km.nama}</td>
                    <td data-l="Area">{km.area}</td>
                    <td data-l="Jumlah anggota">{km.jumlah_anggota}</td>
                    <td data-l="Status">{getStatusBadge(km.status)}</td>
                    <td data-l="Aksi">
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

  // ---------------------------------------------------------------------------
  // 4. HALAMAN FORM KOMUNITAS (Tambah / Edit)
  // ---------------------------------------------------------------------------
  const renderKomunitasForm = () => {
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
          <div className="fr">
            <div className="fg">
              <label>Nama Komunitas</label>
              <input
                value={editFormData.nama || ""}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, nama: e.target.value })
                }
              />
            </div>
            <div className="fg w">
              <label>Deskripsi</label>
              <textarea
                rows={3}
                value={editFormData.deskripsi || ""}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, deskripsi: e.target.value })
                }
              />
            </div>
            <div className="fg">
              <label>Foto Komunitas (foto bersama)</label>
              {editFormData.foto ? (
                <div className="pv">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={editFormData.foto} alt="Foto Komunitas" />
                  <div className="ac">
                    <label className="btn sc s" style={{ cursor: "pointer" }}>
                      Ganti
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={(e) =>
                          e.target.files?.[0] &&
                          handleImageUpload("foto", e.target.files[0])
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="btn rd s"
                      onClick={() => setEditFormData({ ...editFormData, foto: "" })}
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
                      handleImageUpload("foto", e.target.files[0])
                    }
                  />
                </label>
              )}
            </div>
            <div className="fg">
              <label>Logo Komunitas</label>
              {editFormData.logo ? (
                <div className="pv">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={editFormData.logo} alt="Logo" />
                  <div className="ac">
                    <label className="btn sc s" style={{ cursor: "pointer" }}>
                      Ganti
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={(e) =>
                          e.target.files?.[0] &&
                          handleImageUpload("logo", e.target.files[0])
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="btn rd s"
                      onClick={() => setEditFormData({ ...editFormData, logo: "" })}
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ) : (
                <label className="up" style={{ display: "block" }}>
                  Unggah logo komunitas (PNG/JPG/WEBP maks. 5 MB)
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={(e) =>
                      e.target.files?.[0] &&
                      handleImageUpload("logo", e.target.files[0])
                    }
                  />
                </label>
              )}
            </div>
            <div className="fg">
              <label>Area</label>
              <select
                value={editFormData.area || ""}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, area: e.target.value })
                }
              >
                <option value="">Pilih…</option>
                {AREA_LIST.map((ar) => (
                  <option key={ar} value={ar}>
                    {ar}
                  </option>
                ))}
              </select>
            </div>
            <div className="fg">
              <label>Wilayah</label>
              <div className="two">
                <input
                  placeholder="Kecamatan"
                  value={editFormData.kecamatan || editFormData.kec || ""}
                  onChange={(e) =>
                    setEditFormData({
                      ...editFormData,
                      kecamatan: e.target.value,
                      kec: e.target.value,
                    })
                  }
                />
                <input
                  placeholder="Kabupaten/Kota"
                  value={editFormData.kabupaten || editFormData.kab || "Kota Surabaya"}
                  onChange={(e) =>
                    setEditFormData({
                      ...editFormData,
                      kabupaten: e.target.value,
                      kab: e.target.value,
                    })
                  }
                />
              </div>
            </div>
            <div className="fg">
              <label>Jumlah Anggota</label>
              <input
                type="number"
                min="0"
                value={editFormData.jumlah_anggota || editFormData.anggota || ""}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    jumlah_anggota: e.target.value,
                    anggota: e.target.value,
                  })
                }
              />
            </div>
            <div className="fg">
              <label>Status</label>
              <select
                value={
                  editFormData.status === "menunggu_review"
                    ? "Menunggu review"
                    : editFormData.status === "diarsipkan"
                    ? "Diarsipkan"
                    : editFormData.status === "ditolak"
                    ? "Ditolak"
                    : "Dipublikasikan"
                }
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    status: e.target.value.toLowerCase().replace(" ", "_"),
                  })
                }
              >
                <option value="Dipublikasikan">Dipublikasikan</option>
                <option value="Menunggu review">Menunggu review</option>
                <option value="Diarsipkan">Diarsipkan</option>
                <option value="Ditolak">Ditolak</option>
              </select>
            </div>
            <div className="fg">
              <label>Keanggotaan</label>
              <select
                value={
                  editFormData.keanggotaan === "khusus" ||
                  editFormData.keanggotaan === "Khusus"
                    ? "Khusus"
                    : "Terbuka untuk umum"
                }
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    keanggotaan: e.target.value === "Khusus" ? "khusus" : "umum",
                  })
                }
              >
                <option value="Terbuka untuk umum">Terbuka untuk umum</option>
                <option value="Khusus">Khusus</option>
              </select>
              {(editFormData.keanggotaan === "khusus" ||
                editFormData.keanggotaan === "Khusus") && (
                <input
                  style={{ marginTop: "8px" }}
                  placeholder="Penjelasan bila Khusus"
                  value={editFormData.keanggotaan_ket || editFormData.ket || ""}
                  onChange={(e) =>
                    setEditFormData({
                      ...editFormData,
                      keanggotaan_ket: e.target.value,
                      ket: e.target.value,
                    })
                  }
                />
              )}
            </div>
            <div className="fg">
              <label>Jadwal: Hari (dari – sampai)</label>
              <div className="two">
                <input
                  placeholder="Hari mulai (mis. Sabtu)"
                  value={editFormData.hari1 || ""}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, hari1: e.target.value })
                  }
                />
                <input
                  placeholder="Hari selesai (opsional)"
                  value={editFormData.hari2 || ""}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, hari2: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="fg">
              <label>Jadwal: Jam (mulai – selesai)</label>
              <div className="two">
                <input
                  type="time"
                  value={editFormData.jam1 || "05:30"}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, jam1: e.target.value })
                  }
                />
                <input
                  type="time"
                  value={editFormData.jam2 || "07:00"}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, jam2: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="fg">
              <label>Jadwal: Jarak (km)</label>
              <input
                placeholder="Mis. 5"
                value={editFormData.jarak || ""}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, jarak: e.target.value })
                }
              />
            </div>
            <div className="fg">
              <label>Jadwal: Target Pace</label>
              <input
                placeholder="Mis. 6:30/km atau Fleksibel"
                value={editFormData.pace || ""}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, pace: e.target.value })
                }
              />
            </div>
            <div className="fg">
              <label>Lokasi Kumpul: Alamat Lengkap</label>
              <input
                value={editFormData.lokasi_kumpul || editFormData.kumpul || ""}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    lokasi_kumpul: e.target.value,
                    kumpul: e.target.value,
                  })
                }
              />
            </div>
            <div className="fg">
              <label>Lokasi Kumpul: Link Google Maps</label>
              <input
                value={editFormData.lokasi_kumpul_maps || editFormData.kmaps || ""}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    lokasi_kumpul_maps: e.target.value,
                    kmaps: e.target.value,
                  })
                }
              />
            </div>
            <div className="fg">
              <label>WhatsApp (link)</label>
              <input
                value={editFormData.kontak_whatsapp || editFormData.wa || ""}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    kontak_whatsapp: e.target.value,
                    wa: e.target.value,
                  })
                }
              />
            </div>
            <div className="fg">
              <label>Instagram (link)</label>
              <input
                value={editFormData.kontak_instagram || editFormData.ig || ""}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    kontak_instagram: e.target.value,
                    ig: e.target.value,
                  })
                }
              />
            </div>
            <div className="fg">
              <label>Email Komunitas</label>
              <input
                value={editFormData.kontak_email || editFormData.email || ""}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    kontak_email: e.target.value,
                    email: e.target.value,
                  })
                }
              />
            </div>
            <div className="fg">
              <label>Website Komunitas</label>
              <input
                value={editFormData.kontak_website || editFormData.website || ""}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    kontak_website: e.target.value,
                    website: e.target.value,
                  })
                }
              />
            </div>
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
            <table>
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
                        {lk.foto ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={lk.foto} alt={lk.nama} />
                        ) : null}
                      </div>
                    </td>
                    <td data-l="Nama">{lk.nama}</td>
                    <td data-l="Alamat">{lk.alamat}</td>
                    <td data-l="Area">{lk.area}</td>
                    <td data-l="Koordinat (lat, lng)">
                      {lk.lat != null ? `${lk.lat}, ${lk.lng}` : "-"}
                    </td>
                    <td data-l="Status">{getStatusBadge(lk.status)}</td>
                    <td data-l="Aksi">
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
          <div className="fr">
            <div className="fg">
              <label>Nama Tempat</label>
              <input
                value={editFormData.nama || ""}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, nama: e.target.value })
                }
              />
            </div>
            <div className="fg">
              <label>Alamat Lengkap</label>
              <input
                value={editFormData.alamat || ""}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, alamat: e.target.value })
                }
              />
            </div>
            <div className="fg">
              <label>Link Google Maps</label>
              <input
                value={editFormData.link_maps || editFormData.maps || ""}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    link_maps: e.target.value,
                    maps: e.target.value,
                  })
                }
              />
            </div>
            <div className="fg">
              <label>Foto Tempat Lari</label>
              {editFormData.foto ? (
                <div className="pv">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={editFormData.foto} alt="Foto Tempat" />
                  <div className="ac">
                    <label className="btn sc s" style={{ cursor: "pointer" }}>
                      Ganti
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={(e) =>
                          e.target.files?.[0] &&
                          handleImageUpload("foto", e.target.files[0])
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="btn rd s"
                      onClick={() => setEditFormData({ ...editFormData, foto: "" })}
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ) : (
                <label className="up" style={{ display: "block" }}>
                  Unggah foto tempat lari (PNG/JPG/WEBP maks. 5 MB)
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={(e) =>
                      e.target.files?.[0] &&
                      handleImageUpload("foto", e.target.files[0])
                    }
                  />
                </label>
              )}
            </div>
            <div className="fg">
              <label>Jam Buka</label>
              <input
                type="time"
                value={editFormData.jam_buka || editFormData.buka || "05:00"}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    jam_buka: e.target.value,
                    buka: e.target.value,
                  })
                }
              />
            </div>
            <div className="fg">
              <label>Jam Tutup</label>
              <input
                type="time"
                value={editFormData.jam_tutup || editFormData.tutup || "21:00"}
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    jam_tutup: e.target.value,
                    tutup: e.target.value,
                  })
                }
              />
            </div>
            <div className="fg">
              <label>Tingkat Keramaian</label>
              <select
                value={editFormData.keramaian || "sedang"}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, keramaian: e.target.value })
                }
              >
                <option value="sepi">Sepi</option>
                <option value="sedang">Sedang</option>
                <option value="ramai">Ramai</option>
              </select>
            </div>
            <div className="fg">
              <label>Status</label>
              <select
                value={
                  editFormData.status === "menunggu_review"
                    ? "Menunggu review"
                    : editFormData.status === "diarsipkan"
                    ? "Diarsipkan"
                    : editFormData.status === "ditolak"
                    ? "Ditolak"
                    : "Dipublikasikan"
                }
                onChange={(e) =>
                  setEditFormData({
                    ...editFormData,
                    status: e.target.value.toLowerCase().replace(" ", "_"),
                  })
                }
              >
                <option value="Dipublikasikan">Dipublikasikan</option>
                <option value="Menunggu review">Menunggu review</option>
                <option value="Diarsipkan">Diarsipkan</option>
                <option value="Ditolak">Ditolak</option>
              </select>
            </div>
            <div className="fg">
              <label>Area</label>
              <select
                value={editFormData.area || ""}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, area: e.target.value })
                }
              >
                <option value="">Pilih…</option>
                {AREA_LIST.map((ar) => (
                  <option key={ar} value={ar}>
                    {ar}
                  </option>
                ))}
              </select>
            </div>
            <div className="fg">
              <label>Wilayah</label>
              <div className="two">
                <input
                  placeholder="Kecamatan"
                  value={editFormData.kecamatan || editFormData.kec || ""}
                  onChange={(e) =>
                    setEditFormData({
                      ...editFormData,
                      kecamatan: e.target.value,
                      kec: e.target.value,
                    })
                  }
                />
                <input
                  placeholder="Kabupaten/Kota"
                  value={editFormData.kabupaten || editFormData.kab || "Kota Surabaya"}
                  onChange={(e) =>
                    setEditFormData({
                      ...editFormData,
                      kabupaten: e.target.value,
                      kab: e.target.value,
                    })
                  }
                />
              </div>
            </div>
            <div className="fg w">
              <label>Parkir Kendaraan</label>
              <div className="chips" style={{ margin: "0 0 8px" }}>
                <button
                  type="button"
                  className={`chip ${
                    editFormData.parkir_tipe === "Berbayar" || editFormData.parkir === "Berbayar"
                      ? ""
                      : "on"
                  }`}
                  onClick={() =>
                    setEditFormData({
                      ...editFormData,
                      parkir_tipe: "Gratis",
                      parkir: "Gratis",
                    })
                  }
                >
                  Gratis
                </button>
                <button
                  type="button"
                  className={`chip ${
                    editFormData.parkir_tipe === "Berbayar" || editFormData.parkir === "Berbayar"
                      ? "on"
                      : ""
                  }`}
                  onClick={() =>
                    setEditFormData({
                      ...editFormData,
                      parkir_tipe: "Berbayar",
                      parkir: "Berbayar",
                    })
                  }
                >
                  Berbayar
                </button>
              </div>
              {(editFormData.parkir_tipe === "Berbayar" ||
                editFormData.parkir === "Berbayar") && (
                <div className="two">
                  <input
                    type="number"
                    min="0"
                    placeholder="Tarif parkir (Rp)"
                    value={editFormData.parkir_tarif || editFormData.tarif || ""}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        parkir_tarif: Number(e.target.value) || 0,
                        tarif: Number(e.target.value) || 0,
                      })
                    }
                  />
                  <select
                    value={
                      editFormData.parkir_stnk ? "Perlu STNK" : "Tidak perlu STNK"
                    }
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        parkir_stnk: e.target.value === "Perlu STNK",
                      })
                    }
                  >
                    <option value="Perlu STNK">Perlu STNK</option>
                    <option value="Tidak perlu STNK">Tidak perlu STNK</option>
                  </select>
                </div>
              )}
            </div>
            <div className="fg w">
              <label>Fasilitas</label>
              <div style={{ display: "flex", gap: "8px", marginBottom: "8px" }}>
                <input
                  id="inp-loc-fasilitas"
                  placeholder="Mis. Toilet, Musala, Penerangan, Jalur teduh"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const val = (e.currentTarget.value || "").trim();
                      if (val) {
                        const cur = Array.isArray(editFormData.fasilitas)
                          ? editFormData.fasilitas
                          : [];
                        setEditFormData({ ...editFormData, fasilitas: [...cur, val] });
                        e.currentTarget.value = "";
                      }
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn s"
                  onClick={() => {
                    const inp = document.getElementById(
                      "inp-loc-fasilitas"
                    ) as HTMLInputElement;
                    if (inp && inp.value.trim()) {
                      const cur = Array.isArray(editFormData.fasilitas)
                        ? editFormData.fasilitas
                        : [];
                      setEditFormData({
                        ...editFormData,
                        fasilitas: [...cur, inp.value.trim()],
                      });
                      inp.value = "";
                    }
                  }}
                >
                  Tambah
                </button>
              </div>
              <ul className="bl">
                {(Array.isArray(editFormData.fasilitas) ? editFormData.fasilitas : []).map(
                  (item: string, idx: number) => (
                    <li key={idx}>
                      <span>{item}</span>
                      <button
                        type="button"
                        aria-label="Hapus"
                        onClick={() => {
                          const cur = Array.isArray(editFormData.fasilitas)
                            ? editFormData.fasilitas
                            : [];
                          setEditFormData({
                            ...editFormData,
                            fasilitas: cur.filter(
                              (_: string, i: number) => i !== idx
                            ),
                          });
                        }}
                      >
                        ✕
                      </button>
                    </li>
                  )
                )}
              </ul>
            </div>

            {/* SEKSI PETA INTERAKTIF LEAFLET + NOMINATIM */}
            <div className="fg w">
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

            <div className="fg w">
              <label>Catatan</label>
              <textarea
                rows={2}
                value={editFormData.catatan || ""}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, catatan: e.target.value })
                }
              />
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
            <table>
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
                        {bp.gambar_sampul ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={bp.gambar_sampul} alt={bp.judul} />
                        ) : null}
                      </div>
                    </td>
                    <td data-l="Judul">{bp.judul}</td>
                    <td data-l="Kategori">{bp.kategori}</td>
                    <td data-l="Tanggal terbit">{formatDate(bp.tanggal_terbit)}</td>
                    <td data-l="Status">{getStatusBadge(bp.status)}</td>
                    <td data-l="Aksi">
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
                  editFormData.tanggal_terbit ||
                  editFormData.tgl ||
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
          <div className="fr">
            {currentSub.jenis === "event" && (
              <>
                <div className="fg">
                  <label>Judul Event</label>
                  <input
                    value={editFormData.judul || ""}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, judul: e.target.value })
                    }
                  />
                </div>
                <div className="fg w">
                  <label>Deskripsi Event</label>
                  <textarea
                    rows={3}
                    value={editFormData.deskripsi || ""}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, deskripsi: e.target.value })
                    }
                  />
                </div>
                <div className="fg">
                  <label>Nama Organizer</label>
                  <input
                    value={editFormData.organizer || ""}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, organizer: e.target.value })
                    }
                  />
                </div>
                <div className="fg">
                  <label>Gambar Poster</label>
                  {editFormData.poster ? (
                    <div className="pv">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={editFormData.poster} alt="Poster" />
                      <div className="ac">
                        <label className="btn sc s" style={{ cursor: "pointer" }}>
                          Ganti
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            hidden
                            onChange={(e) =>
                              e.target.files?.[0] &&
                              handleImageUpload("poster", e.target.files[0])
                            }
                          />
                        </label>
                        <button
                          type="button"
                          className="btn rd s"
                          onClick={() => setEditFormData({ ...editFormData, poster: "" })}
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="up" style={{ display: "block" }}>
                      PNG/JPG/WEBP maks. 5 MB, rasio 4:5
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={(e) =>
                          e.target.files?.[0] &&
                          handleImageUpload("poster", e.target.files[0])
                        }
                      />
                    </label>
                  )}
                </div>
                <div className="fg">
                  <label>WhatsApp (link)</label>
                  <input
                    value={editFormData.kontak_whatsapp || editFormData.wa || ""}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        kontak_whatsapp: e.target.value,
                        wa: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="fg">
                  <label>Instagram (link)</label>
                  <input
                    value={editFormData.kontak_instagram || editFormData.ig || ""}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        kontak_instagram: e.target.value,
                        ig: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="fg">
                  <label>Tanggal &amp; Jam Mulai Event *</label>
                  <div className="two">
                    <input
                      type="date"
                      value={getWibDateVal(editFormData.tgl_mulai)}
                      onChange={(e) => {
                        const jam = getWibTimeVal(editFormData.tgl_mulai, editFormData.jam_mulai);
                        setEditFormData({
                          ...editFormData,
                          tgl_mulai: mergeWibDateTime(e.target.value, jam),
                          jam_mulai: jam,
                        });
                      }}
                    />
                    <input
                      type="time"
                      aria-label="Jam Mulai Event (WIB)"
                      value={getWibTimeVal(editFormData.tgl_mulai, editFormData.jam_mulai)}
                      onChange={(e) => {
                        const tgl = getWibDateVal(editFormData.tgl_mulai);
                        setEditFormData({
                          ...editFormData,
                          jam_mulai: e.target.value,
                          tgl_mulai: mergeWibDateTime(tgl, e.target.value),
                        });
                      }}
                    />
                  </div>
                </div>
                <div className="fg">
                  <label>Tanggal &amp; Jam Selesai Event *</label>
                  <div className="two">
                    <input
                      type="date"
                      value={getWibDateVal(editFormData.tgl_selesai)}
                      onChange={(e) => {
                        const jam = getWibTimeVal(editFormData.tgl_selesai, editFormData.jam_selesai);
                        setEditFormData({
                          ...editFormData,
                          tgl_selesai: mergeWibDateTime(e.target.value, jam),
                          jam_selesai: jam,
                        });
                      }}
                    />
                    <input
                      type="time"
                      aria-label="Jam Selesai Event (WIB)"
                      value={getWibTimeVal(editFormData.tgl_selesai, editFormData.jam_selesai)}
                      onChange={(e) => {
                        const tgl = getWibDateVal(editFormData.tgl_selesai);
                        setEditFormData({
                          ...editFormData,
                          jam_selesai: e.target.value,
                          tgl_selesai: mergeWibDateTime(tgl, e.target.value),
                        });
                      }}
                    />
                  </div>
                </div>
                <div className="fg">
                  <label>Alamat Lengkap</label>
                  <input
                    value={editFormData.alamat || ""}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, alamat: e.target.value })
                    }
                  />
                </div>
                <div className="fg">
                  <label>Link Google Maps</label>
                  <input
                    value={editFormData.link_maps || editFormData.maps || ""}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        link_maps: e.target.value,
                        maps: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="fg">
                  <label>Area</label>
                  <select
                    value={editFormData.area || ""}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, area: e.target.value })
                    }
                  >
                    <option value="">Pilih…</option>
                    {AREA_LIST.map((ar) => (
                      <option key={ar} value={ar}>
                        {ar}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="fg">
                  <label>Jenis Event</label>
                  <select
                    value={editFormData.jenis_event || editFormData.jenis || "Fun Run"}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        jenis_event: e.target.value,
                        jenis: e.target.value,
                      })
                    }
                  >
                    {JENIS_EVENT_LIST.map((je) => (
                      <option key={je} value={je}>
                        {je}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {currentSub.jenis === "komunitas" && (
              <>
                <div className="fg">
                  <label>Nama Komunitas</label>
                  <input
                    value={editFormData.nama || ""}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, nama: e.target.value })
                    }
                  />
                </div>
                <div className="fg w">
                  <label>Deskripsi</label>
                  <textarea
                    rows={3}
                    value={editFormData.deskripsi || ""}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, deskripsi: e.target.value })
                    }
                  />
                </div>
                <div className="fg">
                  <label>Area</label>
                  <select
                    value={editFormData.area || ""}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, area: e.target.value })
                    }
                  >
                    <option value="">Pilih…</option>
                    {AREA_LIST.map((ar) => (
                      <option key={ar} value={ar}>
                        {ar}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="fg">
                  <label>Lokasi Kumpul: Alamat Lengkap</label>
                  <input
                    value={editFormData.lokasi_kumpul || editFormData.kumpul || ""}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        lokasi_kumpul: e.target.value,
                        kumpul: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="fg">
                  <label>WhatsApp (link)</label>
                  <input
                    value={editFormData.kontak_whatsapp || editFormData.wa || ""}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        kontak_whatsapp: e.target.value,
                        wa: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="fg">
                  <label>Instagram (link)</label>
                  <input
                    value={editFormData.kontak_instagram || editFormData.ig || ""}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        kontak_instagram: e.target.value,
                        ig: e.target.value,
                      })
                    }
                  />
                </div>
              </>
            )}

            {currentSub.jenis === "lokasi" && (
              <>
                <div className="fg">
                  <label>Nama Tempat</label>
                  <input
                    value={editFormData.nama || ""}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, nama: e.target.value })
                    }
                  />
                </div>
                <div className="fg">
                  <label>Alamat Lengkap</label>
                  <input
                    value={editFormData.alamat || ""}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, alamat: e.target.value })
                    }
                  />
                </div>
                <div className="fg">
                  <label>Link Google Maps</label>
                  <input
                    value={editFormData.link_maps || editFormData.maps || ""}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        link_maps: e.target.value,
                        maps: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="fg">
                  <label>Area</label>
                  <select
                    value={editFormData.area || ""}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, area: e.target.value })
                    }
                  >
                    <option value="">Pilih…</option>
                    {AREA_LIST.map((ar) => (
                      <option key={ar} value={ar}>
                        {ar}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="fg w">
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
