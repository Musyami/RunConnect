"use client";

// components/Navbar.tsx
// Navbar global untuk laptop dan HP sesuai prototipe reference/Run_Connect.html
// Dilengkapi dropdown menu, panel samping untuk HP, dan tombol Daftarkan/Masuk.

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Upload,
  ClipboardList,
  User,
  Bookmark,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { useAuth, UserSession } from "@/context/AuthContext";

export type { UserSession };

interface NavbarProps {
  user?: UserSession | null;
  onLogout?: () => void;
}

export default function Navbar({ user: propUser, onLogout: propLogout }: NavbarProps) {
  const auth = useAuth();
  const user = propUser !== undefined ? propUser : auth.user;
  const onLogout = propLogout || auth.logout;
  const pathname = usePathname();
  // State untuk panel samping HP
  const [mobileOpen, setMobileOpen] = useState(false);
  // State untuk dropdown "+ Daftarkan" (terbuka saat klik)
  const [daftarDropdownOpen, setDaftarDropdownOpen] = useState(false);
  // State untuk dropdown akun jika sudah login (terbuka saat klik)
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false);

  const daftarRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  // Menutup panel samping dan dropdown saat berpindah rute
  useEffect(() => {
    setMobileOpen(false);
    setDaftarDropdownOpen(false);
    setAccountDropdownOpen(false);
  }, [pathname]);

  // Tutup dropdown saat klik di luar
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (daftarRef.current && !daftarRef.current.contains(target)) {
        setDaftarDropdownOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(target)) {
        setAccountDropdownOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
        setDaftarDropdownOpen(false);
        setAccountDropdownOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Jangan tampilkan navbar publik di dalam dashboard admin (/admin)
  if (pathname.startsWith("/admin")) {
    return null;
  }

  // Menentukan tab aktif berdasarkan URL saat ini
  const isEventActive =
    pathname.startsWith("/event");
  const isDirektoriActive =
    pathname.startsWith("/komunitas") || pathname.startsWith("/tempat-lari");
  const isBlogActive = pathname.startsWith("/blog");
  const isTentangActive = pathname === "/tentang";
  const isBerandaActive = pathname === "/";

  // Inisial avatar pengguna
  const initial = user?.name ? user.name.charAt(0).toUpperCase() : "U";

  return (
    <>
      <nav>
        <div className="w">
          {/* Logo Run Connect */}
          <Link href="/" className="logo">
            <span className="lgl">
              <Image
                src="/brand/run-connect-logo.svg"
                alt="Run Connect"
                width={36}
                height={36}
                priority
              />
            </span>
            Run Connect
          </Link>

          {/* Menu Navigasi Laptop */}
          <div className="menu">
            {/* Beranda */}
            <div className={`mi ${isBerandaActive ? "on" : ""}`}>
              <Link href="/">Beranda</Link>
            </div>

            {/* Event (Dropdown hover/fokus) */}
            <div className={`mi ${isEventActive ? "on" : ""}`}>
              <span tabIndex={0}>Event ▾</span>
              <div className="dd">
                <Link href="/event">Semua Event</Link>
                <Link href="/event/minggu-ini">Minggu Ini</Link>
                <Link href="/event/bulan-ini">Bulan Ini</Link>
                <Link href="/event/kalender/2026">Kalender 2026</Link>
                <Link href="/event/kalender/2027">Kalender 2027</Link>
              </div>
            </div>

            {/* Direktori (Dropdown hover/fokus) */}
            <div className={`mi ${isDirektoriActive ? "on" : ""}`}>
              <span tabIndex={0}>Direktori ▾</span>
              <div className="dd">
                <Link href="/komunitas">Komunitas Lari</Link>
                <Link href="/tempat-lari">Tempat Lari</Link>
              </div>
            </div>

            {/* Blog */}
            <div className={`mi ${isBlogActive ? "on" : ""}`}>
              <Link href="/blog">Blog</Link>
            </div>

            {/* Tentang */}
            <div className={`mi ${isTentangActive ? "on" : ""}`}>
              <Link href="/tentang">Tentang</Link>
            </div>
          </div>

          {/* Bagian Kanan Laptop (Daftarkan + Masuk / Akun) */}
          <div className="nr">
            {/* Tombol + Daftarkan (Terbuka saat KLIK) */}
            <div className={`rg ${daftarDropdownOpen ? "open" : ""}`} ref={daftarRef}>
              <button
                type="button"
                className="btn sm"
                onClick={() => setDaftarDropdownOpen((prev) => !prev)}
                aria-haspopup="true"
                aria-expanded={daftarDropdownOpen}
              >
                + Daftarkan ▾
              </button>
              <div className="dd">
                <Link href="/daftar/event">Event Lari</Link>
                <Link href="/daftar/komunitas">Komunitas Lari</Link>
                <Link href="/daftar/lokasi">Lokasi Lari</Link>
              </div>
            </div>

            {/* Status Akun: Belum Login vs Sudah Login */}
            {user ? (
              <div className={`rg ${accountDropdownOpen ? "open" : ""}`} ref={accountRef}>
                <button
                  type="button"
                  className="acb"
                  onClick={() => setAccountDropdownOpen((prev) => !prev)}
                  aria-haspopup="true"
                  aria-expanded={accountDropdownOpen}
                >
                  <span className="av" style={{ overflow: "hidden", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                    {user.avatarUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={user.avatarUrl}
                        alt={user.name}
                        referrerPolicy="no-referrer"
                        style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }}
                      />
                    ) : (
                      initial
                    )}
                  </span>
                  <span className="n">{user.name}</span> ▾
                </button>
                <div className="dd" style={{ minWidth: "260px" }}>
                  {/* Info profil pengguna */}
                  <div className="pf">
                    <span className="av" style={{ overflow: "hidden", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                      {user.avatarUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={user.avatarUrl}
                          alt={user.name}
                          referrerPolicy="no-referrer"
                          style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }}
                        />
                      ) : (
                        initial
                      )}
                    </span>
                    <div>
                      <b>{user.name}</b>
                      <small>{user.email}</small>
                      <small>
                        {user.isAdmin ? "Admin • " : ""}
                        {user.role === "mitra" ? "Mitra" : "Pengguna Lari"}
                      </small>
                    </div>
                  </div>

                  {/* Menu khusus Administrator (bila is_admin aktif) */}
                  {user.isAdmin && (
                    <Link
                      href="/admin"
                      style={{
                        background: "var(--bl)",
                        color: "var(--b0)",
                        fontWeight: 600,
                        marginBottom: "4px",
                      }}
                    >
                      <ShieldCheck size={18} aria-hidden="true" />
                      Dashboard Admin
                    </Link>
                  )}

                  {/* Menu sesuai peran */}
                  {user.role === "mitra" ? (
                    <>
                      <Link href="/mitra">
                        <LayoutDashboard size={18} aria-hidden="true" />
                        Dashboard Mitra
                      </Link>
                      <Link href="/mitra/submit">
                        <Upload size={18} aria-hidden="true" />
                        Submit
                      </Link>
                      <Link href="/mitra/submission">
                        <ClipboardList size={18} aria-hidden="true" />
                        Submission
                      </Link>
                      <Link href="/mitra/profil">
                        <User size={18} aria-hidden="true" />
                        Profil
                      </Link>
                    </>
                  ) : (
                    <>
                      <Link href="/akun">
                        <LayoutDashboard size={18} aria-hidden="true" />
                        Dashboard Pengguna Lari
                      </Link>
                      <Link href="/akun/submit">
                        <Upload size={18} aria-hidden="true" />
                        Submit
                      </Link>
                      <Link href="/akun/submission">
                        <ClipboardList size={18} aria-hidden="true" />
                        Submission
                      </Link>
                      <Link href="/akun/disimpan">
                        <Bookmark size={18} aria-hidden="true" />
                        Disimpan
                      </Link>
                      <Link href="/akun/profil">
                        <User size={18} aria-hidden="true" />
                        Profil
                      </Link>
                    </>
                  )}

                  {/* Tombol Keluar */}
                  <button
                    type="button"
                    className="lo"
                    onClick={() => {
                      setAccountDropdownOpen(false);
                      if (onLogout) onLogout();
                    }}
                  >
                    <LogOut size={18} aria-hidden="true" />
                    Keluar
                  </button>
                </div>
              </div>
            ) : (
              <Link href="/masuk" className="btn sm wh">
                Masuk
              </Link>
            )}
          </div>

          {/* Tombol Hamburger HP */}
          <button
            type="button"
            className="burger"
            onClick={() => setMobileOpen(true)}
            aria-label="Buka menu"
          >
            ☰
          </button>
        </div>
      </nav>

      {/* Lapisan Gelap HP (Overlay) */}
      <div
        id="ov"
        className={mobileOpen ? "open" : ""}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      {/* Panel Navigasi Samping HP & Tablet (samakan persis dengan sidebar admin) */}
      <aside
        id="panel"
        className={mobileOpen ? "open" : ""}
        aria-label="Menu navigasi"
      >
        <button
          type="button"
          className="px"
          onClick={() => setMobileOpen(false)}
          aria-label="Tutup menu"
        >
          ✕
        </button>

        <div className="pbrand">
          <span className="lgl">
            <Image
              src="/brand/run-connect-logo.svg"
              alt="Run Connect"
              width={40}
              height={40}
            />
          </span>
          <div>
            <b>Run Connect</b>
            <small>
              {user ? user.email : "Event, komunitas, dan tempat lari"}
            </small>
          </div>
        </div>

        <div className="pmenu">
          {/* Menu Beranda */}
          <Link href="/" className={isBerandaActive ? "on" : ""}>
            Beranda
          </Link>

          {/* Menu Event */}
          <details open={isEventActive}>
            <summary>Event ▾</summary>
            <Link href="/event" className={pathname === "/event" ? "on" : ""}>
              Semua Event
            </Link>
            <Link
              href="/event/minggu-ini"
              className={pathname === "/event/minggu-ini" ? "on" : ""}
            >
              Minggu Ini
            </Link>
            <Link
              href="/event/bulan-ini"
              className={pathname === "/event/bulan-ini" ? "on" : ""}
            >
              Bulan Ini
            </Link>
            <Link
              href="/event/kalender/2026"
              className={pathname === "/event/kalender/2026" ? "on" : ""}
            >
              Kalender 2026
            </Link>
            <Link
              href="/event/kalender/2027"
              className={pathname === "/event/kalender/2027" ? "on" : ""}
            >
              Kalender 2027
            </Link>
          </details>

          {/* Menu Direktori */}
          <details open={isDirektoriActive}>
            <summary>Direktori ▾</summary>
            <Link
              href="/komunitas"
              className={pathname.startsWith("/komunitas") ? "on" : ""}
            >
              Komunitas Lari
            </Link>
            <Link
              href="/tempat-lari"
              className={pathname.startsWith("/tempat-lari") ? "on" : ""}
            >
              Tempat Lari
            </Link>
          </details>

          {/* Menu Blog */}
          <Link href="/blog" className={isBlogActive ? "on" : ""}>
            Blog
          </Link>

          {/* Menu Tentang */}
          <Link href="/tentang" className={isTentangActive ? "on" : ""}>
            Tentang
          </Link>

          {/* Menu Daftarkan */}
          <details open={pathname.startsWith("/daftar")}>
            <summary>+ Daftarkan ▾</summary>
            <Link
              href="/daftar/event"
              className={pathname === "/daftar/event" ? "on" : ""}
            >
              Event Lari
            </Link>
            <Link
              href="/daftar/komunitas"
              className={pathname === "/daftar/komunitas" ? "on" : ""}
            >
              Komunitas Lari
            </Link>
            <Link
              href="/daftar/lokasi"
              className={pathname === "/daftar/lokasi" ? "on" : ""}
            >
              Lokasi Lari
            </Link>
          </details>

          {/* Bagian Akun / Masuk */}
          {user ? (
            <>
              <div className="psep" />
              {user.isAdmin && (
                <Link
                  href="/admin"
                  className={pathname.startsWith("/admin") ? "on" : ""}
                >
                  <ShieldCheck size={20} aria-hidden="true" />
                  Dashboard Admin
                </Link>
              )}
              {user.role === "mitra" ? (
                <>
                  <Link href="/mitra" className={pathname === "/mitra" ? "on" : ""}>
                    <LayoutDashboard size={20} aria-hidden="true" />
                    Dashboard Mitra
                  </Link>
                  <Link
                    href="/mitra/submit"
                    className={pathname === "/mitra/submit" ? "on" : ""}
                  >
                    <Upload size={20} aria-hidden="true" />
                    Submit
                  </Link>
                  <Link
                    href="/mitra/submission"
                    className={pathname === "/mitra/submission" ? "on" : ""}
                  >
                    <ClipboardList size={20} aria-hidden="true" />
                    Submission
                  </Link>
                  <Link
                    href="/mitra/profil"
                    className={pathname === "/mitra/profil" ? "on" : ""}
                  >
                    <User size={20} aria-hidden="true" />
                    Profil
                  </Link>
                </>
              ) : (
                <>
                  <Link href="/akun" className={pathname === "/akun" ? "on" : ""}>
                    <LayoutDashboard size={20} aria-hidden="true" />
                    Dashboard Pengguna Lari
                  </Link>
                  <Link
                    href="/akun/submit"
                    className={pathname === "/akun/submit" ? "on" : ""}
                  >
                    <Upload size={20} aria-hidden="true" />
                    Submit
                  </Link>
                  <Link
                    href="/akun/submission"
                    className={pathname === "/akun/submission" ? "on" : ""}
                  >
                    <ClipboardList size={20} aria-hidden="true" />
                    Submission
                  </Link>
                  <Link
                    href="/akun/disimpan"
                    className={pathname === "/akun/disimpan" ? "on" : ""}
                  >
                    <Bookmark size={20} aria-hidden="true" />
                    Disimpan
                  </Link>
                  <Link
                    href="/akun/profil"
                    className={pathname === "/akun/profil" ? "on" : ""}
                  >
                    <User size={20} aria-hidden="true" />
                    Profil
                  </Link>
                </>
              )}
              <button
                type="button"
                className="lo"
                onClick={() => {
                  setMobileOpen(false);
                  if (onLogout) onLogout();
                }}
              >
                <LogOut size={20} aria-hidden="true" />
                Keluar
              </button>
            </>
          ) : (
            <Link
              href="/masuk"
              className={pathname === "/masuk" ? "on" : ""}
            >
              Masuk
            </Link>
          )}
        </div>
      </aside>
    </>
  );
}
