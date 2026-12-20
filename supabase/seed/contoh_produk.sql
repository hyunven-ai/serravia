-- =====================================================================
-- CONTOH PRODUK untuk uji coba serravia.id (keranjang, ongkir, checkout, lookbook)
-- Jalankan di Supabase > SQL Editor (project Tokol). Aman dijalankan ulang.
-- Semua data contoh memakai SKU berawalan "CONTOH-" dan slug berawalan "contoh-".
-- Untuk menghapus: jalankan hapus_contoh_produk.sql
-- =====================================================================
DO $$
DECLARE
  v_org UUID;
  v_wh UUID;
  v_n INT;
  r RECORD;
  v_pid UUID;
  v_vid UUID;
  v_look UUID;
BEGIN
  SELECT count(*) INTO v_n FROM public.organizations;
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'Ditemukan % organisasi. Script ini hanya untuk database dengan 1 organisasi.', v_n;
  END IF;
  SELECT id INTO v_org FROM public.organizations LIMIT 1;

  SELECT id INTO v_wh FROM public.warehouses WHERE organization_id = v_org AND is_primary LIMIT 1;
  IF v_wh IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.warehouses WHERE organization_id = v_org) THEN
      RAISE EXCEPTION 'Belum ada gudang utama (is_primary). Tandai salah satu gudang sebagai utama di Tokol dulu.';
    END IF;
    INSERT INTO public.warehouses (organization_id, name, city, is_primary)
    VALUES (v_org, 'Gudang Sunter', 'Jakarta Utara', TRUE) RETURNING id INTO v_wh;
  END IF;

  FOR r IN SELECT * FROM (VALUES
    ('CONTOH-TRN', 'Mantel Trench Linen',     'Outerwear', 689000, 300000, 900, 'contoh-mantel-trench-linen',  '/images/hero-editorial.webp',     'Trench linen ringan berpotongan lurus, untuk hari kerja sampai akhir pekan.', 'Linen 100%', ARRAY['Sand','Espresso']),
    ('CONTOH-BLZ', 'Blazer Wol Espresso',     'Outerwear', 749000, 330000, 800, 'contoh-blazer-wol-espresso',  '/images/lookbook-silhouette.webp', 'Blazer wol berstruktur lembut dengan bahu natural.',                            'Wol campuran',  ARRAY['Espresso']),
    ('CONTOH-KMJ', 'Kemeja Sutra Oversize',   'Tops',      459000, 180000, 300, 'contoh-kemeja-sutra-oversize','/images/atelier-textile.webp',    'Kemeja sutra jatuh dengan siluet longgar.',                                    'Sutra satin',   ARRAY['Ivory','Hitam']),
    ('CONTOH-RKP', 'Rok Plisket Ivory',       'Bottoms',   429000, 170000, 400, 'contoh-rok-plisket-ivory',    '/images/lookbook-silhouette.webp', 'Rok plisket midi yang bergerak indah saat melangkah.',                          'Poliester premium', ARRAY['Ivory']),
    ('CONTOH-CLN', 'Celana Kulot Wol',        'Bottoms',   529000, 200000, 500, 'contoh-celana-kulot-wol',     '/images/hero-editorial.webp',     'Kulot wol berpinggang tinggi, kaki lebar.',                                    'Wol campuran',  ARRAY['Sand','Hitam']),
    ('CONTOH-SYL', 'Syal Linen Tekstur',      'Aksesori',  189000,  60000, 150, 'contoh-syal-linen-tekstur',   '/images/atelier-textile.webp',    'Syal linen bertekstur, lembut di kulit.',                                      'Linen',         ARRAY['Natural'])
  ) AS t(sku, name, cat, price, cost, grams, slug, img, story, material, colors)
  LOOP
    INSERT INTO public.products (organization_id, base_sku, name, category, cost_price, default_price, image_urls, package_weight_grams)
    VALUES (v_org, r.sku, r.name, r.cat, r.cost, r.price, ARRAY[r.img], r.grams)
    ON CONFLICT (organization_id, base_sku) DO UPDATE SET name = EXCLUDED.name, image_urls = EXCLUDED.image_urls, package_weight_grams = EXCLUDED.package_weight_grams
    RETURNING id INTO v_pid;

    -- varian warna x ukuran (aksesori: satu ukuran)
    INSERT INTO public.product_variants (organization_id, product_id, sku, variant_name, cost_price, selling_price, attributes)
    SELECT v_org, v_pid,
           r.sku || '-' || upper(left(c, 3)) || '-' || s,
           c || ' / ' || s, r.cost, r.price,
           jsonb_build_object('Warna', c, 'Ukuran', s)
    FROM unnest(r.colors) c,
         unnest(CASE WHEN r.cat = 'Aksesori' THEN ARRAY['All Size'] ELSE ARRAY['S','M','L'] END) s
    ON CONFLICT (organization_id, sku) DO NOTHING;

    -- stok 5 per varian di gudang utama
    INSERT INTO public.inventory (organization_id, warehouse_id, variant_id, on_hand)
    SELECT v_org, v_wh, v.id, 5 FROM public.product_variants v WHERE v.product_id = v_pid
    ON CONFLICT (warehouse_id, variant_id) DO NOTHING;

    INSERT INTO public.storefront_products (product_id, organization_id, slug, story, material, care, is_published, published_at, badges)
    VALUES (v_pid, v_org, r.slug, r.story, r.material, 'Cuci tangan air dingin. Jangan diperas.', TRUE, now(), ARRAY['CONTOH'])
    ON CONFLICT (product_id) DO UPDATE SET is_published = TRUE, published_at = COALESCE(public.storefront_products.published_at, now());
  END LOOP;

  -- satu look contoh (diskon 10%) berisi blazer + rok
  INSERT INTO public.storefront_looks (organization_id, slug, title, subtitle, image_url, bundle_discount_percent, position, is_published)
  VALUES (v_org, 'contoh-siluet-espresso', 'Siluet Espresso', 'Look contoh: blazer wol dan rok plisket', '/images/lookbook-silhouette.webp', 10, 1, TRUE)
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_look;
  IF v_look IS NOT NULL THEN
    INSERT INTO public.storefront_look_items (look_id, product_id, hotspot_x, hotspot_y, position)
    SELECT v_look, p.id, x, y, pos FROM (VALUES ('CONTOH-BLZ', 50, 35, 0), ('CONTOH-RKP', 52, 70, 1)) AS i(sku, x, y, pos)
    JOIN public.products p ON p.base_sku = i.sku AND p.organization_id = v_org;
  END IF;

  RAISE NOTICE 'Contoh produk siap: 6 produk, stok 5 per varian, 1 look.';
END $$;

-- cek hasil
SELECT slug, name, price_from, total_available FROM public.storefront_catalog WHERE slug LIKE 'contoh-%' ORDER BY slug;
