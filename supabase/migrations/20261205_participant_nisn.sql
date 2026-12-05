-- =============================================================================
-- Migrasi Penambahan Kolom NISN pada Peserta Ujian
-- =============================================================================
-- Jalankan file ini di Supabase SQL Editor (aman dijalankan berulang / idempoten).
-- =============================================================================

ALTER TABLE public.participants
  ADD COLUMN IF NOT EXISTS nisn TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_participants_nisn
  ON public.participants (nisn);

CREATE UNIQUE INDEX IF NOT EXISTS idx_participants_nisn_unique
  ON public.participants (LOWER(nisn))
  WHERE NULLIF(BTRIM(nisn), '') IS NOT NULL;

NOTIFY pgrst, 'reload schema';
