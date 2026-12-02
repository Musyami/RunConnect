// app/admin/page.tsx
// Halaman Utama Dashboard Admin Run Connect (Fase S5)
// Dilindungi middleware di sisi server: hanya akun dengan is_admin = true yang dapat masuk.

import React from "react";
import { redirect } from "next/navigation";
import { getAdminDashboardData } from "@/lib/supabase/admin-queries";
import AdminDashboardClient from "@/components/admin/AdminDashboardClient";
import "./admin.css";
// Import CSS Leaflet di level halaman agar tile peta muncul dengan benar di admin.
// (Di dalam komponen dinamis ssr:false, CSS kadang tidak ter-load di Next.js App Router)
import "leaflet/dist/leaflet.css";

export const metadata = {
  title: "Run Connect Admin",
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const data = await getAdminDashboardData();

  if (!data) {
    redirect("/");
  }

  return <AdminDashboardClient initialData={data} />;
}
