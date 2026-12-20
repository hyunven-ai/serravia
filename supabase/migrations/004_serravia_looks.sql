-- ============================================================================
-- TOKOL x SERRAVIA — MIGRASI 004: LOOKBOOK "TRY THE LOOK" + DISKON BUNDEL
-- Jalankan SETELAH 003_serravia_checkout.sql (Supabase -> SQL Editor).
-- Idempotent: aman dijalankan lebih dari sekali.
--
--   * storefront_looks       : satu look = satu foto model (runway di beranda / lookbook)
--   * storefront_look_items  : produk di dalam look + posisi titik (hotspot) di foto, dalam %
--   * storefront_looks_public: view untuk pengunjung (hanya look & produk yang tayang)
--   * storefront_bundle_discount(): hitung potongan "beli satu look" dari isi keranjang.
--     Dipanggil storefront_place_order() saat checkout, jadi diskon selalu dihitung server.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.storefront_looks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,                       -- contoh: "The City Edit"
  subtitle TEXT,
  image_url TEXT NOT NULL,                   -- foto model full body, latar polos (WebP/PNG)
  bundle_discount_percent NUMERIC(5,2) NOT NULL DEFAULT 0
    CHECK (bundle_discount_percent >= 0 AND bundle_discount_percent <= 50),
  position INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, slug)
);

CREATE TABLE IF NOT EXISTS public.storefront_look_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  look_id UUID NOT NULL REFERENCES public.storefront_looks(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  default_variant_id UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  hotspot_x NUMERIC(5,2) NOT NULL DEFAULT 50 CHECK (hotspot_x BETWEEN 0 AND 100),
  hotspot_y NUMERIC(5,2) NOT NULL DEFAULT 50 CHECK (hotspot_y BETWEEN 0 AND 100),
  position INTEGER NOT NULL DEFAULT 0,
  UNIQUE (look_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_sf_look_items_look ON public.storefront_look_items (look_id, position);
CREATE INDEX IF NOT EXISTS idx_sf_look_items_product ON public.storefront_look_items (product_id);

ALTER TABLE public.storefront_looks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storefront_look_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff_manage_sf_looks" ON public.storefront_looks;
CREATE POLICY "staff_manage_sf_looks" ON public.storefront_looks
  FOR ALL USING (organization_id = public.current_org_id()) WITH CHECK (organization_id = public.current_org_id());
DROP POLICY IF EXISTS "staff_manage_sf_look_items" ON public.storefront_look_items;
CREATE POLICY "staff_manage_sf_look_items" ON public.storefront_look_items
  FOR ALL USING (EXISTS (SELECT 1 FROM public.storefront_looks l WHERE l.id = look_id AND l.organization_id = public.current_org_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.storefront_looks l WHERE l.id = look_id AND l.organization_id = public.current_org_id()));

-- ----------------------------------------------------------------------------
-- View publik: look yang tayang + produk tayang di dalamnya (tanpa cost_price)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.storefront_looks_public AS
SELECT
  l.id,
  l.slug,
  l.title,
  l.subtitle,
  l.image_url,
  l.bundle_discount_percent,
  l.position,
  COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'product_id', li.product_id,
        'slug', sp.slug,
        'default_variant_id', li.default_variant_id,
        'x', li.hotspot_x,
        'y', li.hotspot_y,
        'position', li.position
      ) ORDER BY li.position
    ) FILTER (WHERE li.id IS NOT NULL),
    '[]'::jsonb
  ) AS items
FROM public.storefront_looks l
LEFT JOIN public.storefront_look_items li ON li.look_id = l.id
LEFT JOIN public.storefront_products sp ON sp.product_id = li.product_id AND sp.is_published
LEFT JOIN public.products p ON p.id = li.product_id AND p.status <> 'ARCHIVED'
WHERE l.is_published
  AND (li.id IS NULL OR (sp.product_id IS NOT NULL AND p.id IS NOT NULL))
GROUP BY l.id;

GRANT SELECT ON public.storefront_looks_public TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- Diskon bundel: untuk setiap look tayang (diskon > 0, minimal 2 produk) yang
-- SEMUA produknya ada di keranjang, potong X% dari 1 unit tiap produk look,
-- dikali berapa set lengkap yang ada. Satu unit hanya dihitung untuk satu look
-- (look dengan diskon terbesar didahulukan), jadi diskon tidak bisa dobel.
-- p_items = [{"variant_id": "...", "quantity": 1}, ...]
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.storefront_bundle_discount(p_org UUID, p_items JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_look RECORD;
  v_sets INTEGER;
  v_base NUMERIC(14,2);
  v_amount NUMERIC(14,2);
  v_total NUMERIC(14,2) := 0;
  v_applied JSONB := '[]'::jsonb;
BEGIN
  CREATE TEMP TABLE IF NOT EXISTS _bd_cart (product_id UUID PRIMARY KEY, qty INTEGER, unit_price NUMERIC(14,2)) ON COMMIT DROP;
  TRUNCATE _bd_cart;
  INSERT INTO _bd_cart (product_id, qty, unit_price)
  SELECT v.product_id, SUM((x->>'quantity')::INTEGER), MIN(v.selling_price)
    FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb)) x
    JOIN product_variants v ON v.id = (x->>'variant_id')::UUID AND v.organization_id = p_org
   GROUP BY v.product_id;

  FOR v_look IN
    SELECT l.id, l.slug, l.title, l.bundle_discount_percent AS pct
      FROM storefront_looks l
     WHERE l.organization_id = p_org AND l.is_published AND l.bundle_discount_percent > 0
       AND (SELECT COUNT(*) FROM storefront_look_items li WHERE li.look_id = l.id) >= 2
     ORDER BY l.bundle_discount_percent DESC, l.position, l.id
  LOOP
    SELECT MIN(COALESCE(c.qty, 0)), SUM(c.unit_price)
      INTO v_sets, v_base
      FROM storefront_look_items li
      LEFT JOIN _bd_cart c ON c.product_id = li.product_id
     WHERE li.look_id = v_look.id;
    IF COALESCE(v_sets, 0) > 0 THEN
      v_amount := round(v_base * v_sets * v_look.pct / 100.0, 0);
      v_total := v_total + v_amount;
      v_applied := v_applied || jsonb_build_array(jsonb_build_object(
        'slug', v_look.slug, 'title', v_look.title, 'sets', v_sets, 'percent', v_look.pct, 'amount', v_amount));
      UPDATE _bd_cart c SET qty = c.qty - v_sets
       WHERE c.product_id IN (SELECT li.product_id FROM storefront_look_items li WHERE li.look_id = v_look.id);
    END IF;
  END LOOP;

  RETURN jsonb_build_object('discount', v_total, 'looks', v_applied);
END;
$$;

REVOKE ALL ON FUNCTION public.storefront_bundle_discount(UUID, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.storefront_bundle_discount(UUID, JSONB) TO service_role;

-- Versi untuk tampilan keranjang/checkout: organisasi diambil dari channel website.
CREATE OR REPLACE FUNCTION public.storefront_quote_bundle(p_items JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org UUID;
BEGIN
  SELECT organization_id INTO v_org FROM marketplace_connections
   WHERE provider = 'website' AND external_shop_id = 'serravia.id'
   ORDER BY created_at LIMIT 1;
  IF v_org IS NULL THEN
    RETURN jsonb_build_object('discount', 0, 'looks', '[]'::jsonb);
  END IF;
  RETURN storefront_bundle_discount(v_org, p_items);
END;
$$;
REVOKE ALL ON FUNCTION public.storefront_quote_bundle(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.storefront_quote_bundle(JSONB) TO service_role;
