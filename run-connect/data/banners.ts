// data/banners.ts
// Data slide header bawaan per halaman sesuai isi awal header_slides (08_formulir_header.sql)
// dan BANNER_AWAL di prototype/Run_Connect_Admin.html:
// Beranda 3 slide, Event 2, Komunitas 2, Tempat Lari 2, Blog 2.

export type HeaderPageKey =
  | "beranda"
  | "event"
  | "komunitas"
  | "tempat-lari"
  | "blog";

export interface BannerSlide {
  id?: number;
  urutan?: number;
  poster?: string;
  title: string;
  description: string;
  buttonText: string;
  buttonHref: string;
  bgMode?: "warna" | "gambar";
  bgImage?: string;
}

export const HEADER_PAGE_KEYS: HeaderPageKey[] = [
  "beranda",
  "event",
  "komunitas",
  "tempat-lari",
  "blog",
];

const TEMPAT_LARI_DEFAULT_SLIDES: BannerSlide[] = [
  {
    poster: "",
    title: "Kampus ITS Sukolilo",
    description: "Sepi dan luas untuk latihan pagi.",
    buttonText: "Lihat di peta",
    buttonHref: "/tempat-lari",
    bgMode: "warna",
    bgImage: "",
  },
  {
    poster: "",
    title: "Wonorejo Mangrove",
    description: "Udara segar dan rute teduh.",
    buttonText: "Lihat di peta",
    buttonHref: "/tempat-lari",
    bgMode: "warna",
    bgImage: "",
  },
];

export const sampleBanners: Record<string, BannerSlide[]> = {
  beranda: [
    {
      poster: "",
      title: "Temukan event lari di Surabaya",
      description: "Semua jadwal dan komunitas dalam satu tempat.",
      buttonText: "Lihat Event",
      buttonHref: "/event",
      bgMode: "warna",
      bgImage: "",
    },
    {
      poster: "",
      title: "Cari teman latihan sepacemu",
      description: "Kenali komunitas lari di sekitarmu.",
      buttonText: "Lihat Komunitas",
      buttonHref: "/komunitas",
      bgMode: "warna",
      bgImage: "",
    },
    {
      poster: "",
      title: "Lari di tempat yang nyaman",
      description: "Peta tempat lari lengkap dengan tingkat keramaian.",
      buttonText: "Buka Peta",
      buttonHref: "/tempat-lari",
      bgMode: "warna",
      bgImage: "",
    },
  ],
  event: [
    {
      poster: "",
      title: "ITS Fun Run 5K",
      description: "Lari santai di Kampus ITS, gratis.",
      buttonText: "Lihat detail",
      buttonHref: "/event/its-fun-run-5k",
      bgMode: "warna",
      bgImage: "",
    },
    {
      poster: "",
      title: "Trail Run Putat",
      description: "28 November, pendaftaran dibuka.",
      buttonText: "Lihat detail",
      buttonHref: "/event/trail-run-putat",
      bgMode: "warna",
      bgImage: "",
    },
  ],
  komunitas: [
    {
      poster: "",
      title: "ITS Running Club",
      description: "Latihan rutin Selasa dan Kamis.",
      buttonText: "Lihat profil",
      buttonHref: "/komunitas/its-running-club",
      bgMode: "warna",
      bgImage: "",
    },
    {
      poster: "",
      title: "Surabaya Sunrise Runners",
      description: "Lari pagi santai untuk pemula.",
      buttonText: "Lihat profil",
      buttonHref: "/komunitas/surabaya-sunrise-runners",
      bgMode: "warna",
      bgImage: "",
    },
  ],
  "tempat-lari": TEMPAT_LARI_DEFAULT_SLIDES,
  tempat: TEMPAT_LARI_DEFAULT_SLIDES,
  blog: [
    {
      poster: "",
      title: "Panduan lari pertama untuk pemula",
      description: "Mulai dari jarak 3K.",
      buttonText: "Baca artikel",
      buttonHref: "/blog/panduan-lari-pertama-untuk-pemula",
      bgMode: "warna",
      bgImage: "",
    },
    {
      poster: "",
      title: "5 rute sepi di Surabaya",
      description: "Cocok untuk latihan pagi.",
      buttonText: "Baca artikel",
      buttonHref: "/blog/5-rute-sepi-di-surabaya",
      bgMode: "warna",
      bgImage: "",
    },
  ],
};
