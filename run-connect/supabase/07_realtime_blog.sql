-- ==============================================================================
-- RUN CONNECT — SKRIP 07: AKTIFKAN REALTIME UNTUK BLOG_POSTS
-- ==============================================================================
-- Keterangan:
-- Melengkapi skrip 05_realtime.sql agar perubahan artikel blog (tambah, ubah,
-- arsipkan, pulihkan, hapus) dari Dashboard Admin langsung dikirim ke halaman
-- publik (/ dan /blog) tanpa perlu refresh manual.
--
-- Aman dijalankan berulang kali (idempotent).
-- ==============================================================================

ALTER TABLE public.blog_posts REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'blog_posts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.blog_posts;
  END IF;
END $$;
