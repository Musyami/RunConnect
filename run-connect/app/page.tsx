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
import MobileLoopCarousel from "@/components/MobileLoopCarousel";
import { useAuth } from "@/context/AuthContext";
import { getEventDateBounds, isEventRegistrationOpen } from "@/lib/event-utils";
import { createUsulan } from "@/lib/actions/usulan";
import {
  fetchPublishedCounts,
  fetchPublishedEvents,
  fetchPublishedBlogPosts,
} from "@/lib/supabase/queries";
import { useSupabaseRealtime } from "@/lib/supabase/realtime";
import {
  EventData,
  ArticleData,
  sampleFAQ,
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

      // 1. Counts (hanya membaca angka nyata dari Supabase)
      if (countsRes.status === "fulfilled") {
        setCounts(countsRes.value);
      } else {
        setLoadError(true);
        setCounts({ events: 0, komunitas: 0, tempatLari: 0 });
      }

      // 2. Events (tanpa fallback ke data contoh)
      if (eventsRes.status === "fulfilled") {
        setEvents(eventsRes.value);
      } else {
        setLoadError(true);
        setEvents([]);
      }

      // 3. Blog (tanpa fallback ke data contoh)
      if (articlesRes.status === "fulfilled") {
        setArticles(articlesRes.value);
      } else {
        setLoadError(true);
        setArticles([]);
      }
    } catch {
      setLoadError(true);
      setEvents([]);
      setArticles([]);
      setCounts({ events: 0, komunitas: 0, tempatLari: 0 });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  // Pembaruan realtime saat admin menambah/mengubah/mengarsipkan/menghapus data
  useSupabaseRealtime(
    ["events", "komunitas", "tempat_lari", "blog_posts"],
    loadPublicData
  );

  // Event buka pendaftaran
  const openEvents = events.filter((e) => isEventRegistrationOpen(e));

  // Hitung rentang tanggal minggu berjalan
  const today = new Date();
  const dayOfWeek = (today.getDay() + 6) % 7; // 0 = Senin, 6 = Minggu
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - dayOfWeek);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);

  // Filter event di minggu berjalan
  const thisWeekEvents = events.filter((e) => {
    const { startDate } = getEventDateBounds(e);
    if (!startDate) return false;
    return (
      startDate >= monday &&
      startDate <= new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate(), 23, 59, 59)
    );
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

      {/* 1. Banner Carousel Besar (membaca dari Supabase header_slides secara realtime) */}
      <BannerCarousel pageKey="beranda" big={true} />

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
            <span>Gagal memuat data terbaru dari database.</span>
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

        {/* Cara Memakai Run Connect (tepat sebelum Event yang sedang buka pendaftaran) */}
        <section className="s">
          <div className="h">
            <h2>Cara memakai Run Connect</h2>
            <p className="mut" style={{ margin: "6px 0 0" }}>
              Run Connect mengumpulkan event lari, komunitas, dan tempat lari di
              Surabaya dalam satu tempat.
            </p>
          </div>
          <div className="how">
            <div className="box">
              <div className="stp">
                <b>1</b>
                <h3>Cari event</h3>
              </div>
              <p>Lihat jadwal, jarak, dan biaya event lari di Surabaya.</p>
              <Link className="btn sm" href="/event">
                Lihat Event
              </Link>
            </div>
            <div className="box">
              <div className="stp">
                <b>2</b>
                <h3>Temukan komunitas</h3>
              </div>
              <p>Kenali komunitas lari dan jadwal latihannya di areamu.</p>
              <Link className="btn sm" href="/komunitas">
                Lihat Komunitas
              </Link>
            </div>
            <div className="box">
              <div className="stp">
                <b>3</b>
                <h3>Cari tempat lari</h3>
              </div>
              <p>Buka peta tempat lari lengkap dengan keramaian dan jam buka.</p>
              <Link className="btn sm" href="/tempat-lari">
                Buka Peta
              </Link>
            </div>
            <div className="box">
              <div className="stp">
                <b>4</b>
                <h3>Simpan atau usulkan</h3>
              </div>
              <p>
                Masuk dengan Google untuk menyimpan event atau mengusulkan data
                yang belum ada.
              </p>
              <Link className="btn sm" href="/daftar/event">
                Usulkan Data
              </Link>
            </div>
          </div>
        </section>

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
            events.length === 0 ? (
              <div className="empty">
                <h3>Belum ada data</h3>
                <p>
                  Belum ada event di Run Connect. Punya info event lari? Usulkan
                  lewat tombol di bawah.
                </p>
                <Link className="btn" href="/daftar/event">
                  Usulkan Event
                </Link>
              </div>
            ) : (
              <div className="empty">
                <p>Belum ada yang cocok untuk bagian ini.</p>
              </div>
            )
          ) : (
            <MobileLoopCarousel className="grid cr">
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
                    poster: ev.poster,
                  }}
                />
              ))}
            </MobileLoopCarousel>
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
            events.length === 0 ? (
              <div className="empty">
                <h3>Belum ada data</h3>
                <p>
                  Belum ada event di Run Connect. Punya info event lari? Usulkan
                  lewat tombol di bawah.
                </p>
                <Link className="btn" href="/daftar/event">
                  Usulkan Event
                </Link>
              </div>
            ) : (
              <div className="empty">
                <p>Belum ada yang cocok untuk bagian ini.</p>
              </div>
            )
          ) : (
            <MobileLoopCarousel className="grid cr">
              {thisWeekEvents.slice(0, 6).map((ev, i) => (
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
                    poster: ev.poster,
                  }}
                />
              ))}
            </MobileLoopCarousel>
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
          ) : articles.length === 0 ? (
            <div className="empty">
              <h3>Belum ada data</h3>
              <p>
                Belum ada artikel di Run Connect. Punya topik yang ingin dibahas?
                Kirim usulan lewat formulir saran di Beranda.
              </p>
              <a className="btn" href="#usulan">
                Kirim Usulan
              </a>
            </div>
          ) : (
            <MobileLoopCarousel className="grid cr l3">
              {articles.slice(0, 6).map((art, i) => (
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
            </MobileLoopCarousel>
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
            <div className="mailc" id="usulan">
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
