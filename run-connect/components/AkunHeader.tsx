"use client";

// components/AkunHeader.tsx
// Header judul dan tab navigasi Dashboard Pengguna Lari (5 tab) sesuai prototipe Run_Connect.html baris 285

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function AkunHeader() {
  const pathname = usePathname();

  const tabs = [
    { label: "Dashboard", href: "/akun" },
    { label: "Submit", href: "/akun/submit" },
    { label: "Submission", href: "/akun/submission" },
    { label: "Disimpan", href: "/akun/disimpan" },
    { label: "Profil", href: "/akun/profil" },
  ];

  return (
    <div className="pg">
      <div className="w">
        <h1>Dashboard Pengguna Lari</h1>
        <div className="tabs">
          {tabs.map((tab) => {
            const isActive = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                className={isActive ? "on" : ""}
                href={tab.href}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
