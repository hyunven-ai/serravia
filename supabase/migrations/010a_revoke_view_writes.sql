-- ============================================================================
-- TOKOL x SERRAVIA — MIGRASI 010a: CABUT IZIN TULIS DARI SEMUA VIEW PUBLIK
-- Jalankan SETELAH 010_serravia_pages.sql (Supabase -> SQL Editor). Tidak bergantung pada 010,
-- jadi boleh dijalankan lebih dulu bila mendesak.
-- Idempotent: aman dijalankan lebih dari sekali. File identik di repo Tokol & Serravia.
--
-- Hak bawaan Supabase bisa memberi anon & authenticated izin tulis pada setiap view baru di
-- schema public. View sederhana (contoh: storefront_settings_public) bisa ditulisi, dan karena
-- view berjalan dengan hak pemiliknya, penulisan itu melewati RLS tabel aslinya. Migrasi ini
-- menyisakan SELECT persis seperti sebelumnya. Tokol & checkout menulis dengan service_role,
-- jadi tidak terpengaruh.
--
-- Hanya view yang SUDAH ADA yang diproses. Migrasi berikutnya yang membuat view baru harus
-- mencabut hak tulisnya sendiri (contoh di 010) atau menjalankan ulang file ini.
-- ============================================================================

DO $$
DECLARE
  v RECORD;
BEGIN
  FOR v IN
    SELECT n.nspname, c.relname, pg_has_role(c.relowner, 'USAGE') AS can_revoke
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'v'
     ORDER BY c.relname
  LOOP
    IF v.can_revoke THEN
      EXECUTE format(
        'REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON %I.%I FROM PUBLIC, anon, authenticated',
        v.nspname, v.relname
      );
    ELSE
      -- View milik role lain (mis. dari ekstensi) tidak bisa diubah dari sini.
      RAISE NOTICE 'Dilewati (bukan milik role ini): %', v.relname;
    END IF;
  END LOOP;
END;
$$;

-- Pemeriksaan: hasilnya harus 0 baris.
SELECT c.relname AS view_masih_bisa_ditulis, r.rolname AS role
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
 CROSS JOIN (VALUES ('anon'), ('authenticated')) AS r(rolname)
 WHERE n.nspname = 'public' AND c.relkind = 'v'
   AND has_table_privilege(r.rolname, c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
 ORDER BY 1, 2;
