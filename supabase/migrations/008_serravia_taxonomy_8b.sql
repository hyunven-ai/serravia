-- ============================================================================
-- TOKOL x SERRAVIA — MIGRASI 008: PERBAIKAN 8a, MATERIAL, KOLEKSI & NAVIGASI
-- Jalankan SETELAH 007_serravia_taxonomy.sql (Supabase -> SQL Editor).
-- Idempotent: aman dijalankan lebih dari sekali.
--
--   * A7 : Fungsi atomik kategori, produk utama, warna, ukuran, koleksi
--   * A9 : Re-link produk tanpa kategori utama + trigger updated_at
--   * B1 : storefront_materials + material_id + seed + view
--   * C1 : Perluas storefront_collections + seed + storefront_collections_public
--   * D1 : storefront_settings.navigation + storefront_settings_public
--   * A3/A8/B1 : Perbarui storefront_taxonomy_public & storefront_catalog (kolom baru di akhir)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TRIGGER updated_at BERSAMA (A9)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sf_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sf_categories_updated_at ON public.storefront_categories;
CREATE TRIGGER trg_sf_categories_updated_at
  BEFORE UPDATE ON public.storefront_categories
  FOR EACH ROW EXECUTE FUNCTION public.sf_set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. RE-LINK PRODUK TAYANG YANG BELUM PUNYA KATEGORI UTAMA (A9)
-- ----------------------------------------------------------------------------
INSERT INTO public.storefront_product_categories (product_id, category_id, is_primary, position)
SELECT
  sp.product_id,
  sc.id,
  TRUE,
  COALESCE(sp.sort_order, 0)
FROM public.storefront_products sp
JOIN public.products p ON p.id = sp.product_id
JOIN public.storefront_categories sc
  ON sc.organization_id = sp.organization_id
 AND sc.slug = CASE lower(trim(COALESCE(p.category, '')))
   WHEN 'outerwear' THEN 'luaran'
   WHEN 'tops' THEN 'atasan'
   WHEN 'bottoms' THEN 'bawahan'
   WHEN 'dresses' THEN 'dress'
   WHEN 'aksesori' THEN 'aksesori'
   WHEN 'accessories' THEN 'aksesori'
   ELSE trim(both '-' FROM regexp_replace(lower(trim(p.category)), '[^a-z0-9]+', '-', 'g'))
 END
WHERE sp.is_published
  AND p.status <> 'ARCHIVED'
  AND p.category IS NOT NULL
  AND char_length(trim(p.category)) >= 2
  AND NOT EXISTS (
    SELECT 1 FROM public.storefront_product_categories existing
    WHERE existing.product_id = sp.product_id AND existing.is_primary
  )
ON CONFLICT (product_id, category_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. MATERIAL (B1)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.storefront_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 40),
  description TEXT CHECK (char_length(description) <= 300),
  care TEXT CHECK (char_length(care) <= 500),
  image_url TEXT,
  keywords TEXT[] NOT NULL DEFAULT '{}',
  position INTEGER NOT NULL DEFAULT 0,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, slug)
);

ALTER TABLE public.storefront_materials
  ADD COLUMN IF NOT EXISTS keywords TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.storefront_materials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff_manage_sf_materials" ON public.storefront_materials;
CREATE POLICY "staff_manage_sf_materials" ON public.storefront_materials
  FOR ALL
  USING (organization_id = public.current_org_id())
  WITH CHECK (organization_id = public.current_org_id());

DROP TRIGGER IF EXISTS trg_sf_materials_updated_at ON public.storefront_materials;
CREATE TRIGGER trg_sf_materials_updated_at
  BEFORE UPDATE ON public.storefront_materials
  FOR EACH ROW EXECUTE FUNCTION public.sf_set_updated_at();

ALTER TABLE public.storefront_products
  ADD COLUMN IF NOT EXISTS material_id UUID REFERENCES public.storefront_materials(id) ON DELETE SET NULL;

-- Seed material default (sama dengan MATERIALS hardcoded sebelumnya)
INSERT INTO public.storefront_materials (
  organization_id, slug, name, image_url, keywords, position, is_visible
)
SELECT mc.organization_id, m.slug, m.name, m.image_url, m.keywords, m.position, TRUE
FROM public.marketplace_connections mc
CROSS JOIN (
  VALUES
    ('linen', 'Linen', '/images/hero-editorial.webp', ARRAY['linen', 'rami']::text[], 1),
    ('sutra', 'Sutra', '/images/atelier-textile.webp', ARRAY['sutra', 'silk', 'sutera']::text[], 2),
    ('wol', 'Wol', '/images/lookbook-silhouette.webp', ARRAY['wol', 'wool', 'merino', 'kasmir']::text[], 3)
) AS m(slug, name, image_url, keywords, position)
WHERE mc.provider = 'website'
  AND mc.status = 'CONNECTED'
ON CONFLICT (organization_id, slug) DO NOTHING;

-- Cocokkan material_id awal hanya untuk produk yang material_id-nya masih NULL
UPDATE public.storefront_products sp
SET material_id = (
  SELECT sm.id
  FROM public.storefront_materials sm
  WHERE sm.organization_id = sp.organization_id
    AND (
      lower(COALESCE(sp.material, '')) LIKE '%' || lower(sm.name) || '%'
      OR EXISTS (
        SELECT 1 FROM unnest(sm.keywords) kw
        WHERE char_length(trim(kw)) > 0
          AND lower(COALESCE(sp.material, '')) LIKE '%' || lower(trim(kw)) || '%'
      )
    )
  ORDER BY sm.position
  LIMIT 1
)
WHERE sp.material_id IS NULL
  AND sp.material IS NOT NULL
  AND char_length(trim(sp.material)) > 0;

-- ----------------------------------------------------------------------------
-- 4. KOLEKSI KURASI (C1 — PERLUAS TABEL DARI MIGRASI 002)
-- ----------------------------------------------------------------------------
ALTER TABLE public.storefront_collections
  ADD COLUMN IF NOT EXISTS subtitle TEXT,
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS rule JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS position INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS show_on_home BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS starts_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS seo_title TEXT,
  ADD COLUMN IF NOT EXISTS seo_description TEXT;

-- Migrasikan nilai lama (jika ada baris dari 002) sebelum memperketat CHECK constraint
UPDATE public.storefront_collections
SET
  subtitle = COALESCE(subtitle, NULLIF(left(description, 140), '')),
  image_url = COALESCE(image_url, hero_image_url),
  position = CASE WHEN position = 0 AND sort_order <> 0 THEN sort_order ELSE position END,
  is_visible = COALESCE(is_visible, is_published),
  kind = CASE
    WHEN kind IN ('manual', 'new_arrivals', 'on_sale', 'best_sellers') THEN kind
    ELSE 'manual'
  END;

ALTER TABLE public.storefront_collections DROP CONSTRAINT IF EXISTS storefront_collections_kind_check;
ALTER TABLE public.storefront_collections ADD CONSTRAINT storefront_collections_kind_check
  CHECK (kind IN ('manual', 'new_arrivals', 'on_sale', 'best_sellers'));

ALTER TABLE public.storefront_collections DROP CONSTRAINT IF EXISTS storefront_collections_dates_check;
ALTER TABLE public.storefront_collections ADD CONSTRAINT storefront_collections_dates_check
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at);

ALTER TABLE public.storefront_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storefront_collection_products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff_manage_sf_collections" ON public.storefront_collections;
CREATE POLICY "staff_manage_sf_collections" ON public.storefront_collections
  FOR ALL
  USING (organization_id = public.current_org_id())
  WITH CHECK (organization_id = public.current_org_id());

DROP POLICY IF EXISTS "staff_manage_sf_collection_products" ON public.storefront_collection_products;
CREATE POLICY "staff_manage_sf_collection_products" ON public.storefront_collection_products
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.storefront_collections c
      WHERE c.id = collection_id AND c.organization_id = public.current_org_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.storefront_collections c
      WHERE c.id = collection_id AND c.organization_id = public.current_org_id()
    )
  );

DROP TRIGGER IF EXISTS trg_sf_collections_updated_at ON public.storefront_collections;
CREATE TRIGGER trg_sf_collections_updated_at
  BEFORE UPDATE ON public.storefront_collections
  FOR EACH ROW EXECUTE FUNCTION public.sf_set_updated_at();

-- Seed "Koleksi Perdana" (show_on_home = true) & "Baru Datang" (show_on_home = false)
INSERT INTO public.storefront_collections (
  organization_id, slug, title, subtitle, kind, rule, position, is_visible, is_published, show_on_home
)
SELECT
  mc.organization_id,
  'koleksi-perdana',
  'Koleksi Perdana',
  'Potongan pilihan untuk keseharian yang tenang.',
  'manual',
  '{}'::jsonb,
  0,
  TRUE,
  TRUE,
  TRUE
FROM public.marketplace_connections mc
WHERE mc.provider = 'website' AND mc.status = 'CONNECTED'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.storefront_collections (
  organization_id, slug, title, subtitle, kind, rule, position, is_visible, is_published, show_on_home
)
SELECT
  mc.organization_id,
  'baru-datang',
  'Baru Datang',
  'Busana terbaru dalam 30 hari terakhir.',
  'new_arrivals',
  '{"days":30}'::jsonb,
  1,
  TRUE,
  TRUE,
  FALSE
FROM public.marketplace_connections mc
WHERE mc.provider = 'website' AND mc.status = 'CONNECTED'
ON CONFLICT (slug) DO NOTHING;

-- Isi Koleksi Perdana dengan produk tayang awal (maks 8) bila koleksi masih kosong
INSERT INTO public.storefront_collection_products (collection_id, product_id, position)
SELECT
  c.id,
  sp_ord.product_id,
  sp_ord.rn - 1
FROM public.storefront_collections c
CROSS JOIN LATERAL (
  SELECT
    sp.product_id,
    ROW_NUMBER() OVER (ORDER BY sp.sort_order, sp.published_at DESC NULLS LAST) AS rn
  FROM public.storefront_products sp
  JOIN public.products p ON p.id = sp.product_id AND p.status <> 'ARCHIVED'
  WHERE sp.organization_id = c.organization_id
    AND sp.is_published
) sp_ord
WHERE c.slug = 'koleksi-perdana'
  AND sp_ord.rn <= 8
  AND NOT EXISTS (
    SELECT 1 FROM public.storefront_collection_products existing
    WHERE existing.collection_id = c.id
  )
ON CONFLICT (collection_id, product_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. NAVIGASI DI storefront_settings (D1)
-- ----------------------------------------------------------------------------
ALTER TABLE public.storefront_settings
  ADD COLUMN IF NOT EXISTS navigation JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE VIEW public.storefront_settings_public AS
SELECT
  s.organization_id,
  s.branding,
  s.seo,
  s.integrations,
  s.updated_at,
  s.navigation
FROM public.storefront_settings s
WHERE EXISTS (
  SELECT 1 FROM public.marketplace_connections mc
  WHERE mc.organization_id = s.organization_id
    AND mc.provider = 'website'
    AND mc.status = 'CONNECTED'
);

GRANT SELECT ON public.storefront_settings_public TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6. FUNGSI ATOMIK (A7 + C1)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.storefront_set_category_products(
  p_org UUID,
  p_category UUID,
  p_products JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item RECORD;
  v_keep UUID[] := '{}'::uuid[];
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM storefront_categories
    WHERE id = p_category AND organization_id = p_org
  ) THEN
    RAISE EXCEPTION 'KATEGORI_TIDAK_DITEMUKAN';
  END IF;

  FOR v_item IN
    SELECT
      (x->>'product_id')::UUID AS product_id,
      COALESCE((x->>'is_primary')::BOOLEAN, FALSE) AS is_primary,
      COALESCE((x->>'position')::INTEGER, 0) AS position
    FROM jsonb_array_elements(COALESCE(p_products, '[]'::jsonb)) x
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM products
      WHERE id = v_item.product_id AND organization_id = p_org AND status <> 'ARCHIVED'
    ) THEN
      RAISE EXCEPTION 'PRODUK_TIDAK_DITEMUKAN:%', v_item.product_id;
    END IF;

    IF v_item.is_primary THEN
      UPDATE storefront_product_categories
      SET is_primary = FALSE
      WHERE product_id = v_item.product_id AND category_id <> p_category AND is_primary;
    END IF;

    INSERT INTO storefront_product_categories (product_id, category_id, is_primary, position)
    VALUES (v_item.product_id, p_category, v_item.is_primary, v_item.position)
    ON CONFLICT (product_id, category_id)
    DO UPDATE SET is_primary = EXCLUDED.is_primary, position = EXCLUDED.position;

    v_keep := array_append(v_keep, v_item.product_id);
  END LOOP;

  DELETE FROM storefront_product_categories
  WHERE category_id = p_category
    AND (cardinality(v_keep) = 0 OR product_id <> ALL(v_keep));
END;
$$;

CREATE OR REPLACE FUNCTION public.storefront_set_product_primary(
  p_org UUID,
  p_product UUID,
  p_category UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sort INTEGER := 0;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM products
    WHERE id = p_product AND organization_id = p_org AND status <> 'ARCHIVED'
  ) THEN
    RAISE EXCEPTION 'PRODUK_TIDAK_DITEMUKAN';
  END IF;

  IF p_category IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM storefront_categories
    WHERE id = p_category AND organization_id = p_org
  ) THEN
    RAISE EXCEPTION 'KATEGORI_TIDAK_DITEMUKAN';
  END IF;

  SELECT COALESCE(sort_order, 0) INTO v_sort
  FROM storefront_products
  WHERE product_id = p_product;

  DELETE FROM storefront_product_categories
  WHERE product_id = p_product;

  IF p_category IS NOT NULL THEN
    INSERT INTO storefront_product_categories (product_id, category_id, is_primary, position)
    VALUES (p_product, p_category, TRUE, COALESCE(v_sort, 0));
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.storefront_replace_swatches(
  p_org UUID,
  p_swatches JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item RECORD;
  v_keep TEXT[] := '{}'::text[];
BEGIN
  FOR v_item IN
    SELECT
      trim(x->>'value') AS value,
      NULLIF(trim(COALESCE(x->>'label', '')), '') AS label,
      upper(trim(x->>'hex')) AS hex,
      NULLIF(trim(COALESCE(x->>'family', '')), '') AS family,
      COALESCE((x->>'position')::INTEGER, 0) AS position
    FROM jsonb_array_elements(COALESCE(p_swatches, '[]'::jsonb)) x
  LOOP
    INSERT INTO storefront_color_swatches (organization_id, value, label, hex, family, position)
    VALUES (p_org, v_item.value, v_item.label, v_item.hex, v_item.family, v_item.position)
    ON CONFLICT (organization_id, value)
    DO UPDATE SET
      label = EXCLUDED.label,
      hex = EXCLUDED.hex,
      family = EXCLUDED.family,
      position = EXCLUDED.position;

    v_keep := array_append(v_keep, v_item.value);
  END LOOP;

  DELETE FROM storefront_color_swatches
  WHERE organization_id = p_org
    AND (cardinality(v_keep) = 0 OR value <> ALL(v_keep));
END;
$$;

CREATE OR REPLACE FUNCTION public.storefront_replace_sizes(
  p_org UUID,
  p_values TEXT[]
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_val TEXT;
  v_pos INTEGER := 0;
  v_keep TEXT[] := '{}'::text[];
BEGIN
  IF p_values IS NOT NULL THEN
    FOREACH v_val IN ARRAY p_values
    LOOP
      v_val := trim(v_val);
      IF char_length(v_val) > 0 AND NOT (v_val = ANY(v_keep)) THEN
        v_pos := v_pos + 1;
        INSERT INTO storefront_size_order (organization_id, value, position)
        VALUES (p_org, v_val, v_pos)
        ON CONFLICT (organization_id, value)
        DO UPDATE SET position = EXCLUDED.position;
        v_keep := array_append(v_keep, v_val);
      END IF;
    END LOOP;
  END IF;

  DELETE FROM storefront_size_order
  WHERE organization_id = p_org
    AND (cardinality(v_keep) = 0 OR value <> ALL(v_keep));
END;
$$;

CREATE OR REPLACE FUNCTION public.storefront_set_collection_products(
  p_org UUID,
  p_collection UUID,
  p_products JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_kind TEXT;
  v_item RECORD;
  v_keep UUID[] := '{}'::uuid[];
BEGIN
  SELECT kind INTO v_kind
  FROM storefront_collections
  WHERE id = p_collection AND organization_id = p_org;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'KOLEKSI_TIDAK_DITEMUKAN';
  END IF;
  IF v_kind <> 'manual' THEN
    RAISE EXCEPTION 'KOLEKSI_OTOMATIS_TIDAK_BISA_DIEDIT';
  END IF;

  FOR v_item IN
    SELECT
      (x->>'product_id')::UUID AS product_id,
      COALESCE((x->>'position')::INTEGER, 0) AS position
    FROM jsonb_array_elements(COALESCE(p_products, '[]'::jsonb)) x
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM products
      WHERE id = v_item.product_id AND organization_id = p_org AND status <> 'ARCHIVED'
    ) THEN
      RAISE EXCEPTION 'PRODUK_TIDAK_DITEMUKAN:%', v_item.product_id;
    END IF;

    INSERT INTO storefront_collection_products (collection_id, product_id, position)
    VALUES (p_collection, v_item.product_id, v_item.position)
    ON CONFLICT (collection_id, product_id)
    DO UPDATE SET position = EXCLUDED.position;

    v_keep := array_append(v_keep, v_item.product_id);
  END LOOP;

  DELETE FROM storefront_collection_products
  WHERE collection_id = p_collection
    AND (cardinality(v_keep) = 0 OR product_id <> ALL(v_keep));
END;
$$;

REVOKE ALL ON FUNCTION public.storefront_set_category_products(UUID, UUID, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.storefront_set_product_primary(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.storefront_replace_swatches(UUID, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.storefront_replace_sizes(UUID, TEXT[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.storefront_set_collection_products(UUID, UUID, JSONB) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.storefront_set_category_products(UUID, UUID, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.storefront_set_product_primary(UUID, UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.storefront_replace_swatches(UUID, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.storefront_replace_sizes(UUID, TEXT[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.storefront_set_collection_products(UUID, UUID, JSONB) TO service_role;

-- ----------------------------------------------------------------------------
-- 7. VIEW PUBLIK: TAKSONOMI, KOLEKSI, DAN KATALOG
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.storefront_taxonomy_public AS
SELECT
  mc.organization_id,
  COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'slug', sm.slug,
          'name', sm.name,
          'description', sm.description,
          'care', sm.care,
          'image_url', sm.image_url,
          'product_count', (
            SELECT COUNT(*)::INTEGER
            FROM public.storefront_products sp
            JOIN public.products p ON p.id = sp.product_id AND p.status <> 'ARCHIVED'
            WHERE sp.material_id = sm.id AND sp.is_published
          )
        )
        ORDER BY sm.position, sm.name
      )
      FROM public.storefront_materials sm
      WHERE sm.organization_id = mc.organization_id AND sm.is_visible
    ),
    '[]'::jsonb
  ) AS materials,
  COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'value', sw.value,
          'label', sw.label,
          'hex', sw.hex,
          'family', sw.family,
          'position', sw.position
        )
        ORDER BY sw.position, sw.value
      )
      FROM public.storefront_color_swatches sw
      WHERE sw.organization_id = mc.organization_id
    ),
    '[]'::jsonb
  ) AS colors,
  COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'value', so.value,
          'position', so.position
        )
        ORDER BY so.position, so.value
      )
      FROM public.storefront_size_order so
      WHERE so.organization_id = mc.organization_id
    ),
    '[]'::jsonb
  ) AS sizes,
  EXISTS (
    SELECT 1 FROM public.storefront_categories sc
    WHERE sc.organization_id = mc.organization_id
  ) AS categories_configured
FROM public.marketplace_connections mc
WHERE mc.provider = 'website'
  AND mc.status = 'CONNECTED';

GRANT SELECT ON public.storefront_taxonomy_public TO anon, authenticated;

CREATE OR REPLACE VIEW public.storefront_collections_public AS
SELECT
  c.id,
  c.slug,
  c.title,
  c.subtitle,
  c.image_url,
  c.kind,
  c.rule,
  c.position,
  c.show_on_home,
  c.starts_at,
  c.ends_at,
  c.seo_title,
  c.seo_description,
  CASE c.kind
    WHEN 'manual' THEN COALESCE(
      (
        SELECT array_agg(sp.slug ORDER BY cp.position, sp.sort_order)
        FROM public.storefront_collection_products cp
        JOIN public.storefront_products sp ON sp.product_id = cp.product_id AND sp.is_published
        JOIN public.products p ON p.id = cp.product_id AND p.status <> 'ARCHIVED'
        WHERE cp.collection_id = c.id
      ),
      '{}'::text[]
    )
    WHEN 'new_arrivals' THEN COALESCE(
      (
        SELECT array_agg(sp.slug ORDER BY sp.published_at DESC NULLS LAST, sp.sort_order)
        FROM public.storefront_products sp
        JOIN public.products p ON p.id = sp.product_id AND p.status <> 'ARCHIVED'
        WHERE sp.organization_id = c.organization_id
          AND sp.is_published
          AND sp.published_at >= NOW() - make_interval(days => GREATEST(COALESCE((c.rule->>'days')::INTEGER, 30), 1))
      ),
      '{}'::text[]
    )
    WHEN 'on_sale' THEN COALESCE(
      (
        SELECT array_agg(sp.slug ORDER BY sp.sort_order, sp.published_at DESC NULLS LAST)
        FROM public.storefront_products sp
        JOIN public.products p ON p.id = sp.product_id AND p.status <> 'ARCHIVED'
        WHERE sp.organization_id = c.organization_id
          AND sp.is_published
          AND sp.compare_at_price IS NOT NULL
          AND sp.compare_at_price > COALESCE(
            (SELECT MIN(v.selling_price) FROM public.product_variants v WHERE v.product_id = p.id),
            0
          )
      ),
      '{}'::text[]
    )
    WHEN 'best_sellers' THEN CASE
      WHEN (
        SELECT COUNT(*)
        FROM public.orders o
        WHERE o.organization_id = c.organization_id
          AND o.status IN ('PAID', 'PACKED', 'SHIPPED', 'DELIVERED', 'COMPLETED')
          AND o.ordered_at >= NOW() - make_interval(days => GREATEST(COALESCE((c.rule->>'days')::INTEGER, 60), 1))
      ) < 30 THEN '{}'::text[]
      ELSE COALESCE(
        (
          SELECT array_agg(bs.slug ORDER BY bs.qty DESC, bs.sort_order)
          FROM (
            SELECT sp.slug, sp.sort_order, SUM(oi.quantity) AS qty
            FROM public.order_items oi
            JOIN public.orders o ON o.id = oi.order_id
            JOIN public.product_variants v ON v.id = oi.variant_id
            JOIN public.storefront_products sp ON sp.product_id = v.product_id AND sp.is_published
            JOIN public.products p ON p.id = sp.product_id AND p.status <> 'ARCHIVED'
            WHERE o.organization_id = c.organization_id
              AND o.status IN ('PAID', 'PACKED', 'SHIPPED', 'DELIVERED', 'COMPLETED')
              AND o.ordered_at >= NOW() - make_interval(days => GREATEST(COALESCE((c.rule->>'days')::INTEGER, 60), 1))
            GROUP BY sp.slug, sp.sort_order
            ORDER BY qty DESC, sp.sort_order
            LIMIT GREATEST(COALESCE((c.rule->>'limit')::INTEGER, 8), 1)
          ) bs
        ),
        '{}'::text[]
      )
    END
    ELSE '{}'::text[]
  END AS product_slugs
FROM public.storefront_collections c
WHERE c.is_visible
  AND (c.starts_at IS NULL OR c.starts_at <= NOW())
  AND (c.ends_at IS NULL OR c.ends_at >= NOW())
  AND EXISTS (
    SELECT 1 FROM public.marketplace_connections mc
    WHERE mc.organization_id = c.organization_id
      AND mc.provider = 'website'
      AND mc.status = 'CONNECTED'
  )
ORDER BY c.position, c.title;

GRANT SELECT ON public.storefront_collections_public TO anon, authenticated;

-- storefront_catalog: pertahankan seluruh kolom 007 di posisi awal, tambah kolom baru di akhir
CREATE OR REPLACE VIEW public.storefront_catalog AS
SELECT
  sp.slug,
  p.id AS product_id,
  COALESCE(sp.display_name, p.name) AS name,
  sp.subtitle,
  p.category,
  sp.story,
  sp.material,
  sp.care,
  sp.fit_notes,
  sp.size_chart,
  sp.badges,
  sp.seo_title,
  sp.seo_description,
  sp.try_on_enabled,
  sp.garment_category,
  sp.sort_order,
  sp.published_at,
  COALESCE(
    (SELECT array_agg(m.url ORDER BY m.position)
       FROM public.storefront_media m
      WHERE m.product_id = p.id AND m.variant_id IS NULL AND m.kind = 'image'),
    p.image_urls
  ) AS image_urls,
  MIN(v.selling_price) AS price_from,
  sp.compare_at_price,
  COALESCE(SUM(GREATEST(i.available, 0)), 0)::INTEGER AS total_available,
  jsonb_agg(DISTINCT jsonb_build_object(
    'variant_id', v.id,
    'sku', v.sku,
    'name', v.variant_name,
    'attributes', v.attributes,
    'image_url', v.image_url,
    'price', v.selling_price
  )) FILTER (WHERE v.id IS NOT NULL) AS variants,
  COALESCE(
    (SELECT array_agg(sc.slug ORDER BY spc.is_primary DESC, sc.position)
       FROM public.storefront_product_categories spc
       JOIN public.storefront_categories sc ON sc.id = spc.category_id AND sc.is_visible
      WHERE spc.product_id = p.id),
    '{}'::text[]
  ) AS category_slugs,
  (
    SELECT sc.slug
    FROM public.storefront_product_categories spc
    JOIN public.storefront_categories sc ON sc.id = spc.category_id AND sc.is_visible
    WHERE spc.product_id = p.id AND spc.is_primary
    LIMIT 1
  ) AS primary_category_slug,
  sm.slug AS material_slug,
  sm.name AS material_name,
  COALESCE(
    (SELECT jsonb_object_agg(sc.slug, spc.position)
       FROM public.storefront_product_categories spc
       JOIN public.storefront_categories sc ON sc.id = spc.category_id AND sc.is_visible
      WHERE spc.product_id = p.id),
    '{}'::jsonb
  ) AS category_positions
FROM public.storefront_products sp
JOIN public.products p ON p.id = sp.product_id AND p.status <> 'ARCHIVED'
LEFT JOIN public.storefront_materials sm ON sm.id = sp.material_id AND sm.is_visible
LEFT JOIN public.product_variants v ON v.product_id = p.id
LEFT JOIN public.inventory i ON i.variant_id = v.id
WHERE sp.is_published
GROUP BY sp.product_id, p.id, sm.slug, sm.name;

GRANT SELECT ON public.storefront_catalog TO anon, authenticated;
