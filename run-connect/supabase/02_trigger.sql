-- ==============================================================================
-- RUN CONNECT — SKRIP 02: TRIGGER DAN OTOMASI
-- ==============================================================================
-- Keterangan:
-- Skrip ini mengatur otomasi pada database:
-- 1. Otomatis membuat profil (public.profiles) saat pengguna pertama kali login dengan Google (auth.users).
-- 2. Otomatis memperbarui kolom `diperbarui_pada` saat ada data yang diubah (UPDATE).
--
-- Aman dijalankan berulang kali (idempotent).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. FUNGSI & TRIGGER: handle_new_user
-- Menyalin nama, email, dan foto dari akun Google Auth ke tabel public.profiles
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nama TEXT;
  v_foto TEXT;
BEGIN
  -- Ambil nama lengkap dari metadata Google OAuth (bila kosong, gunakan bagian depan email)
  v_nama := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    split_part(NEW.email, '@', 1)
  );

  -- Ambil URL foto profil dari metadata Google OAuth
  v_foto := COALESCE(
    NEW.raw_user_meta_data->>'avatar_url',
    NEW.raw_user_meta_data->>'picture',
    ''
  );

  -- Masukkan baris baru ke tabel public.profiles
  -- Jika ID sudah ada (misal re-login), perbarui data yang relevan tanpa mereset is_admin / diblokir
  INSERT INTO public.profiles (
    id,
    nama,
    email,
    foto,
    is_admin,
    diblokir,
    dibuat_pada,
    diperbarui_pada
  )
  VALUES (
    NEW.id,
    v_nama,
    COALESCE(NEW.email, ''),
    v_foto,
    false,
    false,
    now(),
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    nama = CASE 
      WHEN public.profiles.nama IS NULL OR public.profiles.nama = '' THEN EXCLUDED.nama 
      ELSE public.profiles.nama 
    END,
    foto = CASE 
      WHEN public.profiles.foto IS NULL OR public.profiles.foto = '' THEN EXCLUDED.foto 
      ELSE public.profiles.foto 
    END,
    email = EXCLUDED.email,
    diperbarui_pada = now();

  RETURN NEW;
END;
$$;

-- Pasang trigger pada tabel auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ------------------------------------------------------------------------------
-- 2. FUNGSI & TRIGGER: handle_updated_at
-- Otomatis memperbarui kolom `diperbarui_pada` saat baris data diubah (UPDATE)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.diperbarui_pada = now();
  RETURN NEW;
END;
$$;

-- Trigger updated_at untuk profiles
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Trigger updated_at untuk events
DROP TRIGGER IF EXISTS trg_events_updated_at ON public.events;
CREATE TRIGGER trg_events_updated_at
  BEFORE UPDATE ON public.events
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Trigger updated_at untuk komunitas
DROP TRIGGER IF EXISTS trg_komunitas_updated_at ON public.komunitas;
CREATE TRIGGER trg_komunitas_updated_at
  BEFORE UPDATE ON public.komunitas
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Trigger updated_at untuk tempat_lari
DROP TRIGGER IF EXISTS trg_tempat_lari_updated_at ON public.tempat_lari;
CREATE TRIGGER trg_tempat_lari_updated_at
  BEFORE UPDATE ON public.tempat_lari
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Trigger updated_at untuk blog_posts
DROP TRIGGER IF EXISTS trg_blog_posts_updated_at ON public.blog_posts;
CREATE TRIGGER trg_blog_posts_updated_at
  BEFORE UPDATE ON public.blog_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Trigger updated_at untuk submissions
DROP TRIGGER IF EXISTS trg_submissions_updated_at ON public.submissions;
CREATE TRIGGER trg_submissions_updated_at
  BEFORE UPDATE ON public.submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();
