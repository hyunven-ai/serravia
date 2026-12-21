-- ============================================================================
-- TOKOL x SERRAVIA — MIGRASI 009: PROMO (HARGA CORET, DISKON TERJADWAL, GRATIS ONGKIR)
-- Jalankan SETELAH 008a_fix_collections_kind_default.sql (Supabase -> SQL Editor).
-- Idempotent: aman dijalankan lebih dari sekali. File identik di repo Tokol & Serravia.
--
--   * storefront_products         : + sale_percent, sale_starts_at, sale_ends_at (diskon terjadwal)
--   * storefront_sale_active()    : apakah diskon sedang berlaku (dipakai view & checkout)
--   * storefront_effective_price(): harga yang benar-benar dibayar (satu-satunya rumus diskon)
--   * storefront_catalog          : + sale_price per varian, kolom diskon di AKHIR view
--   * storefront_collections_public: koleksi on_sale ikut memuat produk yang sedang diskon
--   * storefront_bundle_discount  : diskon "Lengkapi look" dihitung dari harga setelah diskon
--   * storefront_settings         : + promotions (jsonb) -> freeShipping {...}
--   * storefront_free_shipping()  : subsidi ongkir dari pengaturan (dipakai quote & checkout)
--   * storefront_quote_cart()     : harga per baris, subtotal, potongan look, info gratis ongkir
--   * storefront_order_details    : + shipping_discount, sale_discount
--   * storefront_place_order      : harga diskon + subsidi ongkir dihitung ulang di database
--
-- Catatan: shipping_cost di storefront_order_details tetap ONGKIR ASLI dari kurir;
-- yang dibayar pembeli = shipping_cost - shipping_discount.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. DISKON TERJADWAL PER PRODUK
-- ----------------------------------------------------------------------------
ALTER TABLE public.storefront_products
  ADD COLUMN IF NOT EXISTS sale_percent NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS sale_starts_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sale_ends_at TIMESTAMPTZ;

ALTER TABLE public.storefront_products DROP CONSTRAINT IF EXISTS storefront_products_sale_percent_check;
ALTER TABLE public.storefront_products ADD CONSTRAINT storefront_products_sale_percent_check
  CHECK (sale_percent IS NULL OR (sale_percent > 0 AND sale_percent < 100));
ALTER TABLE public.storefront_products DROP CONSTRAINT IF EXISTS storefront_products_sale_window_check;
ALTER TABLE public.storefront_products ADD CONSTRAINT storefront_products_sale_window_check
  CHECK (sale_starts_at IS NULL OR sale_ends_at IS NULL OR sale_ends_at > sale_starts_at);

-- Diskon berlaku bila persen 0 < x < 100 dan NOW() di dalam periode (kosong = tanpa batas).
CREATE OR REPLACE FUNCTION public.storefront_sale_active(p_percent NUMERIC, p_starts TIMESTAMPTZ, p_ends TIMESTAMPTZ)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(p_percent, 0) > 0 AND p_percent < 100
     AND (p_starts IS NULL OR p_starts <= NOW())
     AND (p_ends IS NULL OR p_ends > NOW());
$$;

-- Harga efektif = harga jual Tokol dipotong persen diskon (dibulatkan ke rupiah).
CREATE OR REPLACE FUNCTION public.storefront_effective_price(p_price NUMERIC, p_percent NUMERIC, p_starts TIMESTAMPTZ, p_ends TIMESTAMPTZ)
RETURNS NUMERIC
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN public.storefront_sale_active(p_percent, p_starts, p_ends)
      THEN GREATEST(round(p_price * (100 - p_percent) / 100.0, 0), 0)
    ELSE p_price
  END;
$$;

GRANT EXECUTE ON FUNCTION public.storefront_sale_active(NUMERIC, TIMESTAMPTZ, TIMESTAMPTZ) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.storefront_effective_price(NUMERIC, NUMERIC, TIMESTAMPTZ, TIMESTAMPTZ) TO anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. VIEW KATALOG: kolom lama tetap (price_from & variants.price = harga normal),
--    tambahan variants.sale_price dan kolom diskon di akhir.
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
    'price', v.selling_price,
    'sale_price', CASE
      WHEN public.storefront_sale_active(sp.sale_percent, sp.sale_starts_at, sp.sale_ends_at)
        THEN public.storefront_effective_price(v.selling_price, sp.sale_percent, sp.sale_starts_at, sp.sale_ends_at)
    END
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
  ) AS category_positions,
  -- 009: diskon terjadwal
  sp.sale_percent,
  sp.sale_starts_at,
  sp.sale_ends_at,
  public.storefront_sale_active(sp.sale_percent, sp.sale_starts_at, sp.sale_ends_at) AS sale_active,
  MIN(public.storefront_effective_price(v.selling_price, sp.sale_percent, sp.sale_starts_at, sp.sale_ends_at)) AS sale_price_from
FROM public.storefront_products sp
JOIN public.products p ON p.id = sp.product_id AND p.status <> 'ARCHIVED'
LEFT JOIN public.storefront_materials sm ON sm.id = sp.material_id AND sm.is_visible
LEFT JOIN public.product_variants v ON v.product_id = p.id
LEFT JOIN public.inventory i ON i.variant_id = v.id
WHERE sp.is_published
GROUP BY sp.product_id, p.id, sm.slug, sm.name;

GRANT SELECT ON public.storefront_catalog TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. KOLEKSI on_sale: harga coret valid ATAU diskon terjadwal yang sedang aktif
-- ----------------------------------------------------------------------------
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
          AND (
            public.storefront_sale_active(sp.sale_percent, sp.sale_starts_at, sp.sale_ends_at)
            OR (
              sp.compare_at_price IS NOT NULL
              AND sp.compare_at_price > COALESCE(
                (SELECT MIN(v.selling_price) FROM public.product_variants v WHERE v.product_id = p.id),
                0
              )
            )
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

-- ----------------------------------------------------------------------------
-- 4. DISKON "LENGKAPI LOOK" DARI HARGA SETELAH DISKON PRODUK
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
  SELECT v.product_id, SUM((x->>'quantity')::INTEGER),
         MIN(storefront_effective_price(v.selling_price, sp.sale_percent, sp.sale_starts_at, sp.sale_ends_at))
    FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb)) x
    JOIN product_variants v ON v.id = (x->>'variant_id')::UUID AND v.organization_id = p_org
    LEFT JOIN storefront_products sp ON sp.product_id = v.product_id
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

-- ----------------------------------------------------------------------------
-- 5. PENGATURAN PROMO (GRATIS ONGKIR)
--    promotions = {"freeShipping": {"enabled": true, "minSubtotal": 200000, "maxSubsidy": 50000,
--                  "excludedServices": ["jne:yes"], "startsAt": "...", "endsAt": "..."}}
--    maxSubsidy 0 = tanpa batas (ongkir ditanggung penuh).
-- ----------------------------------------------------------------------------
ALTER TABLE public.storefront_settings
  ADD COLUMN IF NOT EXISTS promotions JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE VIEW public.storefront_settings_public AS
SELECT
  s.organization_id,
  s.branding,
  s.seo,
  s.integrations,
  s.updated_at,
  s.navigation,
  s.promotions
FROM public.storefront_settings s
WHERE EXISTS (
  SELECT 1 FROM public.marketplace_connections mc
  WHERE mc.organization_id = s.organization_id
    AND mc.provider = 'website'
    AND mc.status = 'CONNECTED'
);

GRANT SELECT ON public.storefront_settings_public TO anon, authenticated;

-- Subsidi ongkir untuk subtotal (setelah diskon produk & look, sebelum kode unik).
-- p_cost NULL = hanya cek kelayakan (untuk progress bar).
CREATE OR REPLACE FUNCTION public.storefront_free_shipping(
  p_org UUID,
  p_subtotal NUMERIC,
  p_cost NUMERIC DEFAULT NULL,
  p_courier TEXT DEFAULT NULL,
  p_service TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fs JSONB;
  v_enabled BOOLEAN := FALSE;
  v_min NUMERIC := 200000;
  v_max NUMERIC := 50000;
  v_starts TIMESTAMPTZ;
  v_ends TIMESTAMPTZ;
  v_active BOOLEAN;
  v_eligible BOOLEAN;
  v_excluded BOOLEAN := FALSE;
  v_discount NUMERIC := 0;
  v_list JSONB := '[]'::jsonb;
BEGIN
  SELECT s.promotions->'freeShipping' INTO v_fs FROM storefront_settings s WHERE s.organization_id = p_org;
  v_fs := COALESCE(v_fs, '{}'::jsonb);
  BEGIN
    v_enabled := COALESCE((v_fs->>'enabled')::BOOLEAN, FALSE);
    v_min := GREATEST(COALESCE(NULLIF(v_fs->>'minSubtotal', '')::NUMERIC, 200000), 0);
    v_max := GREATEST(COALESCE(NULLIF(v_fs->>'maxSubsidy', '')::NUMERIC, 50000), 0);
    v_starts := NULLIF(v_fs->>'startsAt', '')::TIMESTAMPTZ;
    v_ends := NULLIF(v_fs->>'endsAt', '')::TIMESTAMPTZ;
  EXCEPTION WHEN others THEN
    v_enabled := FALSE; -- pengaturan rusak: promo dimatikan, checkout tetap jalan
  END;
  IF jsonb_typeof(v_fs->'excludedServices') = 'array' THEN
    v_list := v_fs->'excludedServices';
  END IF;

  v_active := v_enabled AND (v_starts IS NULL OR v_starts <= NOW()) AND (v_ends IS NULL OR v_ends > NOW());
  v_eligible := v_active AND COALESCE(p_subtotal, 0) >= v_min;

  IF p_courier IS NOT NULL THEN
    v_excluded := EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(v_list) x
       WHERE lower(trim(x)) IN (lower(p_courier), lower(p_courier || ':' || COALESCE(p_service, '')))
    );
  END IF;

  IF v_eligible AND NOT v_excluded AND p_cost IS NOT NULL AND p_cost > 0 THEN
    v_discount := CASE WHEN v_max = 0 THEN p_cost ELSE LEAST(p_cost, v_max) END;
  END IF;

  RETURN jsonb_build_object(
    'enabled', v_enabled,
    'active', v_active,
    'min_subtotal', v_min,
    'max_subsidy', v_max,
    'excluded_services', v_list,
    'starts_at', v_starts,
    'ends_at', v_ends,
    'eligible', v_eligible,
    'remaining', GREATEST(v_min - COALESCE(p_subtotal, 0), 0),
    'excluded', v_excluded,
    'discount', v_discount
  );
END;
$$;

REVOKE ALL ON FUNCTION public.storefront_free_shipping(UUID, NUMERIC, NUMERIC, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.storefront_free_shipping(UUID, NUMERIC, NUMERIC, TEXT, TEXT) TO service_role;

-- ----------------------------------------------------------------------------
-- 6. QUOTE KERANJANG (tampilan keranjang & checkout; checkout menghitung ulang sendiri)
--    p_items = [{"variant_id": "...", "quantity": 1}, ...]
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.storefront_quote_cart(p_items JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org UUID;
  v_lines JSONB;
  v_subtotal NUMERIC := 0;
  v_base NUMERIC := 0;
  v_bundle JSONB;
  v_discount NUMERIC := 0;
BEGIN
  SELECT organization_id INTO v_org FROM marketplace_connections
   WHERE provider = 'website' AND external_shop_id = 'serravia.id'
   ORDER BY created_at LIMIT 1;
  IF v_org IS NULL THEN
    RETURN jsonb_build_object('lines', '[]'::jsonb, 'subtotal', 0, 'base_subtotal', 0, 'discount', 0,
                              'looks', '[]'::jsonb, 'free_shipping', NULL);
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'variant_id', t.id, 'quantity', t.qty, 'unit_price', t.eff, 'base_price', t.selling_price)), '[]'::jsonb),
         COALESCE(SUM(t.eff * t.qty), 0),
         COALESCE(SUM(t.selling_price * t.qty), 0)
    INTO v_lines, v_subtotal, v_base
    FROM (
      SELECT v.id, x.qty, v.selling_price,
             storefront_effective_price(v.selling_price, sp.sale_percent, sp.sale_starts_at, sp.sale_ends_at) AS eff
        FROM (
          SELECT (e->>'variant_id')::UUID AS vid, SUM((e->>'quantity')::INTEGER) AS qty
            FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb)) e
           GROUP BY 1
        ) x
        JOIN product_variants v ON v.id = x.vid AND v.organization_id = v_org
        JOIN products p ON p.id = v.product_id AND p.status <> 'ARCHIVED'
        JOIN storefront_products sp ON sp.product_id = v.product_id AND sp.is_published
    ) t;

  v_bundle := storefront_bundle_discount(v_org, p_items);
  v_discount := LEAST(COALESCE((v_bundle->>'discount')::NUMERIC, 0), v_subtotal);

  RETURN jsonb_build_object(
    'lines', v_lines,
    'subtotal', v_subtotal,
    'base_subtotal', v_base,
    'discount', v_discount,
    'looks', COALESCE(v_bundle->'looks', '[]'::jsonb),
    'free_shipping', storefront_free_shipping(v_org, v_subtotal - v_discount)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.storefront_quote_cart(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.storefront_quote_cart(JSONB) TO service_role;

-- ----------------------------------------------------------------------------
-- 7. DETAIL PESANAN: potongan ongkir & hemat diskon produk
-- ----------------------------------------------------------------------------
ALTER TABLE public.storefront_order_details
  ADD COLUMN IF NOT EXISTS shipping_discount NUMERIC(14,2) NOT NULL DEFAULT 0,  -- subsidi gratis ongkir
  ADD COLUMN IF NOT EXISTS sale_discount NUMERIC(14,2) NOT NULL DEFAULT 0;      -- selisih harga normal vs harga diskon

-- ----------------------------------------------------------------------------
-- 8. BUAT PESANAN (menggantikan versi 003): harga diskon + subsidi ongkir di database
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.storefront_place_order(p_input JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_conn RECORD;
  v_wh UUID;
  v_item RECORD;
  v_row RECORD;
  v_available INTEGER;
  v_unit NUMERIC(14,2);
  v_subtotal NUMERIC(14,2) := 0;
  v_base_subtotal NUMERIC(14,2) := 0;
  v_cogs NUMERIC(14,2) := 0;
  v_discount NUMERIC(14,2) := 0;
  v_bundle JSONB := '{}'::jsonb;
  v_shipping NUMERIC(14,2);
  v_ship_discount NUMERIC(14,2) := 0;
  v_fs JSONB;
  v_total NUMERIC(14,2);
  v_code INTEGER;
  v_order_id UUID;
  v_order_number TEXT;
  v_token TEXT;
  v_expires TIMESTAMPTZ;
  v_ttl INTEGER;
  v_provider TEXT;
  v_lines INTEGER;
  v_try INTEGER;
BEGIN
  SELECT * INTO v_conn FROM marketplace_connections
   WHERE provider = 'website' AND external_shop_id = 'serravia.id'
     AND (p_input->>'organization_id' IS NULL OR organization_id = (p_input->>'organization_id')::UUID)
   ORDER BY created_at LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'WEBSITE_BELUM_AKTIF';
  END IF;

  SELECT id INTO v_wh FROM warehouses
   WHERE organization_id = v_conn.organization_id AND is_primary LIMIT 1;
  IF v_wh IS NULL THEN
    RAISE EXCEPTION 'GUDANG_UTAMA_BELUM_ADA';
  END IF;

  v_provider := COALESCE(p_input->>'provider', 'manual_qris');
  IF v_provider NOT IN ('manual_qris', 'bank_transfer') THEN
    RAISE EXCEPTION 'METODE_BAYAR_TIDAK_DIDUKUNG';
  END IF;
  v_ttl := LEAST(GREATEST(COALESCE((p_input->>'ttl_minutes')::INTEGER, 720), 15), 2880);
  v_shipping := COALESCE((p_input->'shipping'->>'cost')::NUMERIC, -1);
  IF v_shipping < 0 THEN
    RAISE EXCEPTION 'ONGKIR_TIDAK_VALID';
  END IF;
  IF COALESCE(p_input->'customer'->>'name', '') = '' OR COALESCE(p_input->'customer'->>'phone', '') = ''
     OR COALESCE(p_input->'customer'->>'email', '') = '' THEN
    RAISE EXCEPTION 'DATA_PEMBELI_KURANG';
  END IF;

  CREATE TEMP TABLE IF NOT EXISTS _sf_items (variant_id UUID PRIMARY KEY, quantity INTEGER) ON COMMIT DROP;
  TRUNCATE _sf_items;
  INSERT INTO _sf_items (variant_id, quantity)
  SELECT (x->>'variant_id')::UUID, SUM((x->>'quantity')::INTEGER)
    FROM jsonb_array_elements(COALESCE(p_input->'items', '[]'::jsonb)) x
   GROUP BY 1;
  SELECT COUNT(*) INTO v_lines FROM _sf_items;
  IF v_lines = 0 OR v_lines > 20 THEN
    RAISE EXCEPTION 'KERANJANG_TIDAK_VALID';
  END IF;
  IF EXISTS (SELECT 1 FROM _sf_items WHERE quantity IS NULL OR quantity < 1 OR quantity > 20) THEN
    RAISE EXCEPTION 'JUMLAH_TIDAK_VALID';
  END IF;

  FOR v_item IN SELECT * FROM _sf_items ORDER BY variant_id LOOP
    SELECT v.id, v.sku, v.variant_name, v.selling_price, v.cost_price,
           COALESCE(sp.display_name, p.name) AS product_name,
           sp.sale_percent, sp.sale_starts_at, sp.sale_ends_at
      INTO v_row
      FROM product_variants v
      JOIN products p ON p.id = v.product_id AND p.status <> 'ARCHIVED'
      JOIN storefront_products sp ON sp.product_id = p.id AND sp.is_published
     WHERE v.id = v_item.variant_id AND v.organization_id = v_conn.organization_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'PRODUK_TIDAK_TERSEDIA:%', v_item.variant_id;
    END IF;

    INSERT INTO inventory (organization_id, warehouse_id, variant_id, on_hand)
    VALUES (v_conn.organization_id, v_wh, v_item.variant_id, 0)
    ON CONFLICT (warehouse_id, variant_id) DO NOTHING;
    SELECT available INTO v_available FROM inventory
     WHERE warehouse_id = v_wh AND variant_id = v_item.variant_id FOR UPDATE;
    IF COALESCE(v_available, 0) < v_item.quantity THEN
      RAISE EXCEPTION 'STOK_TIDAK_CUKUP:%:%', v_row.sku, GREATEST(COALESCE(v_available, 0), 0);
    END IF;

    v_unit := storefront_effective_price(v_row.selling_price, v_row.sale_percent, v_row.sale_starts_at, v_row.sale_ends_at);
    v_subtotal := v_subtotal + v_unit * v_item.quantity;
    v_base_subtotal := v_base_subtotal + v_row.selling_price * v_item.quantity;
    v_cogs := v_cogs + COALESCE(v_row.cost_price, 0) * v_item.quantity;
  END LOOP;

  -- Diskon "beli satu look" dari harga setelah diskon produk.
  v_bundle := storefront_bundle_discount(v_conn.organization_id, p_input->'items');
  v_discount := LEAST(COALESCE((v_bundle->>'discount')::NUMERIC, 0), v_subtotal);

  -- Gratis ongkir: subtotal setelah diskon produk & look, sebelum kode unik.
  v_fs := storefront_free_shipping(v_conn.organization_id, v_subtotal - v_discount, v_shipping,
                                   p_input->'shipping'->>'courier', p_input->'shipping'->>'service');
  v_ship_discount := LEAST(GREATEST(COALESCE((v_fs->>'discount')::NUMERIC, 0), 0), v_shipping);

  PERFORM pg_advisory_xact_lock(hashtext('serravia_unique_amount'));
  v_code := NULL;
  FOR v_try IN 1..60 LOOP
    v_code := 1 + floor(random() * 999)::INTEGER;
    v_total := v_subtotal - v_discount + v_shipping - v_ship_discount + v_code;
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM payments WHERE status = 'PENDING' AND amount = v_total
         AND provider IN ('manual_qris', 'bank_transfer'));
    v_code := NULL;
  END LOOP;
  IF v_code IS NULL THEN
    RAISE EXCEPTION 'KODE_UNIK_PENUH';
  END IF;

  FOR v_try IN 1..10 LOOP
    v_order_number := 'SRV-' || to_char(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYMMDD') || '-' ||
                      upper(substr(replace(gen_random_uuid()::TEXT, '-', ''), 1, 5));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM orders WHERE organization_id = v_conn.organization_id AND order_number = v_order_number);
  END LOOP;

  v_token := replace(gen_random_uuid()::TEXT, '-', '') || replace(gen_random_uuid()::TEXT, '-', '');
  v_expires := NOW() + make_interval(mins => v_ttl);

  -- Subsidi ongkir ditanggung toko, jadi mengurangi laba bersih.
  INSERT INTO orders (organization_id, marketplace_connection_id, order_number, external_order_id, marketplace,
                      customer_name, status, courier, gross_amount, marketplace_fee, net_profit, ordered_at, updated_at)
  VALUES (v_conn.organization_id, v_conn.id, v_order_number, v_order_number, 'website',
          left(p_input->'customer'->>'name', 120), 'PENDING',
          upper(COALESCE(p_input->'shipping'->>'courier', '')) || ' ' || COALESCE(p_input->'shipping'->>'service', ''),
          v_total, 0, v_subtotal - v_discount - v_ship_discount - v_cogs, NOW(), NOW())
  RETURNING id INTO v_order_id;

  -- unit_price = harga yang benar-benar dibayar (setelah diskon produk).
  INSERT INTO order_items (order_id, variant_id, sku, product_name, variant_name, quantity, unit_price, unit_cogs)
  SELECT v_order_id, v.id, v.sku, COALESCE(sp.display_name, p.name), v.variant_name, i.quantity,
         storefront_effective_price(v.selling_price, sp.sale_percent, sp.sale_starts_at, sp.sale_ends_at),
         COALESCE(v.cost_price, 0)
    FROM _sf_items i
    JOIN product_variants v ON v.id = i.variant_id
    JOIN products p ON p.id = v.product_id
    JOIN storefront_products sp ON sp.product_id = p.id;

  INSERT INTO storefront_order_details (order_id, email, phone, customer_name, shipping_address, shipping_service,
                                        shipping_courier, shipping_etd, shipping_cost, discount_amount, weight_grams, subtotal, notes,
                                        access_token, reservation_expires_at, shipping_discount, sale_discount)
  VALUES (v_order_id, lower(p_input->'customer'->>'email'), p_input->'customer'->>'phone', p_input->'customer'->>'name',
          COALESCE(p_input->'address', '{}'::jsonb), p_input->'shipping'->>'service', p_input->'shipping'->>'courier',
          p_input->'shipping'->>'etd', v_shipping, v_discount, NULLIF(p_input->>'weight_grams', '')::INTEGER, v_subtotal,
          left(NULLIF(p_input->>'notes', ''), 500), v_token, v_expires, v_ship_discount,
          GREATEST(v_base_subtotal - v_subtotal, 0));

  INSERT INTO payments (order_id, provider, external_id, method, unique_code, amount, status, expires_at)
  VALUES (v_order_id, v_provider, v_order_number, CASE WHEN v_provider = 'manual_qris' THEN 'qris' ELSE 'transfer' END,
          v_code, v_total, 'PENDING', v_expires);

  PERFORM apply_order_stock(v_order_id, 'RESERVED');

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'access_token', v_token,
    'subtotal', v_subtotal,
    'sale_discount', GREATEST(v_base_subtotal - v_subtotal, 0),
    'shipping_cost', v_shipping,
    'shipping_discount', v_ship_discount,
    'discount', v_discount,
    'bundles', COALESCE(v_bundle->'looks', '[]'::jsonb),
    'unique_code', v_code,
    'total', v_total,
    'expires_at', v_expires
  );
END;
$$;

REVOKE ALL ON FUNCTION public.storefront_place_order(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.storefront_place_order(JSONB) TO service_role;
