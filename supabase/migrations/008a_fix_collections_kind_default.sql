-- ============================================================================
-- TOKOL x SERRAVIA — MIGRASI 008a: PERBAIKAN KECIL SETELAH 008
-- Jalankan SETELAH 008_serravia_taxonomy_8b.sql. Idempotent, aman diulang.
--
-- 008 mengganti CHECK storefront_collections.kind menjadi
-- ('manual','new_arrivals','on_sale','best_sellers'), tetapi DEFAULT kolom
-- masih 'collection' dari migrasi 002. INSERT yang tidak mengisi kind akan
-- gagal melanggar CHECK. Samakan default dengan PRD 8b (C1).
-- ============================================================================

ALTER TABLE public.storefront_collections
  ALTER COLUMN kind SET DEFAULT 'manual';
