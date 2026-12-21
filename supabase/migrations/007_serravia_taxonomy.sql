-- ============================================================================
-- TOKOL x SERRAVIA — MIGRASI 007: TAKSONOMI WEBSITE (KATEGORI, WARNA, UKURAN)
-- Jalankan SETELAH 006_serravia_mobile_events.sql (Supabase -> SQL Editor).
-- Idempotent: aman dijalankan lebih dari sekali.
--
--   * storefront_categories         : kategori website (satu tingkat)
--   * storefront_product_categories : relasi produk <-> kategori (1 utama)
--   * storefront_color_swatches     : kamus warna (hex + label + kelompok)
--   * storefront_size_order         : urutan tampilan ukuran
--   * storefront_categories_public  : view anon kategori tayang + jumlah produk
--   * storefront_taxonomy_public    : view anon kamus warna & urutan ukuran
--   * storefront_catalog            : tambah category_slugs & primary_category_slug di akhir
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. KATEGORI WEBSITE (SATU TINGKAT)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.storefront_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 40),
  description TEXT CHECK (char_length(description) <= 300),
  image_url TEXT,
  banner_url TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  show_in_menu BOOLEAN NOT NULL DEFAULT TRUE,
  seo_title TEXT,
  seo_description TEXT,
  source_category TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, slug)
);

ALTER TABLE public.storefront_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff_manage_sf_categories" ON public.storefront_categories;
CREATE POLICY "staff_manage_sf_categories" ON public.storefront_categories
  FOR ALL
  USING (organization_id = public.current_org_id())
  WITH CHECK (organization_id = public.current_org_id());

-- ----------------------------------------------------------------------------
-- 2. PRODUK <-> KATEGORI (BANYAK KE BANYAK, SATU KATEGORI UTAMA)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.storefront_product_categories (
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.storefront_categories(id) ON DELETE CASCADE,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (product_id, category_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS spc_one_primary
  ON public.storefront_product_categories (product_id)
  WHERE is_primary;

CREATE INDEX IF NOT EXISTS idx_spc_category
  ON public.storefront_product_categories (category_id, position);

ALTER TABLE public.storefront_product_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff_manage_sf_product_categories" ON public.storefront_product_categories;
CREATE POLICY "staff_manage_sf_product_categories" ON public.storefront_product_categories
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.storefront_categories c
      WHERE c.id = category_id AND c.organization_id = public.current_org_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.storefront_categories c
      WHERE c.id = category_id AND c.organization_id = public.current_org_id()
    )
  );

-- ----------------------------------------------------------------------------
-- 3. KAMUS WARNA & URUTAN UKURAN
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.storefront_color_swatches (
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  value TEXT NOT NULL,
  label TEXT,
  hex TEXT NOT NULL CHECK (hex ~ '^#[0-9A-Fa-f]{6}$'),
  family TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (organization_id, value)
);

ALTER TABLE public.storefront_color_swatches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff_manage_sf_color_swatches" ON public.storefront_color_swatches;
CREATE POLICY "staff_manage_sf_color_swatches" ON public.storefront_color_swatches
  FOR ALL
  USING (organization_id = public.current_org_id())
  WITH CHECK (organization_id = public.current_org_id());

CREATE TABLE IF NOT EXISTS public.storefront_size_order (
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  value TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY (organization_id, value)
);

ALTER TABLE public.storefront_size_order ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff_manage_sf_size_order" ON public.storefront_size_order;
CREATE POLICY "staff_manage_sf_size_order" ON public.storefront_size_order
  FOR ALL
  USING (organization_id = public.current_org_id())
  WITH CHECK (organization_id = public.current_org_id());

-- ----------------------------------------------------------------------------
-- 4. SEED OTOMATIS KATEGORI & URUTAN UKURAN (IDEMPOTEN)
-- ----------------------------------------------------------------------------
WITH raw_cats AS (
  SELECT DISTINCT
    sp.organization_id,
    trim(p.category) AS source_category,
    CASE lower(trim(p.category))
      WHEN 'outerwear' THEN 'Luaran'
      WHEN 'tops' THEN 'Atasan'
      WHEN 'bottoms' THEN 'Bawahan'
      WHEN 'dresses' THEN 'Dress'
      WHEN 'aksesori' THEN 'Aksesori'
      WHEN 'accessories' THEN 'Aksesori'
      ELSE trim(p.category)
    END AS mapped_name,
    CASE lower(trim(p.category))
      WHEN 'outerwear' THEN 1
      WHEN 'tops' THEN 2
      WHEN 'bottoms' THEN 3
      WHEN 'dresses' THEN 4
      WHEN 'aksesori' THEN 5
      WHEN 'accessories' THEN 5
      ELSE 10
    END AS default_pos
  FROM public.storefront_products sp
  JOIN public.products p ON p.id = sp.product_id
  WHERE sp.is_published
    AND p.status <> 'ARCHIVED'
    AND p.category IS NOT NULL
    AND char_length(trim(p.category)) >= 2
)
INSERT INTO public.storefront_categories (
  organization_id, slug, name, position, is_visible, show_in_menu, source_category
)
SELECT
  rc.organization_id,
  trim(both '-' FROM regexp_replace(lower(rc.mapped_name), '[^a-z0-9]+', '-', 'g')) AS slug,
  left(rc.mapped_name, 40) AS name,
  rc.default_pos,
  TRUE,
  TRUE,
  rc.source_category
FROM raw_cats rc
WHERE char_length(trim(both '-' FROM regexp_replace(lower(rc.mapped_name), '[^a-z0-9]+', '-', 'g'))) >= 1
ON CONFLICT (organization_id, slug) DO NOTHING;

-- Hubungkan produk tayang yang belum punya kategori utama ke kategori hasil seed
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
 AND sc.source_category = trim(p.category)
WHERE sp.is_published
  AND p.status <> 'ARCHIVED'
  AND NOT EXISTS (
    SELECT 1 FROM public.storefront_product_categories existing
    WHERE existing.product_id = sp.product_id AND existing.is_primary
  )
ON CONFLICT (product_id, category_id) DO NOTHING;

-- Seed urutan ukuran standar
INSERT INTO public.storefront_size_order (organization_id, value, position)
SELECT mc.organization_id, s.val, s.pos
FROM public.marketplace_connections mc
CROSS JOIN (
  VALUES
    ('XS', 1),
    ('S', 2),
    ('M', 3),
    ('L', 4),
    ('XL', 5),
    ('XXL', 6),
    ('All Size', 7)
) AS s(val, pos)
WHERE mc.provider = 'website'
  AND mc.status = 'CONNECTED'
ON CONFLICT (organization_id, value) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. VIEW PUBLIK KATEGORI & TAKSONOMI
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.storefront_categories_public AS
SELECT
  c.id,
  c.slug,
  c.name,
  c.description,
  COALESCE(
    NULLIF(c.image_url, ''),
    (
      SELECT COALESCE(
        (SELECT m.url FROM public.storefront_media m
         WHERE m.product_id = sp.product_id AND m.variant_id IS NULL AND m.kind = 'image'
         ORDER BY m.position LIMIT 1),
        p.image_urls[1]
      )
      FROM public.storefront_product_categories spc
      JOIN public.storefront_products sp ON sp.product_id = spc.product_id AND sp.is_published
      JOIN public.products p ON p.id = spc.product_id AND p.status <> 'ARCHIVED'
      WHERE spc.category_id = c.id
      ORDER BY spc.is_primary DESC, spc.position, sp.sort_order
      LIMIT 1
    )
  ) AS image_url,
  c.banner_url,
  c.position,
  c.show_in_menu,
  c.seo_title,
  c.seo_description,
  (
    SELECT COUNT(*)::INTEGER
    FROM public.storefront_product_categories spc
    JOIN public.storefront_products sp ON sp.product_id = spc.product_id AND sp.is_published
    JOIN public.products p ON p.id = spc.product_id AND p.status <> 'ARCHIVED'
    WHERE spc.category_id = c.id
  ) AS product_count
FROM public.storefront_categories c
WHERE c.is_visible
  AND EXISTS (
    SELECT 1 FROM public.marketplace_connections mc
    WHERE mc.organization_id = c.organization_id
      AND mc.provider = 'website'
      AND mc.status = 'CONNECTED'
  )
ORDER BY c.position, c.name;

GRANT SELECT ON public.storefront_categories_public TO anon, authenticated;

CREATE OR REPLACE VIEW public.storefront_taxonomy_public AS
SELECT
  mc.organization_id,
  '[]'::jsonb AS materials,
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
  ) AS sizes
FROM public.marketplace_connections mc
WHERE mc.provider = 'website'
  AND mc.status = 'CONNECTED';

GRANT SELECT ON public.storefront_taxonomy_public TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6. PERBARUI storefront_catalog (TAMBAH KOLOM BARU DI AKHIR)
-- ----------------------------------------------------------------------------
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
  ) AS primary_category_slug
FROM public.storefront_products sp
JOIN public.products p ON p.id = sp.product_id AND p.status <> 'ARCHIVED'
LEFT JOIN public.product_variants v ON v.product_id = p.id
LEFT JOIN public.inventory i ON i.variant_id = v.id
WHERE sp.is_published
GROUP BY sp.product_id, p.id;

GRANT SELECT ON public.storefront_catalog TO anon, authenticated;
