-- ==============================================================================
-- RUN CONNECT — SKRIP 04: STORAGE BUCKET DAN ATURAN AKSES MEDIA
-- ==============================================================================
-- Keterangan:
-- Skrip ini menyiapkan bucket penyimpanan file gambar (poster event, foto komunitas,
-- foto tempat lari, dan gambar sampul blog):
-- 1. Bucket: 'media' (akses publik untuk membaca).
-- 2. Batas ukuran berkas: Maksimal 5 MB (5.242.880 bytes).
-- 3. Format diizinkan: PNG, JPG/JPEG, WEBP (MIME: image/png, image/jpeg, image/webp).
-- 4. Keamanan unggah: Hanya pengguna terdaftar yang tidak diblokir yang dapat mengunggah.
-- 5. Pengelolaan berkas: Hanya pemilik berkas atau admin yang boleh memperbarui/menghapus.
--
-- Aman dijalankan berulang kali (idempotent).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. PEMBUATAN BUCKET: 'media'
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'media',
  'media',
  true,
  5242880, -- 5 MB
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ------------------------------------------------------------------------------
-- 2. ROW LEVEL SECURITY (RLS) PADA storage.objects
-- Catatan: RLS pada storage.objects sudah aktif secara default di Supabase,
-- sehingga kita tidak perlu (dan dilarang) menjalankan ALTER TABLE storage.objects.
-- ------------------------------------------------------------------------------

-- Policy 1: Publik dapat melihat/mengunduh gambar di bucket 'media'
DROP POLICY IF EXISTS "media_public_select" ON storage.objects;
CREATE POLICY "media_public_select" ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'media'
  );

-- Policy 2: Pengguna login yang tidak diblokir dapat mengunggah gambar
DROP POLICY IF EXISTS "media_authenticated_insert" ON storage.objects;
CREATE POLICY "media_authenticated_insert" ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'media' 
    AND auth.role() = 'authenticated'
    AND NOT public.is_diblokir()
  );

-- Policy 3: Pemilik berkas atau admin dapat mengubah gambar
DROP POLICY IF EXISTS "media_owner_or_admin_update" ON storage.objects;
CREATE POLICY "media_owner_or_admin_update" ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'media'
    AND (auth.uid() = owner OR public.is_admin())
  )
  WITH CHECK (
    bucket_id = 'media'
    AND (auth.uid() = owner OR public.is_admin())
  );

-- Policy 4: Pemilik berkas atau admin dapat menghapus gambar
DROP POLICY IF EXISTS "media_owner_or_admin_delete" ON storage.objects;
CREATE POLICY "media_owner_or_admin_delete" ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'media'
    AND (auth.uid() = owner OR public.is_admin())
  );
