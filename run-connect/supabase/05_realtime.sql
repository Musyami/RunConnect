-- ==============================================================================
-- RUN CONNECT — SKRIP 05: PUBLIKASI REALTIME
-- ==============================================================================
-- Keterangan:
-- Skrip ini mendaftarkan tabel-tabel interaktif ke dalam publikasi Realtime Supabase
-- (`supabase_realtime`) sehingga perubahan data (INSERT, UPDATE, DELETE) dapat
-- langsung diterima oleh browser pengguna dan dashboard admin tanpa perlu memuat ulang
-- halaman (refresh), sesuai spesifikasi PRD2:
-- 1. submissions  : Antrean pengajuan event, komunitas, dan tempat lari.
-- 2. usulan       : Usulan website dari Beranda, saran perubahan, dan koreksi data.
-- 3. events       : Katalog event lari.
-- 4. komunitas    : Direktori komunitas lari.
-- 5. tempat_lari  : Direktori tempat lari.
--
-- Aman dijalankan berulang kali (idempotent).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. AKTIFKAN REPLICA IDENTITY FULL
-- Memastikan seluruh kolom data dikirimkan pada event UPDATE dan DELETE
-- ------------------------------------------------------------------------------
ALTER TABLE public.submissions REPLICA IDENTITY FULL;
ALTER TABLE public.usulan REPLICA IDENTITY FULL;
ALTER TABLE public.events REPLICA IDENTITY FULL;
ALTER TABLE public.komunitas REPLICA IDENTITY FULL;
ALTER TABLE public.tempat_lari REPLICA IDENTITY FULL;

-- ------------------------------------------------------------------------------
-- 2. DAFTARKAN TABEL KE PUBLIKASI supabase_realtime
-- Menggunakan blok pengecekan agar tidak error bila tabel sudah terdaftar
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  -- Daftarkan submissions
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
    AND schemaname = 'public' 
    AND tablename = 'submissions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.submissions;
  END IF;

  -- Daftarkan usulan
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
    AND schemaname = 'public' 
    AND tablename = 'usulan'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.usulan;
  END IF;

  -- Daftarkan events
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
    AND schemaname = 'public' 
    AND tablename = 'events'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.events;
  END IF;

  -- Daftarkan komunitas
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
    AND schemaname = 'public' 
    AND tablename = 'komunitas'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.komunitas;
  END IF;

  -- Daftarkan tempat_lari
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
    AND schemaname = 'public' 
    AND tablename = 'tempat_lari'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.tempat_lari;
  END IF;
END $$;
