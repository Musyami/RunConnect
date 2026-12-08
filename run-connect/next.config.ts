import type { NextConfig } from "next";

// Ambil origin Supabase dari environment variable bila tersedia agar CSP selalu sesuai
function getSupabaseOrigins(): string[] {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!rawUrl) return [];
  try {
    const parsed = new URL(rawUrl);
    const httpOrigin = parsed.origin;
    const wsOrigin = parsed.origin.replace(/^http/, "ws");
    return [httpOrigin, wsOrigin];
  } catch {
    return [];
  }
}

const isDev = process.env.NODE_ENV === "development";
const supabaseOrigins = getSupabaseOrigins().join(" ");

// Kebijakan keamanan konten (CSP): tetap mengizinkan Supabase, tile Esri, Nominatim, font Google, dan Google Identity Services
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://accounts.google.com/gsi/client`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.supabase.co https://server.arcgisonline.com https://*.arcgisonline.com https://lh3.googleusercontent.com https://*.googleusercontent.com https:",
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co ${supabaseOrigins ? `${supabaseOrigins} ` : ""}https://server.arcgisonline.com https://*.arcgisonline.com https://nominatim.openstreetmap.org https://accounts.google.com/gsi/`,
  "frame-src 'self' https://accounts.google.com/gsi/",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
]
  .join("; ")
  .replace(/\s{2,}/g, " ")
  .trim();

function getSupabaseImagePatterns() {
  const patterns: Array<{ protocol: "https" | "http"; hostname: string; pathname?: string }> = [
    { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" },
  ];
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.hostname && !parsed.hostname.endsWith(".supabase.co")) {
        patterns.push({
          protocol: parsed.protocol === "http:" ? "http" : "https",
          hostname: parsed.hostname,
          pathname: "/storage/v1/object/public/**",
        });
      }
    } catch {
      // Abaikan URL tidak valid
    }
  }
  return patterns;
}

const nextConfig: NextConfig = {
  images: {
    remotePatterns: getSupabaseImagePatterns(),
  },
  // Header keamanan HTTP untuk seluruh rute Run Connect sesuai PRD2
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy,
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
