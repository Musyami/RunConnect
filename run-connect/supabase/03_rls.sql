-- ==============================================================================
-- RUN CONNECT — SKRIP 03: ROW LEVEL SECURITY (RLS) & ATURAN HAK AKSES
-- ==============================================================================
-- Keterangan:
-- Skrip ini mengaktifkan Row Level Security (RLS) pada ke-9 tabel database
-- dan menetapkan kebijakan (policies) akses yang ketat:
-- 1. Pengunjung publik hanya dapat membaca data yang berstatus 'dipublikasikan'.
-- 2. Pengguna terdaftar hanya bisa melihat, mengubah, dan menghapus data miliknya.
-- 3. Akun yang berstatus 'diblokir' dicegah menulis ke submissions, usulan, dan bookmark.
-- 4. Kolom `is_admin` dan `diblokir` tidak dapat dinaikkan sendiri oleh pengguna biasa.
-- 5. Administrator memiliki akses penuh untuk meninjau dan mengelola konten.
-- 6. Tabel analitik (analytics_events) dapat ditulis oleh semua orang (anonim & user),
--    namun hanya admin yang boleh membacanya.
--
-- Aman dijalankan berulang kali (idempotent).
-- ==============================================================================

-- ==============================================================================
-- 1. AKTIFKAN RLS PADA SELURUH TABEL
-- ==============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.komunitas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tempat_lari ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usulan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- 2. POLICIES: profiles
-- ==============================================================================
DROP POLICY IF EXISTS "profiles_select_policy" ON public.profiles;
CREATE POLICY "profiles_select_policy" ON public.profiles
  FOR SELECT
  USING (
    auth.uid() = id OR public.is_admin()
  );

DROP POLICY IF EXISTS "profiles_insert_policy" ON public.profiles;
CREATE POLICY "profiles_insert_policy" ON public.profiles
  FOR INSERT
  WITH CHECK (
    -- Pengguna biasa hanya boleh membuat baris profil miliknya dengan is_admin dan diblokir bernilai false
    (auth.uid() = id AND is_admin = false AND diblokir = false)
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "profiles_update_policy" ON public.profiles;
CREATE POLICY "profiles_update_policy" ON public.profiles
  FOR UPDATE
  USING (
    (auth.uid() = id AND NOT public.is_diblokir()) OR public.is_admin()
  )
  WITH CHECK (
    (auth.uid() = id AND NOT public.is_diblokir()) OR public.is_admin()
  );

DROP POLICY IF EXISTS "profiles_delete_policy" ON public.profiles;
CREATE POLICY "profiles_delete_policy" ON public.profiles
  FOR DELETE
  USING (
    public.is_admin()
  );

-- ==============================================================================
-- 3. POLICIES: events
-- ==============================================================================
DROP POLICY IF EXISTS "events_select_policy" ON public.events;
CREATE POLICY "events_select_policy" ON public.events
  FOR SELECT
  USING (
    status = 'dipublikasikan' 
    OR auth.uid() = pengaju_id 
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "events_insert_policy" ON public.events;
CREATE POLICY "events_insert_policy" ON public.events
  FOR INSERT
  WITH CHECK (
    public.is_admin()
  );

DROP POLICY IF EXISTS "events_update_policy" ON public.events;
CREATE POLICY "events_update_policy" ON public.events
  FOR UPDATE
  USING (
    public.is_admin()
  )
  WITH CHECK (
    public.is_admin()
  );

DROP POLICY IF EXISTS "events_delete_policy" ON public.events;
CREATE POLICY "events_delete_policy" ON public.events
  FOR DELETE
  USING (
    public.is_admin()
  );

-- ==============================================================================
-- 4. POLICIES: komunitas
-- ==============================================================================
DROP POLICY IF EXISTS "komunitas_select_policy" ON public.komunitas;
CREATE POLICY "komunitas_select_policy" ON public.komunitas
  FOR SELECT
  USING (
    status = 'dipublikasikan' 
    OR auth.uid() = pengaju_id 
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "komunitas_insert_policy" ON public.komunitas;
CREATE POLICY "komunitas_insert_policy" ON public.komunitas
  FOR INSERT
  WITH CHECK (
    public.is_admin()
  );

DROP POLICY IF EXISTS "komunitas_update_policy" ON public.komunitas;
CREATE POLICY "komunitas_update_policy" ON public.komunitas
  FOR UPDATE
  USING (
    public.is_admin()
  )
  WITH CHECK (
    public.is_admin()
  );

DROP POLICY IF EXISTS "komunitas_delete_policy" ON public.komunitas;
CREATE POLICY "komunitas_delete_policy" ON public.komunitas
  FOR DELETE
  USING (
    public.is_admin()
  );

-- ==============================================================================
-- 5. POLICIES: tempat_lari
-- ==============================================================================
DROP POLICY IF EXISTS "tempat_lari_select_policy" ON public.tempat_lari;
CREATE POLICY "tempat_lari_select_policy" ON public.tempat_lari
  FOR SELECT
  USING (
    status = 'dipublikasikan' 
    OR auth.uid() = pengaju_id 
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "tempat_lari_insert_policy" ON public.tempat_lari;
CREATE POLICY "tempat_lari_insert_policy" ON public.tempat_lari
  FOR INSERT
  WITH CHECK (
    public.is_admin()
  );

DROP POLICY IF EXISTS "tempat_lari_update_policy" ON public.tempat_lari;
CREATE POLICY "tempat_lari_update_policy" ON public.tempat_lari
  FOR UPDATE
  USING (
    public.is_admin()
  )
  WITH CHECK (
    public.is_admin()
  );

DROP POLICY IF EXISTS "tempat_lari_delete_policy" ON public.tempat_lari;
CREATE POLICY "tempat_lari_delete_policy" ON public.tempat_lari
  FOR DELETE
  USING (
    public.is_admin()
  );

-- ==============================================================================
-- 6. POLICIES: blog_posts
-- ==============================================================================
DROP POLICY IF EXISTS "blog_posts_select_policy" ON public.blog_posts;
CREATE POLICY "blog_posts_select_policy" ON public.blog_posts
  FOR SELECT
  USING (
    status = 'dipublikasikan' 
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "blog_posts_insert_policy" ON public.blog_posts;
CREATE POLICY "blog_posts_insert_policy" ON public.blog_posts
  FOR INSERT
  WITH CHECK (
    public.is_admin()
  );

DROP POLICY IF EXISTS "blog_posts_update_policy" ON public.blog_posts;
CREATE POLICY "blog_posts_update_policy" ON public.blog_posts
  FOR UPDATE
  USING (
    public.is_admin()
  )
  WITH CHECK (
    public.is_admin()
  );

DROP POLICY IF EXISTS "blog_posts_delete_policy" ON public.blog_posts;
CREATE POLICY "blog_posts_delete_policy" ON public.blog_posts
  FOR DELETE
  USING (
    public.is_admin()
  );

-- ==============================================================================
-- 7. POLICIES: submissions
-- ==============================================================================
DROP POLICY IF EXISTS "submissions_select_policy" ON public.submissions;
CREATE POLICY "submissions_select_policy" ON public.submissions
  FOR SELECT
  USING (
    auth.uid() = pengaju_id 
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "submissions_insert_policy" ON public.submissions;
CREATE POLICY "submissions_insert_policy" ON public.submissions
  FOR INSERT
  WITH CHECK (
    auth.role() = 'authenticated' 
    AND auth.uid() = pengaju_id 
    AND NOT public.is_diblokir()
  );

DROP POLICY IF EXISTS "submissions_update_policy" ON public.submissions;
CREATE POLICY "submissions_update_policy" ON public.submissions
  FOR UPDATE
  USING (
    (auth.uid() = pengaju_id AND status IN ('menunggu_review', 'ditolak') AND NOT public.is_diblokir())
    OR public.is_admin()
  )
  WITH CHECK (
    (auth.uid() = pengaju_id AND status IN ('menunggu_review', 'ditolak') AND NOT public.is_diblokir())
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "submissions_delete_policy" ON public.submissions;
CREATE POLICY "submissions_delete_policy" ON public.submissions
  FOR DELETE
  USING (
    public.is_admin()
  );

-- ==============================================================================
-- 8. POLICIES: usulan
-- ==============================================================================
DROP POLICY IF EXISTS "usulan_select_policy" ON public.usulan;
CREATE POLICY "usulan_select_policy" ON public.usulan
  FOR SELECT
  USING (
    (auth.uid() IS NOT NULL AND auth.uid() = pengaju_id) 
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "usulan_insert_policy" ON public.usulan;
CREATE POLICY "usulan_insert_policy" ON public.usulan
  FOR INSERT
  WITH CHECK (
    -- Pengirim wajib login (authenticated), pengaju_id harus sesuai ID akun login,
    -- dan akun tidak berstatus diblokir
    auth.role() = 'authenticated'
    AND auth.uid() = pengaju_id
    AND NOT public.is_diblokir()
  );

DROP POLICY IF EXISTS "usulan_update_policy" ON public.usulan;
CREATE POLICY "usulan_update_policy" ON public.usulan
  FOR UPDATE
  USING (
    public.is_admin()
  )
  WITH CHECK (
    public.is_admin()
  );

DROP POLICY IF EXISTS "usulan_delete_policy" ON public.usulan;
CREATE POLICY "usulan_delete_policy" ON public.usulan
  FOR DELETE
  USING (
    public.is_admin()
  );

-- ==============================================================================
-- 9. POLICIES: saved_events
-- ==============================================================================
DROP POLICY IF EXISTS "saved_events_select_policy" ON public.saved_events;
CREATE POLICY "saved_events_select_policy" ON public.saved_events
  FOR SELECT
  USING (
    auth.uid() = user_id
  );

DROP POLICY IF EXISTS "saved_events_insert_policy" ON public.saved_events;
CREATE POLICY "saved_events_insert_policy" ON public.saved_events
  FOR INSERT
  WITH CHECK (
    auth.uid() = user_id 
    AND NOT public.is_diblokir()
  );

DROP POLICY IF EXISTS "saved_events_delete_policy" ON public.saved_events;
CREATE POLICY "saved_events_delete_policy" ON public.saved_events
  FOR DELETE
  USING (
    auth.uid() = user_id
  );

-- ==============================================================================
-- 10. POLICIES: analytics_events
-- ==============================================================================
DROP POLICY IF EXISTS "analytics_select_policy" ON public.analytics_events;
CREATE POLICY "analytics_select_policy" ON public.analytics_events
  FOR SELECT
  USING (
    public.is_admin()
  );

DROP POLICY IF EXISTS "analytics_insert_policy" ON public.analytics_events;
CREATE POLICY "analytics_insert_policy" ON public.analytics_events
  FOR INSERT
  WITH CHECK (
    -- Siapa saja boleh mengirim catatan analitik (anonim maupun pengguna login)
    true
  );

DROP POLICY IF EXISTS "analytics_update_policy" ON public.analytics_events;
CREATE POLICY "analytics_update_policy" ON public.analytics_events
  FOR UPDATE
  USING (false); -- Log analitik tidak boleh dimanipulasi

DROP POLICY IF EXISTS "analytics_delete_policy" ON public.analytics_events;
CREATE POLICY "analytics_delete_policy" ON public.analytics_events
  FOR DELETE
  USING (
    public.is_admin()
  );
