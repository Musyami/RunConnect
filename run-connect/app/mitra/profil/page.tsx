"use client";

// app/mitra/profil/page.tsx
// Halaman Profil Mitra sesuai prototipe dan PRD2.

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import MitraHeader from "@/components/MitraHeader";
import { AuthGate } from "@/components/FormComponents";
import { ErrorState } from "@/components/StateDisplay";
import { useAuth } from "@/context/AuthContext";
import { createClient } from "@/lib/supabase/client";

export default function MitraProfilPage() {
  const { user } = useAuth();
  const [supabase] = useState(() => createClient());
  const [name, setName] = useState(user?.name || "");
  const [wa, setWa] = useState("");
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    if (!user) {
      setLoadingProfile(false);
      return;
    }
    setLoadingProfile(true);
    setLoadError(false);
    setName(user.name);
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("nomor_whatsapp, nama")
        .eq("id", user.id)
        .single();
      if (error) {
        setLoadError(true);
      } else if (data) {
        if (data.nama) setName(data.nama);
        if (data.nomor_whatsapp) setWa(data.nomor_whatsapp);
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoadingProfile(false);
    }
  }, [user, supabase]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2500);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);

    try {
      const { error } = await supabase
        .from("profiles")
        .update({ nama: name, nomor_whatsapp: wa })
        .eq("id", user.id);

      if (error) {
        showToast("Gagal menyimpan perubahan");
      } else {
        showToast("Perubahan disimpan");
      }
    } catch {
      showToast("Gagal menyimpan perubahan");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main>
      {/* Toast Notifikasi */}
      {toastMessage && (
        <div className="toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}

      <MitraHeader />

      <div className="w">
        <section className="s narrow">
          <AuthGate requiredRole="mitra">
            <h2 style={{ marginBottom: "16px" }}>Profil</h2>

            {loadingProfile ? (
              <div className="empty">Memuat profil...</div>
            ) : loadError ? (
              <ErrorState
                message="Gagal memuat data profil dari database."
                onRetry={loadProfile}
              />
            ) : (
            <div className="box narrow" style={{ margin: 0 }}>
              <form onSubmit={handleSave}>
                {/* Nama Lengkap */}
                <div className="fg">
                  <label>Nama Lengkap</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>

                {/* Email Google (Disabled) */}
                <div className="fg">
                  <label>Email (dari Google)</label>
                  <input
                    type="email"
                    value={user?.email || ""}
                    disabled
                  />
                </div>

                {/* Nomor WhatsApp */}
                <div className="fg">
                  <label>Nomor WhatsApp</label>
                  <input
                    type="tel"
                    placeholder="08xx-xxxx-xxxx"
                    value={wa}
                    onChange={(e) => setWa(e.target.value)}
                  />
                </div>

                {/* Tombol Aksi Bawah */}
                <div className="fbar">
                  <Link className="btn out" href="/mitra">
                    Batal
                  </Link>
                  <button type="submit" className="btn" disabled={saving}>
                    {saving ? "Menyimpan..." : "Simpan Perubahan"}
                  </button>
                </div>
              </form>
            </div>
            )}
          </AuthGate>
        </section>
      </div>
    </main>
  );
}
