"use client";

// context/AuthContext.tsx
// Konteks autentikasi nyata menggunakan Supabase Auth (Google OAuth)
// Mengikuti aturan AGENTS.md: penentuan admin hanya dari kolom profiles.is_admin,
// peran yang dipilih disimpan sebagai peran aktif sesi itu dan tidak pernah memberi hak admin.

import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";

export type UserRole = "mitra" | "lari";

export interface LoginResult {
  success: boolean;
  error?: string;
}

export interface UserSession {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  avatarUrl?: string;
  isAdmin: boolean;
  isDiblokir: boolean;
}

interface AuthContextType {
  user: UserSession | null;
  loading: boolean;
  login: (role: UserRole, returnTarget?: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  setRole: (role: UserRole) => void;
  savedEventIds: number[];
  toggleSaveEvent: (eventId: number) => { success: boolean; saved: boolean };
  isEventSaved: (eventId: number) => boolean;
  returnUrl: string;
  setReturnUrl: (url: string) => void;
}

interface GoogleCredentialResponse {
  credential?: string;
  select_by?: string;
}

interface GooglePromptMomentNotification {
  isNotDisplayed: () => boolean;
  getNotDisplayedReason: () => string;
  isSkippedMoment: () => boolean;
  getSkippedReason: () => string;
  isDismissedMoment: () => boolean;
  getDismissedReason: () => string;
}

interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    nonce?: string;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    use_fedcm_for_prompt?: boolean;
    itp_support?: boolean;
  }) => void;
  prompt: (momentListener?: (notification: GooglePromptMomentNotification) => void) => void;
  cancel: () => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

const GIS_SCRIPT_SRC = "https://accounts.google.com/gsi/client";
let gsiScriptPromise: Promise<void> | null = null;

// Muat skrip Google Identity Services secara dinamis hanya di browser
function loadGoogleGsiScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Login Google hanya bisa dijalankan di browser."));
  }
  if (window.google?.accounts?.id) {
    return Promise.resolve();
  }
  if (gsiScriptPromise) {
    return gsiScriptPromise;
  }

  gsiScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      const handleLoad = () => {
        if (window.google?.accounts?.id) {
          resolve();
        } else {
          gsiScriptPromise = null;
          reject(new Error("Layanan login Google tidak tersedia."));
        }
      };
      const handleError = () => {
        gsiScriptPromise = null;
        reject(new Error("Gagal memuat skrip login Google."));
      };
      existing.addEventListener("load", handleLoad, { once: true });
      existing.addEventListener("error", handleError, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.id) {
        resolve();
      } else {
        gsiScriptPromise = null;
        reject(new Error("Layanan login Google tidak tersedia."));
      }
    };
    script.onerror = () => {
      gsiScriptPromise = null;
      reject(new Error("Gagal memuat skrip login Google."));
    };
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

// Buat pasangan nonce acak: hashedNonce dikirim ke Google, rawNonce dikirim ke Supabase
async function createGoogleNoncePair(): Promise<{ rawNonce: string; hashedNonce: string }> {
  if (typeof window === "undefined" || !window.crypto?.getRandomValues || !window.crypto?.subtle) {
    throw new Error("Browser tidak mendukung enkripsi aman untuk login Google.");
  }

  const randomBytes = new Uint8Array(32);
  window.crypto.getRandomValues(randomBytes);
  const rawNonce = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const encoded = new TextEncoder().encode(rawNonce);
  const hashBuffer = await window.crypto.subtle.digest("SHA-256", encoded);
  const hashedNonce = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return { rawNonce, hashedNonce };
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Helper membaca cookie peran aktif
function getRoleFromCookie(): UserRole {
  if (typeof document === "undefined") return "lari";
  const match = document.cookie.match(/(?:^|;\s*)rc-role=([^;]*)/);
  if (match && (match[1] === "mitra" || match[1] === "lari")) {
    return match[1] as UserRole;
  }
  return "lari";
}

// Helper menyimpan cookie peran aktif
function setRoleCookie(role: UserRole) {
  if (typeof document === "undefined") return;
  document.cookie = `rc-role=${role}; path=/; max-age=${60 * 60 * 24 * 30}; SameSite=Lax`;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [savedEventIds, setSavedEventIds] = useState<number[]>([]);
  const [returnUrl, setReturnUrl] = useState<string>("/");

  // Sinkronisasi data profil pengguna dari database Supabase
  const syncUserFromSession = async (authUser: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null) => {
    if (!authUser) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      // Ambil data profil terbaru dari tabel profiles
      const { data: profile, error } = await supabase
        .from("profiles")
        .select("nama, email, foto, is_admin, diblokir")
        .eq("id", authUser.id)
        .single();

      if (error && error.code !== "PGRST116") {
        console.error("Gagal mengambil profil:", error);
      }

      // Jika akun diblokir, segera batalkan sesi
      if (profile?.diblokir) {
        await supabase.auth.signOut();
        setUser(null);
        setLoading(false);
        if (typeof window !== "undefined") {
          window.location.href = "/masuk?error=diblokir";
        }
        return;
      }

      // Ambil daftar event tersimpan milik pengguna dari tabel saved_events
      const { data: savedRows } = await supabase
        .from("saved_events")
        .select("event_id")
        .eq("user_id", authUser.id);

      if (savedRows) {
        const ids = savedRows.map((r: { event_id: number }) => Number(r.event_id));
        setSavedEventIds(ids);
        try {
          localStorage.setItem("rc-saved-events", JSON.stringify(ids));
        } catch {}
      }

      const activeRole = getRoleFromCookie();
      const metaName = (authUser.user_metadata?.full_name || authUser.user_metadata?.name || "") as string;
      const metaAvatar = (authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || "") as string;

      setUser({
        id: authUser.id,
        role: activeRole,
        name: profile?.nama || metaName || authUser.email?.split("@")[0] || "Pengguna",
        email: profile?.email || authUser.email || "",
        avatarUrl: profile?.foto || metaAvatar || undefined,
        isAdmin: !!profile?.is_admin,
        isDiblokir: !!profile?.diblokir,
      });
    } catch (err) {
      console.error("Kesalahan saat menyinkronkan profil:", err);
    } finally {
      setLoading(false);
    }
  };

  // Inisialisasi awal dan langganan perubahan auth Supabase
  useEffect(() => {
    // 1. Muat bookmark dari localStorage
    try {
      const storedSaved = localStorage.getItem("rc-saved-events");
      if (storedSaved) {
        setSavedEventIds(JSON.parse(storedSaved));
      }
    } catch {
      // Abaikan jika localStorage tidak aktif
    }

    // 2. Ambil sesi saat ini
    supabase.auth.getUser().then(({ data: { user: currentUser } }) => {
      syncUserFromSession(currentUser);
    });

    // 3. Pasang listener auth state change
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "TOKEN_REFRESHED") {
        if (session?.user) {
          await syncUserFromSession(session.user);
        }
      } else if (event === "SIGNED_OUT") {
        setUser(null);
        setLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase]);

  // Fungsi Login Google sungguhan memakai popup Google Identity Services + signInWithIdToken
  const login = async (role: UserRole, returnTarget?: string): Promise<LoginResult> => {
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
    if (!clientId) {
      return {
        success: false,
        error: "Konfigurasi Google Client ID belum diisi. Hubungi admin untuk melengkapi pengaturan.",
      };
    }

    // Simpan peran yang dipilih lebih dulu agar sinkronisasi sesi membaca peran aktif yang benar
    setRoleCookie(role);
    try {
      sessionStorage.setItem("rc-role-selected", role);
    } catch {}

    let rawNonce = "";
    let hashedNonce = "";
    try {
      await loadGoogleGsiScript();
      const pair = await createGoogleNoncePair();
      rawNonce = pair.rawNonce;
      hashedNonce = pair.hashedNonce;
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : "Gagal menyiapkan layanan login Google. Silakan coba lagi.";
      return { success: false, error: message };
    }

    const googleId = window.google?.accounts?.id;
    if (!googleId) {
      return {
        success: false,
        error: "Layanan login Google tidak tersedia di browser ini. Coba muat ulang halaman.",
      };
    }

    return new Promise<LoginResult>((resolve) => {
      let settled = false;
      const finish = (result: LoginResult) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };

      try {
        googleId.initialize({
          client_id: clientId,
          nonce: hashedNonce,
          auto_select: false,
          cancel_on_tap_outside: true,
          use_fedcm_for_prompt: true,
          itp_support: true,
          callback: async (response: GoogleCredentialResponse) => {
            if (settled) return;
            if (!response?.credential) {
              finish({
                success: false,
                error: "Google tidak mengembalikan token login. Silakan coba lagi.",
              });
              return;
            }

            try {
              const { data, error } = await supabase.auth.signInWithIdToken({
                provider: "google",
                token: response.credential,
                nonce: rawNonce,
              });

              if (error) {
                console.error("Gagal signInWithIdToken:", error);
                finish({
                  success: false,
                  error: "Gagal masuk dengan Google. Silakan coba beberapa saat lagi.",
                });
                return;
              }

              // Cek status blokir akun sebelum mengarahkan ke halaman tujuan
              if (data.user) {
                const { data: profile } = await supabase
                  .from("profiles")
                  .select("diblokir")
                  .eq("id", data.user.id)
                  .single();

                if (profile?.diblokir) {
                  await supabase.auth.signOut();
                  setUser(null);
                  if (typeof window !== "undefined") {
                    window.location.assign("/masuk?error=diblokir");
                  }
                  finish({
                    success: false,
                    error: "Akun ini diblokir. Hubungi admin bila ini keliru.",
                  });
                  return;
                }
              }

              // Pastikan cookie peran aktif tersimpan sesuai pilihan di langkah 1
              setRoleCookie(role);
              try {
                sessionStorage.setItem("rc-role-selected", role);
              } catch {}

              const rawTarget = returnTarget || (role === "mitra" ? "/mitra" : "/akun");
              const safeTarget =
                rawTarget.startsWith("/") && !rawTarget.startsWith("//") ? rawTarget : "/";

              if (typeof window !== "undefined") {
                window.location.assign(safeTarget);
              }
              finish({ success: true });
            } catch (err) {
              console.error("Kesalahan verifikasi login Google:", err);
              finish({
                success: false,
                error: "Terjadi kesalahan saat memverifikasi akun Google. Silakan coba lagi.",
              });
            }
          },
        });

        googleId.prompt((notification) => {
          if (settled) return;

          if (notification.isNotDisplayed()) {
            const reason = notification.getNotDisplayedReason();
            if (reason === "unregistered_origin") {
              finish({
                success: false,
                error:
                  "Alamat situs ini belum terdaftar di Google Client ID. Pastikan origin terdaftar di Google Cloud Console.",
              });
              return;
            }
            if (reason === "suppressed_by_user" || reason === "opt_out_or_no_reason") {
              finish({
                success: false,
                error:
                  "Popup login Google diblokir atau disembunyikan oleh browser. Izinkan login pihak ketiga/popup di pengaturan browser lalu coba lagi.",
              });
              return;
            }
            finish({
              success: false,
              error:
                "Popup login Google tidak dapat ditampilkan oleh browser. Pastikan popup diizinkan lalu coba lagi.",
            });
            return;
          }

          if (notification.isSkippedMoment()) {
            finish({
              success: false,
              error: "Login Google dibatalkan. Silakan klik tombol untuk memilih akun Google Anda.",
            });
            return;
          }

          if (notification.isDismissedMoment()) {
            // Jangan gagalkan bila alasan ditutup adalah token sudah dikirim ke callback
            if (notification.getDismissedReason() !== "credential_returned") {
              finish({
                success: false,
                error: "Popup login Google ditutup sebelum login selesai. Silakan coba lagi.",
              });
            }
          }
        });
      } catch (err) {
        console.error("Gagal membuka popup Google:", err);
        finish({
          success: false,
          error: "Gagal membuka popup login Google. Silakan coba lagi.",
        });
      }
    });
  };

  // Fungsi Logout sungguhan
  const logout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.error("Gagal logout:", err);
    }
    setUser(null);
    try {
      sessionStorage.removeItem("rc-user");
      sessionStorage.removeItem("rc-role-selected");
    } catch {}
    if (typeof window !== "undefined") {
      window.location.href = "/";
    }
  };

  // Fungsi ganti peran aktif
  const setRole = (role: UserRole) => {
    setRoleCookie(role);
    if (user) {
      setUser({ ...user, role });
    }
  };

  // Toggle simpan event (khusus Pengguna Lari, tersinkron ke tabel saved_events Supabase)
  const toggleSaveEvent = (eventId: number): { success: boolean; saved: boolean } => {
    if (!user || user.role !== "lari") {
      return { success: false, saved: false };
    }

    let nextSaved: number[];
    let isNowSaved = false;

    if (savedEventIds.includes(eventId)) {
      nextSaved = savedEventIds.filter((id) => id !== eventId);
      isNowSaved = false;
      // Hapus dari database
      supabase
        .from("saved_events")
        .delete()
        .eq("user_id", user.id)
        .eq("event_id", eventId)
        .then(({ error }) => {
          if (error) console.error("Gagal menghapus saved_events:", error);
        });
    } else {
      nextSaved = [...savedEventIds, eventId];
      isNowSaved = true;
      // Simpan ke database
      supabase
        .from("saved_events")
        .insert({ user_id: user.id, event_id: eventId })
        .then(({ error }) => {
          if (error) console.error("Gagal menyimpan ke saved_events:", error);
        });
    }

    setSavedEventIds(nextSaved);
    try {
      localStorage.setItem("rc-saved-events", JSON.stringify(nextSaved));
    } catch {
      // Abaikan
    }

    return { success: true, saved: isNowSaved };
  };

  const isEventSaved = (eventId: number) => {
    return savedEventIds.includes(eventId);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        setRole,
        savedEventIds,
        toggleSaveEvent,
        isEventSaved,
        returnUrl,
        setReturnUrl,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth harus digunakan di dalam AuthProvider");
  }
  return context;
}
