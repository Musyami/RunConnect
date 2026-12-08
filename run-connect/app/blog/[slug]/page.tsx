"use client";

// app/blog/[slug]/page.tsx
// Halaman Detail Artikel Blog sesuai prototipe reference/Run_Connect.html baris 310 dan PRD.
// Menyajikan tata letak lebar (maks. 1100 px), gambar hero 21/9, kartu artikel lebar (960 px)
// dengan teks 18 px jarak baris 1.8, gambar dalam artikel 16/9, tombol Bagikan (+ toast), dan artikel terkait.

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Share2 } from "lucide-react";
import BlogCard from "@/components/BlogCard";
import { ArticleData } from "@/data";
import { fetchBlogPostBySlug, fetchPublishedBlogPosts } from "@/lib/supabase/queries";
import { useSupabaseRealtime } from "@/lib/supabase/realtime";

export default function DetailBlogPage() {
  const params = useParams();
  const slug = params?.slug as string;

  const [article, setArticle] = useState<ArticleData | null>(null);
  const [relatedArticles, setRelatedArticles] = useState<ArticleData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Toast notifikasi salin link
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [artData, allArticles] = await Promise.all([
        fetchBlogPostBySlug(slug),
        fetchPublishedBlogPosts(),
      ]);

      setArticle(artData || null);
      const related = (allArticles || [])
        .filter((a) => a.slug !== slug && String(a.id) !== slug)
        .slice(0, 3);
      setRelatedArticles(related);
    } catch (err) {
      console.error("Gagal mengambil detail artikel:", err);
      setArticle(null);
      setRelatedArticles([]);
      setLoadError("Gagal memuat artikel blog terbaru dari database.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useSupabaseRealtime(["blog_posts"], loadData);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2500);
  };

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      showToast("Tautan artikel disalin ke papan klip!");
    }
  };

  // Format tanggal Indonesia: 20 November 2026
  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr + "T06:00:00");
    const months = [
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember",
    ];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  // Loading State
  if (loading && !article) {
    return (
      <main>
        <div className="wb" style={{ padding: "60px 16px", textAlign: "center" }}>
          <div className="spin" style={{ margin: "0 auto 16px" }} />
          <p style={{ color: "var(--t2)", fontWeight: 500 }}>Memuat artikel blog...</p>
        </div>
      </main>
    );
  }

  // Not Found State
  if (!article) {
    return (
      <main>
        <div className="wb" style={{ padding: "60px 16px", textAlign: "center" }}>
          <div style={{ fontSize: "48px", marginBottom: "16px" }}>📰</div>
          <h1 style={{ fontSize: "24px", marginBottom: "12px" }}>Artikel Tidak Ditemukan</h1>
          <p style={{ color: "var(--t2)", marginBottom: "24px" }}>
            Maaf, artikel dengan judul atau tautan ini belum tersedia atau sudah tidak dipublikasikan.
          </p>
          <Link href="/blog" className="btn or">
            Kembali ke Daftar Blog
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main>
      {/* Toast Notifikasi */}
      {toastMessage && (
        <div className="toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}

      {/* Kontainer Lebar Khusus Blog (Maks. 1100 px) */}
      <div className="wb">
        {/* Banner Error jika ada kendala database */}
        {loadError && (
          <div
            style={{
              background: "#FEF2F2",
              border: "1px solid #FCA5A5",
              borderRadius: "10px",
              padding: "12px 16px",
              marginBottom: "16px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              color: "#991B1B",
              fontSize: "14px",
            }}
          >
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => loadData()}
              style={{
                background: "#EF4444",
                color: "#fff",
                border: "none",
                borderRadius: "6px",
                padding: "4px 10px",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Coba lagi
            </button>
          </div>
        )}

        {/* Remah Roti */}
        <div className="bc">
          <Link href="/">Beranda</Link> / <Link href="/blog">Blog</Link> /{" "}
          <span>{article.judul}</span>
        </div>

        {/* Gambar Utama Selebar Penuh (Hero 21/9) */}
        <div
          className={`hero ${article.gambar && article.gambar.startsWith("ph") ? article.gambar : "ph1"}`}
          role="img"
          aria-label={`Gambar utama ${article.judul}`}
        >
          {article.gambar &&
          (article.gambar.startsWith("http") ||
            article.gambar.startsWith("/") ||
            article.gambar.startsWith("data:")) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={article.gambar} alt={`Sampul ${article.judul}`} />
          ) : null}
        </div>

        {/* Kartu Artikel Putih Lebar (Maks. 960 px, margin -36px) */}
        <article className="art">
          <div>
            <span className="lb g">{article.kategori}</span>
            <span className="loc">
              {formatDate(article.tanggal_publikasi)} · {article.perkiraan_baca}{" "}
              menit baca
            </span>
          </div>

          <h1>{article.judul}</h1>

          {/* Paragraf Pembuka */}
          <p>{article.isi[0]}</p>

          {/* Paragraf Lanjutan */}
          {article.isi.slice(1).map((para, idx) => (
            <p key={idx}>{para}</p>
          ))}

          {/* Tombol Bagikan Biru */}
          <div style={{ marginTop: "24px" }}>
            <button
              type="button"
              className="btn bl"
              onClick={handleShare}
              aria-label="Bagikan artikel ini"
            >
              <Share2 size={18} aria-hidden="true" />
              Bagikan
            </button>
          </div>
        </article>

        {/* Seksi Artikel Terkait */}
        {relatedArticles.length > 0 && (
          <section className="s">
            <h2 style={{ marginBottom: "16px" }}>Artikel terkait</h2>
            <div className="grid">
              {relatedArticles.map((art, i) => (
                <BlogCard
                  key={art.id}
                  colorIndex={i}
                  article={{
                    id: art.id,
                    slug: art.slug,
                    title: art.judul,
                    category: art.kategori,
                    publishedDate: art.tanggal_publikasi,
                    readingTimeMinutes: art.perkiraan_baca,
                    summary: art.ringkasan,
                    image: art.gambar,
                  }}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
