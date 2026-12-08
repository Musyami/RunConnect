"use client";

// app/blog/page.tsx
// Halaman Daftar Artikel Blog sesuai prototipe reference/Run_Connect.html baris 309 dan PRD.
// Menyajikan banner carousel, chip kategori (Semua, Panduan, Tips, Cerita), dan grid kartu blog.

import React, { useState, useMemo, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import BannerCarousel from "@/components/BannerCarousel";
import { Chips } from "@/components/FilterBar";
import BlogCard from "@/components/BlogCard";
import Pagination, { useCardsPerPage } from "@/components/Pagination";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/StateDisplay";
import { ArticleData } from "@/data";
import { fetchPublishedBlogPosts } from "@/lib/supabase/queries";
import { useSupabaseRealtime } from "@/lib/supabase/realtime";
import { trackFilter } from "@/lib/track";

const CATEGORY_CHIPS = ["Semua", "Panduan", "Tips", "Cerita"];

export default function BlogPage() {
  const router = useRouter();
  const [articles, setArticles] = useState<ArticleData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState("Semua");
  const perPage = useCardsPerPage();
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchPublishedBlogPosts();
      setArticles(data || []);
    } catch (err) {
      console.error("Gagal mengambil blog posts dari database:", err);
      setArticles([]);
      setLoadError("Gagal memuat artikel blog terbaru dari database.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useSupabaseRealtime(["blog_posts"], loadData);

  // Filter artikel berdasarkan kategori
  const filteredArticles = useMemo(() => {
    if (selectedCategory === "Semua") {
      return articles;
    }
    return articles.filter((art) => art.kategori === selectedCategory);
  }, [articles, selectedCategory]);

  return (
    <main>
      {/* Banner Carousel Blog (membaca dari Supabase header_slides secara realtime) */}
      <BannerCarousel pageKey="blog" />

      <div className="w">
        <section className="s">
          <h2 style={{ marginBottom: "6px" }}>Blog</h2>
          <p className="dsc">
            Panduan, tips, dan cerita seputar lari. Pilih salah satu kartu, lalu
            klik Lihat Selengkapnya untuk membaca artikelnya.
          </p>

          {/* Banner Error jika database terkendala */}
          {loadError && (
            <div
              style={{
                background: "#FEF2F2",
                border: "1px solid #FCA5A5",
                borderRadius: "10px",
                padding: "12px 16px",
                marginBottom: "20px",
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
                  padding: "6px 12px",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Coba lagi
              </button>
            </div>
          )}

          {/* Chip Kategori Blog */}
          <Chips
            items={CATEGORY_CHIPS}
            selectedItem={selectedCategory}
            onSelect={(val) => {
              setSelectedCategory(val);
              trackFilter("/blog", "kategori", val);
            }}
          />

          {/* Grid Kartu Blog */}
          <div id="lst" />
          {loading ? (
            <LoadingSkeleton count={6} />
          ) : loadError && articles.length === 0 ? (
            <ErrorState message={loadError} onRetry={loadData} />
          ) : filteredArticles.length > 0 ? (() => {
            const totalPages = Math.max(1, Math.ceil(filteredArticles.length / perPage));
            const safePage = Math.min(currentPage, totalPages);
            const pagedArticles = filteredArticles.slice(
              (safePage - 1) * perPage,
              safePage * perPage
            );
            return (
              <>
                <div className="grid">
                  {pagedArticles.map((art, i) => (
                    <BlogCard
                      key={art.id}
                      colorIndex={(safePage - 1) * perPage + i}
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
                <Pagination
                  totalItems={filteredArticles.length}
                  currentPage={safePage}
                  perPage={perPage}
                  onPageChange={setCurrentPage}
                />
              </>
            );
          })() : articles.length === 0 ? (
            <EmptyState
              title="Belum ada data"
              message="Belum ada artikel di Run Connect. Punya topik yang ingin dibahas? Kirim usulan lewat formulir saran di Beranda."
              actionText="Kirim Usulan"
              onAction={() => router.push("/#usulan")}
            />
          ) : (
            <EmptyState
              title="Belum ada artikel di kategori ini"
              message="Pilih kategori lain untuk membaca panduan, tips, dan cerita seputar lari."
              actionText="Lihat Semua Kategori"
              onAction={() => setSelectedCategory("Semua")}
            />
          )}
        </section>
      </div>
    </main>
  );
}
