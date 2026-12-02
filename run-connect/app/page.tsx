"use client";

// app/page.tsx
// Halaman Beranda Run Connect sesuai spesifikasi PRD2 dan prototipe reference/Run_Connect.html.
// Membaca data berstatus 'dipublikasikan' dari Supabase database untuk:
// 1. Tiga kartu angka persis (Event, Komunitas, Tempat Lari)
// 2. Event yang buka pendaftaran
// 3. Event minggu ini
// 4. Komunitas lari
// 5. Tempat lari
// 6. Blog terbaru
// Mempertahankan banner statis, FAQ, dan form Usulan Website.

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import BannerCarousel from "@/components/BannerCarousel";
import EventCard from "@/components/EventCard";
import BlogCard from "@/components/BlogCard";
import { useAuth } from "@/context/AuthContext";
import { createUsulan } from "@/lib/actions/usulan";
import {
  fetchPublishedCounts,
  fetchPublishedEvents,
  fetchPublishedBlogPosts,
} from "@/lib/supabase/queries";
import {
  EventData,
  ArticleData,
  getSampleEvents,
  sampleKomunitas,
  sampleTempatLari,
  sampleArticles,
  sampleFAQ,
  sampleBanners,
} from "@/data";

export default function BerandaPage() {
  const router = useRouter();
  const { user } = useAuth();

  // State data dari database
  const [counts, setCounts] = useState<{ events: number; komunitas: number; tempatLari: number }>({
    events: 0,
    komunitas: 0,
    tempatLari: 0,
  });
  const [events, setEvents] = useState<EventData[]>([]);
  const [articles, setArticles] = useState<ArticleData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // Fungsi muat data publik dari Supabase
  const loadPublicData = useCallback(async () => {
    setLoading(true);
    setLoadError(false);

    try {
      const [countsRes, eventsRes, articlesRes] =
        await Promise.allSettled([
          fetchPublishedCounts(),
          fetchPublishedEvents(),
          fetchPublishedBlogPosts(),
        ]);

      // 1. Counts
      if (countsRes.status === "fulfilled" && (countsRes.value.events > 0 || countsRes.value.komunitas > 0)) {
        setCounts(countsRes.value);
      } else {
        // Fallback bila database belum di-seed
        setCounts({
          events: 15,
          komunitas: sampleKomunitas.length,
          tempatLari: sampleTempatLari.length,
        });
      }

      // 2. Events
      if (eventsRes.status === "fulfilled" && eventsRes.value.length > 0) {
        setEvents(eventsRes.value);
      } else {
        setEvents(getSampleEvents());
      }

      // 3. Blog
      if (articlesRes.status === "fulfilled" && articlesRes.value.length > 0) {
        setArticles(articlesRes.value);
      } else {
        setArticles(sampleArticles);
      }
    } catch {
      setLoadError(true);
      // Gunakan data fallback
      setEvents(getSampleEvents());
      setArticles(sampleArticles);
      setCounts({
        events: 15,
        komunitas: sampleKomunitas.length,
        tempatLari: sampleTempatLari.length,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  // Event buka pendaftaran
  const openEvents = events.filter((e) => e.status === "buka");

  // Hitung rentang tanggal minggu berjalan
  const today = new Date();
  const dayOfWeek = (today.getDay() + 6) % 7; // 0 = Senin, 6 = Minggu
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - dayOfWeek);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);

  // Filter event di minggu berjalan
  const thisWeekEvents = events.filter((e) => {
    const d = new Date(e.tgl_mulai);
    return d >= monday && d <= new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate(), 23, 59, 59);
  });

  // Format tanggal Indonesia: Senin, 23 November 2026
  const formatFullDate = (d: Date) => {
    return d.toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  };

  // State untuk FAQ (akordeon, hanya 1 terbuka pada satu waktu)
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);

  // State Form Usulan Website
  const [usulanSubjek, setUsulanSubjek] = useState("");
  const [usulanIsi, setUsulanIsi] = useState("");
  const [usulanError, setUsulanError] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2500);
  };

  // Cek apakah ada draf atau usulan terkirim setelah login
  useEffect(() => {
    try {
      if (sessionStorage.getItem("rc-dr-sent")) {
        showToast("Usulan terkirim");
        sessionStorage.removeItem("rc-dr-sent");
      }
      const dr = sessionStorage.getItem("rc-dr");
      if (dr) {
        const parsed = JSON.parse(dr);
        if (parsed.sub) setUsulanSubjek(parsed.sub);
        if (parsed.isi) setUsulanIsi(parsed.isi);
      }
    } catch {}
  }, []);

  const toggleFaq = (index: number) => {
    setOpenFaqIndex((prev) => (prev === index ? null : index));
  };

  const handleKirimUsulan = async () => {
    if (!usulanSubjek.trim() || !usulanIsi.trim()) {
      setUsulanError(true);
      return;
    }
    setUsulanError(false);

    if (user) {
      try {
        const res = await createUsulan({
          jenis: "usulan_website",
          subjek: usulanSubjek,
          isi: usulanIsi,
        });

        if (res.success) {
          setUsulanSubjek("");
          setUsulanIsi("");
          try {
            sessionStorage.removeItem("rc-dr");
          } catch {}
          showToast("Usulan terkirim");
        } else {
          showToast(res.error || "Gagal mengirim usulan.");
        }
      } catch {
        showToast("Terjadi kendala jaringan saat mengirim usulan.");
      }
    } else {
      try {
        sessionStorage.setItem(
          "rc-dr",
          JSON.stringify({ sub: usulanSubjek, isi: usulanIsi })
        );
      } catch {}
      router.push("/masuk?role=lari&return=%2F");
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

      {/* 1. Banner Carousel Besar */}
      <BannerCarousel slides={sampleBanners.beranda} big={true} />

      <div className="w">
        {/* Banner Galat Koneksi (bila gagal dan ada tombol coba lagi) */}
        {loadError && (
          <div
            style={{
              background: "#FDE7E7",
              color: "#B3261E",
              padding: "12px 18px",
              borderRadius: "12px",
              marginTop: "16px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "10px",
            }}
          >
            <span>Gagal memuat pembaruan data dari database. Menampilkan data cadangan.</span>
            <button
              type="button"
              className="btn sm"
              style={{ background: "#B3261E" }}
              onClick={loadPublicData}
            >
              Coba Lagi
            </button>
          </div>
        )}

        {/* 2. Strip Statistik Oranye (angka persis tanpa tanda +) */}
        <div className="ss">
          <div>
            <span>
              <b>{counts.events}</b>
              Event
            </span>
          </div>
          <div>
            <span>
              <b>{counts.komunitas}</b>
              Komunitas
            </span>
          </div>
          <div>
            <span>
              <b>{counts.tempatLari}</b>
              Tempat Lari
            </span>
          </div>
        </div>

        {/* 3. Event yang sedang buka pendaftaran */}
        <section className="s">
          <div className="h">
            <h2>Event yang sedang buka pendaftaran</h2>
            <p className="mut" style={{ margin: "6px 0 0" }}>
              Total {openEvents.length} event sedang buka pendaftaran
            </p>
          </div>
          {loading ? (
            <div className="empty">Memuat event...</div>
          ) : openEvents.length === 0 ? (
            <div className="empty">Belum ada event yang buka pendaftaran saat ini.</div>
          ) : (
            <div className="grid">
              {openEvents.slice(0, 6).map((ev, i) => (
                <EventCard
                  key={ev.id}
                  colorIndex={i}
                  event={{
                    id: ev.id,
                    slug: ev.slug,
                    title: ev.judul,
                    date: ev.tgl_mulai,
                    category: ev.jenis,
                    location: ev.alamat,
                    area: ev.area,
                    distances: ev.kategori_jarak.join(" · "),
                    price: ev.biaya[0]?.nominal ?? 0,
                    isOpen: ev.status === "buka",
                  }}
                />
              ))}
            </div>
          )}
          <div className="mid">
            <Link href="/event" className="btn">
              Lihat Semua Event
            </Link>
          </div>
        </section>

        {/* 4. Jadwal Event Minggu Ini */}
        <section className="s" style={{ paddingTop: 0 }}>
          <div className="h">
            <h2>Jadwal event minggu ini</h2>
            <p className="mut" style={{ margin: "6px 0 0" }}>
              {formatFullDate(monday)} – {formatFullDate(sunday)}
            </p>
          </div>
          {loading ? (
            <div className="empty">Memuat jadwal minggu ini...</div>
          ) : thisWeekEvents.length === 0 ? (
            <div className="empty">Tidak ada event lari yang dijadwalkan minggu ini.</div>
          ) : (
            <div className="grid">
              {thisWeekEvents.map((ev, i) => (
                <EventCard
                  key={ev.id}
                  colorIndex={i}
                  event={{
                    id: ev.id,
                    slug: ev.slug,
                    title: ev.judul,
                    date: ev.tgl_mulai,
                    category: ev.jenis,
                    location: ev.alamat,
                    area: ev.area,
                    distances: ev.kategori_jarak.join(" · "),
                    price: ev.biaya[0]?.nominal ?? 0,
                    isOpen: ev.status === "buka",
                  }}
                />
              ))}
            </div>
          )}
          <div className="mid">
            <Link href="/event/minggu-ini" className="btn">
              Lihat Semua
            </Link>
          </div>
        </section>
      </div>

      {/* 5. Seksi Komunitas (dengan latar hijau muda dan gelombang bertepi) */}
      <svg
        className="wv"
        viewBox="0 0 1440 40"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 22Q180 0 360 22T720 22T1080 22T1440 22V40H0Z"
          fill="var(--gl)"
        />
      </svg>

      <div className="band">
        <div className="w">
          <div className="kom">
            {/* Kolom Kiri: Teks Ajakan & Poin */}
            <div>
              <span className="pl2">Komunitas Lari</span>
              <h2>Mau lari bareng biar lebih semangat?</h2>
              <p className="mut">
                Yuk kenali komunitas lari di Surabaya dan gabung yang paling cocok
                denganmu.
              </p>
              <ul className="ck">
                <li>Temukan komunitas di areamu</li>
                <li>Lihat jadwal latihan, jarak, dan pace</li>
                <li>Terbuka untuk umum atau khusus</li>
              </ul>
              <Link href="/komunitas" className="btn gr">
                Lihat Komunitas Lari
              </Link>
            </div>

            {/* Kolom Kanan: Kolase Foto Miring Bertumpuk */}
            <div className="col">
              <div className="p ph1">👥</div>
              <div className="p ph2">👟</div>
              <div className="p ph3">🤝</div>
              <span className="bd">{counts.komunitas} komunitas</span>
            </div>
          </div>
        </div>
      </div>

      <svg
        className="wv f"
        viewBox="0 0 1440 40"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 22Q180 0 360 22T720 22T1080 22T1440 22V40H0Z"
          fill="var(--gl)"
        />
      </svg>

      <div className="w">
        {/* 6. Seksi Tempat Lari (Panel Gradien Biru dengan Ilustrasi Peta SVG) */}
        <section className="s">
          <div className="mpn">
            {/* Ilustrasi Peta SVG dengan Tiga Pin Goyang */}
            <div className="il">
              <svg
                viewBox="0 0 400 260"
                role="img"
                aria-label="Ilustrasi peta tempat lari Surabaya"
              >
                <g stroke="rgba(255,255,255,0.18)" strokeWidth="2">
                  <path d="M0 60H400M0 130H400M0 200H400M80 0V260M180 0V260M300 0V260" />
                </g>
                <path
                  d="M20 230C110 190 170 130 380 50"
                  stroke="#FF9A3D"
                  strokeWidth="6"
                  fill="none"
                  strokeDasharray="2 12"
                  strokeLinecap="round"
                />
                <g transform="translate(100 170)">
                  <g className="wob" style={{ animationDelay: "0s" }}>
                    <path
                      d="M0 0C-14-18-14-36 0-36S14-18 0 0Z"
                      fill="#1FA85A"
                      stroke="#fff"
                      strokeWidth="3"
                    />
                    <circle cy="-24" r="4" fill="#fff" />
                  </g>
                </g>
                <g transform="translate(200 110)">
                  <g className="wob" style={{ animationDelay: "0.6s" }}>
                    <path
                      d="M0 0C-14-18-14-36 0-36S14-18 0 0Z"
                      fill="#1D63D8"
                      stroke="#fff"
                      strokeWidth="3"
                    />
                    <circle cy="-24" r="4" fill="#fff" />
                  </g>
                </g>
                <g transform="translate(300 150)">
                  <g className="wob" style={{ animationDelay: "1.2s" }}>
                    <path
                      d="M0 0C-14-18-14-36 0-36S14-18 0 0Z"
                      fill="#E85D04"
                      stroke="#fff"
                      strokeWidth="3"
                    />
                    <circle cy="-24" r="4" fill="#fff" />
                  </g>
                </g>
              </svg>
            </div>

            <div>
              <span className="pl2">Tempat Lari</span>
              <h2>Bingung cari tempat lari yang cocok di sekitar Surabaya?</h2>
              <p>
                Yuk lihat peta tempat lari dengan tingkat keramaian, jam buka, dan
                parkir.
              </p>
              <Link href="/tempat-lari" className="btn">
                Buka Peta Tempat Lari
              </Link>
            </div>
          </div>
        </section>

        {/* 7. Seksi Daftarkan */}
        <section className="s" style={{ paddingTop: 0 }}>
          <div className="pst">
            <div>
              <span className="rb">
                Event atau komunitasmu belum ada di Run Connect?
              </span>
            </div>

            <div>
              <div className="stp">
                <b>1</b>
                <span>Masuk dengan Google sebagai Mitra</span>
              </div>
              <div className="stp">
                <b>2</b>
                <span>Isi formulir</span>
              </div>
              <div className="stp">
                <b>3</b>
                <span>Diperiksa tim lalu tayang</span>
              </div>
              <Link
                href="/daftar/event"
                className="btn"
                style={{ marginTop: "8px" }}
              >
                + Daftarkan
              </Link>
            </div>
          </div>
        </section>

        {/* 8. Blog Terbaru */}
        <section className="s">
          <div className="h" style={{ textAlign: "center" }}>
            <span className="pl2">Artikel Terbaru</span>
            <h2>Blog terbaru</h2>
          </div>
          {loading ? (
            <div className="empty">Memuat artikel terbaru...</div>
          ) : (
            <div className="grid">
              {articles.slice(0, 3).map((art, i) => (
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
          )}
        </section>

        {/* 9. FAQ & Form Usulan Website */}
        <section className="s">
          <div className="faqrow">
            {/* Kolom Kiri: FAQ Akordeon */}
            <div>
              <div className="h">
                <span className="pl2">Pertanyaan Umum</span>
                <h2>Ada pertanyaan?</h2>
              </div>
              <div className="faq">
                {sampleFAQ.map((item, index) => {
                  const isOpen = openFaqIndex === index;
                  return (
                    <div className={`fq ${isOpen ? "open" : ""}`} key={index}>
                      <button
                        type="button"
                        onClick={() => toggleFaq(index)}
                        aria-expanded={isOpen}
                      >
                        {item.pertanyaan}
                        <span>{isOpen ? "−" : "+"}</span>
                      </button>
                      <div className="fa">{item.jawaban}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Kolom Kanan: Form Usulan Website bergaya surat Gmail */}
            <div className="mailc">
              <h2>Punya saran untuk website ini?</h2>
              <div className="mrow">
                <b>Kepada</b>
                <span>Tim Run Connect</span>
              </div>
              <div className="mrow">
                <b>Dari</b>
                <span>
                  {user ? `${user.name} <${user.email}>` : "Belum masuk"}
                </span>
              </div>
              <div className="mrow">
                <b>Subjek</b>
                <input
                  type="text"
                  placeholder="Subjek"
                  aria-label="Subjek"
                  value={usulanSubjek}
                  onChange={(e) => {
                    setUsulanSubjek(e.target.value);
                    if (usulanError) setUsulanError(false);
                  }}
                />
              </div>

              <textarea
                rows={8}
                placeholder="Tulis saranmu di sini..."
                aria-label="Isi pesan"
                value={usulanIsi}
                onChange={(e) => {
                  setUsulanIsi(e.target.value);
                  if (usulanError) setUsulanError(false);
                }}
              />

              {usulanError && (
                <div className="err" style={{ display: "block" }}>
                  Subjek dan isi pesan wajib diisi.
                </div>
              )}

              <div className="fbar">
                <button
                  type="button"
                  className="btn"
                  onClick={handleKirimUsulan}
                >
                  {user ? "Kirim" : "Kirim dengan Google"}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
