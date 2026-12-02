"use client";

// app/blog/page.tsx
// Halaman Daftar Artikel Blog sesuai prototipe reference/Run_Connect.html baris 309 dan PRD.
// Menyajikan banner carousel, chip kategori (Semua, Panduan, Tips, Cerita), dan grid kartu blog.

import React, { useState, useMemo, useEffect, useCallback } from "react";
import BannerCarousel from "@/components/BannerCarousel";
import { Chips } from "@/components/FilterBar";
import BlogCard from "@/components/BlogCard";
import { EmptyState, LoadingSkeleton } from "@/components/StateDisplay";
import { sampleArticles, sampleBanners, ArticleData } from "@/data";
import { fetchPublishedBlogPosts } from "@/lib/supabase/queries";
import { trackFilter } from "@/lib/track";

const CATEGORY_CHIPS = ["Semua", "Panduan", "Tips", "Cerita"];

export default function BlogPage() {
  const [articles, setArticles] = useState<ArticleData[]>(sampleArticles);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState("Semua");

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchPublishedBlogPosts();
      if (data && data.length > 0) {
        setArticles(data);
      }
    } catch (err) {
      console.error("Gagal mengambil blog posts dari database:", err);
      setLoadError("Gagal memuat artikel blog terbaru dari database.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Filter artikel berdasarkan kategori
  const filteredArticles = useMemo(() => {
    if (selectedCategory === "Semua") {
      return articles;
    }
    return articles.filter((art) => art.kategori === selectedCategory);
  }, [articles, selectedCategory]);

  return (
    <main>
      {/* Banner Carousel Blog */}
      <BannerCarousel slides={sampleBanners.blog} />

      <div className="w">
        <section className="s">
          <h2 style={{ marginBottom: "12px" }}>Blog</h2>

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
          {loading ? (
            <LoadingSkeleton count={6} />
          ) : filteredArticles.length > 0 ? (
            <div className="grid">
              {filteredArticles.map((art, i) => (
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
                  }}
                />
              ))}
            </div>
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
