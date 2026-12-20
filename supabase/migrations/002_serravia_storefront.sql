-- ============================================================================
-- TOKOL x SERRAVIA — MIGRASI 002: STOREFRONT SERRAVIA.ID
-- Jalankan SETELAH supabase/schema.sql dan 001_tiktok_integration.sql,
-- di Supabase Dashboard -> SQL Editor (project yang sama dengan Tokol).
-- Idempotent: aman dijalankan lebih dari sekali.
--
-- Prinsip:
--   * Tokol tetap sumber utama: products, product_variants, inventory, orders.
--   * Serravia hanya menambah konten toko, pelanggan, keranjang, pembayaran, try-on.
--   * Pengunjung (anon) hanya membaca lewat view storefront_catalog (tanpa cost_price).
--   * Semua penulisan pesanan/stok lewat API server Serravia (service role) atau RPC.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CHANNEL BARU: website Serravia sebagai "marketplace" internal
-- ----------------------------------------------------------------------------
ALTER TABLE public.marketplace_connections DROP CONSTRAINT IF EXISTS marketplace_connections_provider_check;
ALTER TABLE public.marketplace_connections ADD CONSTRAINT marketplace_connections_provider_check
  CHECK (provider IN ('shopee', 'tokopedia', 'tiktok_shop', 'lazada', 'website'));

INSERT INTO public.marketplace_connections (organization_id, provider, store_name, external_shop_id, status)
SELECT o.id, 'website', 'Serravia.id', 'serravia.id', 'CONNECTED'
FROM public.organizations o
WHERE NOT EXISTS (
  SELECT 1 FROM public.marketplace_connections m
  WHERE m.organization_id = o.id AND m.provider = 'website' AND m.external_shop_id = 'serravia.id'
)
ORDER BY o.created_at
LIMIT 1;

-- ----------------------------------------------------------------------------
-- 2. KONTEN TOKO PER PRODUK (diisi dari Tokol, tab "Website Serravia")
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.storefront_products (
  product_id UUID PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  display_name TEXT,                       -- kosong = pakai products.name
  subtitle TEXT,
  story TEXT NOT NULL DEFAULT '',          -- deskripsi editorial (markdown)
  material TEXT,
  care TEXT,
  fit_notes TEXT,                          -- "Model 172 cm memakai ukuran S"
  size_chart JSONB NOT NULL DEFAULT '{}'::jsonb,
  compare_at_price NUMERIC(14,2),          -- harga coret
  badges TEXT[] NOT NULL DEFAULT '{}',     -- NEW, BESTSELLER, LIMITED
  seo_title TEXT,
  seo_description TEXT,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ,
  sort_order INTEGER NOT NULL DEFAULT 0,
  -- AI try-on
  try_on_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  garment_category TEXT CHECK (garment_category IN ('tops', 'bottoms', 'one-pieces')),
  garment_image_url TEXT,                  -- foto flat-lay / ghost mannequin untuk try-on
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.storefront_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE CASCADE, -- null = semua varian
  kind TEXT NOT NULL DEFAULT 'image' CHECK (kind IN ('image', 'video')),
  url TEXT NOT NULL,
  alt TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_storefront_media_product ON public.storefront_media (product_id, position);

CREATE TABLE IF NOT EXISTS public.storefront_collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  hero_image_url TEXT,
  kind TEXT NOT NULL DEFAULT 'collection' CHECK (kind IN ('collection', 'lookbook', 'rail')),
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.storefront_collection_products (
  collection_id UUID NOT NULL REFERENCES public.storefront_collections(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (collection_id, product_id)
);

-- ----------------------------------------------------------------------------
-- 3. VIEW KATALOG PUBLIK (yang dibaca website; tanpa harga modal)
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
  -- Galeri dari storefront_media (diatur di Tokol > Website Serravia); kosong = foto produk Tokol.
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
  )) FILTER (WHERE v.id IS NOT NULL) AS variants
FROM public.storefront_products sp
JOIN public.products p ON p.id = sp.product_id AND p.status <> 'ARCHIVED'
LEFT JOIN public.product_variants v ON v.product_id = p.id
LEFT JOIN public.inventory i ON i.variant_id = v.id
WHERE sp.is_published
GROUP BY sp.product_id, p.id;

-- Stok per varian (dipanggil halaman produk & keranjang)
CREATE OR REPLACE VIEW public.storefront_variant_stock AS
SELECT v.id AS variant_id, v.product_id, COALESCE(SUM(GREATEST(i.available, 0)), 0)::INTEGER AS available
FROM public.product_variants v
JOIN public.storefront_products sp ON sp.product_id = v.product_id AND sp.is_published
LEFT JOIN public.inventory i ON i.variant_id = v.id
GROUP BY v.id, v.product_id;

-- ----------------------------------------------------------------------------
-- 4. PELANGGAN (terpisah dari profiles staf Tokol)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT NOT NULL,
  phone TEXT,
  marketing_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Rumah',
  recipient_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address_line TEXT NOT NULL,
  district TEXT,
  district_code TEXT,                      -- ID kecamatan dari API cek ongkir
  city TEXT NOT NULL,
  province TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.wishlist_items (
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (customer_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.waitlist_subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  source TEXT NOT NULL DEFAULT 'coming-soon',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 5. KERANJANG (tamu pakai cart token di cookie, member pakai customer_id)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.carts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CONVERTED', 'ABANDONED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cart_items (
  cart_id UUID NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE,
  variant_id UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (cart_id, variant_id)
);

-- ----------------------------------------------------------------------------
-- 6. DETAIL PESANAN WEBSITE (pesanan inti tetap di public.orders Tokol)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.storefront_order_details (
  order_id UUID PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  cart_id UUID REFERENCES public.carts(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  shipping_address JSONB NOT NULL,         -- salinan alamat saat checkout
  shipping_service TEXT,                   -- contoh: jne-reg
  shipping_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  reservation_expires_at TIMESTAMPTZ,      -- stok dilepas jika belum bayar
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  -- manual_qris: QRIS milik Serravia + nominal unik, dikonfirmasi admin di Tokol
  -- bank_transfer: transfer manual + kode unik; gateway (duitku, dll.) bisa ditambah nanti
  provider TEXT NOT NULL CHECK (provider IN ('manual_qris', 'bank_transfer', 'duitku', 'midtrans', 'xendit', 'paylabs', 'ipaymu')),
  external_id TEXT NOT NULL,               -- untuk manual: nomor pesanan
  method TEXT,                             -- qris, bca, mandiri, ...
  unique_code INTEGER,                     -- 3 digit penanda nominal, contoh Rp1.890.123
  proof_image_path TEXT,                   -- bukti bayar opsional dari pembeli
  confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ,
  amount NUMERIC(14,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID', 'EXPIRED', 'FAILED', 'REFUNDED')),
  raw_payload JSONB,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, external_id)
);

-- Cache tarif ongkir supaya kuota API cek ongkir hemat (berlaku 24 jam)
CREATE TABLE IF NOT EXISTS public.shipping_rate_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL DEFAULT 'rajaongkir',
  origin_code TEXT NOT NULL,
  destination_code TEXT NOT NULL,
  weight_grams INTEGER NOT NULL,
  couriers TEXT NOT NULL,
  rates JSONB NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, origin_code, destination_code, weight_grams, couriers)
);
ALTER TABLE public.shipping_rate_cache ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 7. AI TRY-ON
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.try_on_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  anon_token TEXT,                         -- untuk tamu (cookie)
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  person_image_path TEXT NOT NULL,         -- storage bucket privat 'try-on'
  result_image_path TEXT,
  provider TEXT NOT NULL DEFAULT 'fal-fashn',
  provider_job_id TEXT,
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'RUNNING', 'DONE', 'FAILED', 'DELETED')),
  error TEXT,
  consent_at TIMESTAMPTZ NOT NULL,         -- pelanggan setuju fotonya diproses
  expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '24 hours',
  added_to_cart BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_try_on_expires ON public.try_on_sessions (expires_at) WHERE status <> 'DELETED';

-- ----------------------------------------------------------------------------
-- 8. RPC checkout & pembayaran ada di 003_serravia_checkout.sql
--    (storefront_place_order, storefront_expire_orders, storefront_confirm_payment).
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.storefront_reserve_stock(UUID);

-- ----------------------------------------------------------------------------
-- 9. RLS
-- ----------------------------------------------------------------------------
ALTER TABLE public.storefront_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storefront_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storefront_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storefront_collection_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.waitlist_subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storefront_order_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.try_on_sessions ENABLE ROW LEVEL SECURITY;

-- Staf Tokol mengelola konten toko di organisasinya
DROP POLICY IF EXISTS "staff_manage_sf_products" ON public.storefront_products;
CREATE POLICY "staff_manage_sf_products" ON public.storefront_products
  FOR ALL USING (organization_id = public.current_org_id()) WITH CHECK (organization_id = public.current_org_id());
DROP POLICY IF EXISTS "staff_manage_sf_media" ON public.storefront_media;
CREATE POLICY "staff_manage_sf_media" ON public.storefront_media
  FOR ALL USING (organization_id = public.current_org_id()) WITH CHECK (organization_id = public.current_org_id());
DROP POLICY IF EXISTS "staff_manage_sf_collections" ON public.storefront_collections;
CREATE POLICY "staff_manage_sf_collections" ON public.storefront_collections
  FOR ALL USING (organization_id = public.current_org_id()) WITH CHECK (organization_id = public.current_org_id());

-- Publik hanya membaca yang sudah dipublikasikan
DROP POLICY IF EXISTS "public_read_sf_media" ON public.storefront_media;
CREATE POLICY "public_read_sf_media" ON public.storefront_media FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.storefront_products sp WHERE sp.product_id = storefront_media.product_id AND sp.is_published));
DROP POLICY IF EXISTS "public_read_sf_collections" ON public.storefront_collections;
CREATE POLICY "public_read_sf_collections" ON public.storefront_collections FOR SELECT TO anon, authenticated
  USING (is_published);
DROP POLICY IF EXISTS "public_read_sf_collection_products" ON public.storefront_collection_products;
CREATE POLICY "public_read_sf_collection_products" ON public.storefront_collection_products FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.storefront_collections c WHERE c.id = collection_id AND c.is_published));

-- Pelanggan hanya melihat datanya sendiri
DROP POLICY IF EXISTS "customer_self" ON public.customers;
CREATE POLICY "customer_self" ON public.customers FOR ALL TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
DROP POLICY IF EXISTS "customer_own_addresses" ON public.customer_addresses;
CREATE POLICY "customer_own_addresses" ON public.customer_addresses FOR ALL TO authenticated
  USING (customer_id = auth.uid()) WITH CHECK (customer_id = auth.uid());
DROP POLICY IF EXISTS "customer_own_wishlist" ON public.wishlist_items;
CREATE POLICY "customer_own_wishlist" ON public.wishlist_items FOR ALL TO authenticated
  USING (customer_id = auth.uid()) WITH CHECK (customer_id = auth.uid());
DROP POLICY IF EXISTS "customer_own_try_on" ON public.try_on_sessions;
CREATE POLICY "customer_own_try_on" ON public.try_on_sessions FOR SELECT TO authenticated
  USING (customer_id = auth.uid());
DROP POLICY IF EXISTS "customer_own_order_details" ON public.storefront_order_details;
CREATE POLICY "customer_own_order_details" ON public.storefront_order_details FOR SELECT TO authenticated
  USING (customer_id = auth.uid());

-- Staf Tokol bisa melihat detail pesanan & pembayaran website
DROP POLICY IF EXISTS "staff_read_order_details" ON public.storefront_order_details;
CREATE POLICY "staff_read_order_details" ON public.storefront_order_details FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.organization_id = public.current_org_id()));
DROP POLICY IF EXISTS "staff_read_payments" ON public.payments;
CREATE POLICY "staff_read_payments" ON public.payments FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.organization_id = public.current_org_id()));
-- carts, cart_items, waitlist_subscribers: tanpa policy publik -> hanya API server (service role).

-- View katalog: dibaca anon. View berjalan dengan hak pemilik, jadi hanya kolom aman yang dipilih.
GRANT SELECT ON public.storefront_catalog TO anon, authenticated;
GRANT SELECT ON public.storefront_variant_stock TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 10. REALTIME: halaman produk ikut berubah saat stok berubah di Tokol
-- ----------------------------------------------------------------------------
-- Jalankan sekali (abaikan error "already member"):
-- ALTER PUBLICATION supabase_realtime ADD TABLE public.inventory;
