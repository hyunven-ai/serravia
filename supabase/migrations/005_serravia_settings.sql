-- ============================================================================
-- TOKOL x SERRAVIA — MIGRASI 005: PENGATURAN BRANDING, SEO, INTEGRASI & ANALITIK
-- Jalankan SETELAH 004_serravia_looks.sql (Supabase -> SQL Editor).
-- Idempotent: aman dijalankan lebih dari sekali.
--
--   * storefront_settings        : branding, seo, integrations (1 baris per org)
--   * storefront_settings_public : view anon untuk HTML/metadata Serravia
--   * storefront_events          : event analitik first-party (anonim, retensi 180 hari)
--   * storefront_analytics()     : agregasi dasbor analitik untuk Tokol (WIB)
--   * storefront_purge_events()  : hapus event > 180 hari (dipanggil cron)
--   * storefront_confirm_payment : diperbarui untuk mencatat event payment_paid
--   * storage bucket 'storefront': media branding & og:image (maks 5 MB)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TABEL PENGATURAN STOREFRONT
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.storefront_settings (
  organization_id UUID PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  branding JSONB NOT NULL DEFAULT '{}'::jsonb,
  seo JSONB NOT NULL DEFAULT '{}'::jsonb,
  integrations JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT
);

ALTER TABLE public.storefront_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff_manage_sf_settings" ON public.storefront_settings;
CREATE POLICY "staff_manage_sf_settings" ON public.storefront_settings
  FOR ALL
  USING (organization_id = public.current_org_id())
  WITH CHECK (organization_id = public.current_org_id());

-- View publik untuk Serravia (anon hanya membaca kolom non-rahasia)
CREATE OR REPLACE VIEW public.storefront_settings_public AS
SELECT
  s.organization_id,
  s.branding,
  s.seo,
  s.integrations,
  s.updated_at
FROM public.storefront_settings s
WHERE EXISTS (
  SELECT 1 FROM public.marketplace_connections mc
  WHERE mc.organization_id = s.organization_id
    AND mc.provider = 'website'
    AND mc.status = 'CONNECTED'
);

GRANT SELECT ON public.storefront_settings_public TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. TABEL EVENT ANALITIK FIRST-PARTY (TANPA PII / IP)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.storefront_events (
  id BIGSERIAL PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  session_id UUID NOT NULL,
  visitor_id UUID,
  event TEXT NOT NULL CHECK (event IN (
    'page_view', 'view_item', 'add_to_cart', 'remove_from_cart', 'view_cart',
    'begin_checkout', 'add_shipping_info', 'place_order', 'payment_paid',
    'look_view', 'look_open_panel', 'look_add_all', 'try_on_start', 'chat_open'
  )),
  path TEXT,
  product_id UUID,
  variant_id UUID,
  look_slug TEXT,
  order_number TEXT,
  value NUMERIC(14,2),
  quantity INTEGER,
  props JSONB NOT NULL DEFAULT '{}'::jsonb,
  referrer_host TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  device TEXT CHECK (device IN ('mobile', 'tablet', 'desktop')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS storefront_events_org_time
  ON public.storefront_events (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS storefront_events_org_event_time
  ON public.storefront_events (organization_id, event, created_at DESC);
CREATE INDEX IF NOT EXISTS storefront_events_org_order
  ON public.storefront_events (organization_id, order_number)
  WHERE order_number IS NOT NULL;

ALTER TABLE public.storefront_events ENABLE ROW LEVEL SECURITY;
-- Tidak ada policy anon/authenticated: insert & baca hanya lewat service_role.

-- ----------------------------------------------------------------------------
-- 3. CATAT EVENT payment_paid SAAT KONFIRMASI PEMBAYARAN
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.storefront_confirm_payment(p_payment_id UUID, p_action TEXT, p_note TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pay RECORD;
  v_order RECORD;
  v_session_id UUID;
BEGIN
  SELECT * INTO v_pay FROM payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PEMBAYARAN_TIDAK_DITEMUKAN';
  END IF;
  SELECT * INTO v_order FROM orders WHERE id = v_pay.order_id FOR UPDATE;

  IF p_action = 'confirm' THEN
    IF v_pay.status = 'PAID' THEN
      RETURN jsonb_build_object('status', 'PAID', 'changed', false);
    END IF;
    IF v_pay.status <> 'PENDING' OR v_order.status <> 'PENDING' THEN
      RAISE EXCEPTION 'TIDAK_BISA_DIKONFIRMASI:%', v_pay.status;
    END IF;
    UPDATE payments SET status = 'PAID', paid_at = NOW(), updated_at = NOW(),
           raw_payload = COALESCE(raw_payload, '{}'::jsonb) || jsonb_build_object('confirmed_note', p_note, 'confirmed_at', NOW())
     WHERE id = v_pay.id;
    UPDATE orders SET status = 'PAID', external_status = 'PAID', updated_at = NOW() WHERE id = v_order.id;

    -- Hubungkan payment_paid ke session_id dari place_order bila ada
    SELECT e.session_id INTO v_session_id
      FROM public.storefront_events e
     WHERE e.organization_id = v_order.organization_id
       AND e.order_number = v_order.order_number
       AND e.event = 'place_order'
     ORDER BY e.created_at DESC
     LIMIT 1;

    INSERT INTO public.storefront_events (
      organization_id, session_id, event, path, order_number, value
    ) VALUES (
      v_order.organization_id,
      COALESCE(v_session_id, gen_random_uuid()),
      'payment_paid',
      '/pesanan/' || v_order.order_number,
      v_order.order_number,
      v_order.gross_amount
    );

    RETURN jsonb_build_object('status', 'PAID', 'changed', true, 'order_number', v_order.order_number);

  ELSIF p_action = 'reject' THEN
    IF v_pay.status <> 'PENDING' OR v_order.status <> 'PENDING' THEN
      RAISE EXCEPTION 'TIDAK_BISA_DIBATALKAN:%', v_pay.status;
    END IF;
    UPDATE payments SET status = 'FAILED', updated_at = NOW(),
           raw_payload = COALESCE(raw_payload, '{}'::jsonb) || jsonb_build_object('rejected_note', p_note, 'rejected_at', NOW())
     WHERE id = v_pay.id;
    UPDATE orders SET status = 'CANCELLED', external_status = 'REJECTED', updated_at = NOW() WHERE id = v_order.id;
    PERFORM apply_order_stock(v_order.id, 'RELEASED');
    RETURN jsonb_build_object('status', 'FAILED', 'changed', true, 'order_number', v_order.order_number);
  END IF;

  RAISE EXCEPTION 'AKSI_TIDAK_DIKENAL';
END;
$$;

REVOKE ALL ON FUNCTION public.storefront_confirm_payment(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.storefront_confirm_payment(UUID, TEXT, TEXT) TO service_role;

-- ----------------------------------------------------------------------------
-- 4. PURGE EVENT > 180 HARI (UU PDP)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.storefront_purge_events(p_days INTEGER DEFAULT 180)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted INTEGER;
BEGIN
  DELETE FROM public.storefront_events
   WHERE created_at < NOW() - make_interval(days => GREATEST(COALESCE(p_days, 180), 1));
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.storefront_purge_events(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.storefront_purge_events(INTEGER) TO service_role;

-- ----------------------------------------------------------------------------
-- 5. FUNGSI AGREGASI ANALITIK UNTUK TOKOL
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.storefront_analytics(
  p_org UUID,
  p_from TIMESTAMPTZ,
  p_to TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_span INTERVAL := GREATEST(p_to - p_from, INTERVAL '1 day');
  v_prev_from TIMESTAMPTZ := p_from - v_span;
  v_prev_to TIMESTAMPTZ := p_from;

  v_visitors BIGINT := 0;
  v_prev_visitors BIGINT := 0;
  v_order_sessions BIGINT := 0;
  v_prev_order_sessions BIGINT := 0;

  v_orders_placed BIGINT := 0;
  v_orders_paid BIGINT := 0;
  v_paid_revenue NUMERIC(14,2) := 0;
  v_prev_orders_placed BIGINT := 0;
  v_prev_orders_paid BIGINT := 0;
  v_prev_paid_revenue NUMERIC(14,2) := 0;

  v_funnel JSONB;
  v_products JSONB;
  v_looks JSONB;
  v_sources JSONB;
  v_devices JSONB;
  v_abandoned JSONB;
  v_daily JSONB;
BEGIN
  -- Pengunjung unik (berdasarkan session_id)
  SELECT COUNT(DISTINCT session_id),
         COUNT(DISTINCT session_id) FILTER (WHERE event = 'place_order')
    INTO v_visitors, v_order_sessions
    FROM public.storefront_events
   WHERE organization_id = p_org AND created_at >= p_from AND created_at <= p_to;

  SELECT COUNT(DISTINCT session_id),
         COUNT(DISTINCT session_id) FILTER (WHERE event = 'place_order')
    INTO v_prev_visitors, v_prev_order_sessions
    FROM public.storefront_events
   WHERE organization_id = p_org AND created_at >= v_prev_from AND created_at < v_prev_to;

  -- Pesanan & pendapatan dari tabel orders asli
  SELECT COUNT(*),
         COUNT(*) FILTER (WHERE status IN ('PAID', 'PACKED', 'SHIPPED', 'DELIVERED', 'COMPLETED')),
         COALESCE(SUM(gross_amount) FILTER (WHERE status IN ('PAID', 'PACKED', 'SHIPPED', 'DELIVERED', 'COMPLETED')), 0)
    INTO v_orders_placed, v_orders_paid, v_paid_revenue
    FROM public.orders
   WHERE organization_id = p_org AND marketplace = 'website'
     AND ordered_at >= p_from AND ordered_at <= p_to;

  SELECT COUNT(*),
         COUNT(*) FILTER (WHERE status IN ('PAID', 'PACKED', 'SHIPPED', 'DELIVERED', 'COMPLETED')),
         COALESCE(SUM(gross_amount) FILTER (WHERE status IN ('PAID', 'PACKED', 'SHIPPED', 'DELIVERED', 'COMPLETED')), 0)
    INTO v_prev_orders_placed, v_prev_orders_paid, v_prev_paid_revenue
    FROM public.orders
   WHERE organization_id = p_org AND marketplace = 'website'
     AND ordered_at >= v_prev_from AND ordered_at < v_prev_to;

  -- Funnel belanja (distinct session per langkah)
  SELECT jsonb_build_object(
    'view_item', COUNT(DISTINCT session_id) FILTER (WHERE event = 'view_item'),
    'add_to_cart', COUNT(DISTINCT session_id) FILTER (WHERE event IN ('add_to_cart', 'look_add_all')),
    'begin_checkout', COUNT(DISTINCT session_id) FILTER (WHERE event = 'begin_checkout'),
    'add_shipping_info', COUNT(DISTINCT session_id) FILTER (WHERE event = 'add_shipping_info'),
    'place_order', COUNT(DISTINCT session_id) FILTER (WHERE event = 'place_order'),
    'payment_paid', COUNT(DISTINCT session_id) FILTER (WHERE event = 'payment_paid')
  )
    INTO v_funnel
    FROM public.storefront_events
   WHERE organization_id = p_org AND created_at >= p_from AND created_at <= p_to;

  -- Performa per produk
  WITH ev AS (
    SELECT product_id,
           COUNT(DISTINCT session_id) FILTER (WHERE event = 'view_item') AS views,
           COUNT(DISTINCT session_id) FILTER (WHERE event = 'add_to_cart') AS add_to_cart
      FROM public.storefront_events
     WHERE organization_id = p_org AND product_id IS NOT NULL
       AND created_at >= p_from AND created_at <= p_to
     GROUP BY product_id
  ),
  ord AS (
    SELECT pv.product_id,
           COALESCE(SUM(oi.quantity), 0) AS qty_bought,
           COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS revenue
      FROM public.order_items oi
      JOIN public.orders o ON o.id = oi.order_id
      JOIN public.product_variants pv ON pv.id = oi.variant_id
     WHERE o.organization_id = p_org AND o.marketplace = 'website'
       AND o.status IN ('PAID', 'PACKED', 'SHIPPED', 'DELIVERED', 'COMPLETED')
       AND o.ordered_at >= p_from AND o.ordered_at <= p_to
     GROUP BY pv.product_id
  )
  SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.views DESC, t.purchases DESC), '[]'::jsonb)
    INTO v_products
    FROM (
      SELECT p.id AS product_id,
             COALESCE(sp.display_name, p.name) AS name,
             sp.slug,
             COALESCE(ev.views, 0) AS views,
             COALESCE(ev.add_to_cart, 0) AS add_to_cart,
             COALESCE(ord.qty_bought, 0) AS purchases,
             COALESCE(ord.revenue, 0) AS revenue
        FROM public.storefront_products sp
        JOIN public.products p ON p.id = sp.product_id
        LEFT JOIN ev ON ev.product_id = sp.product_id
        LEFT JOIN ord ON ord.product_id = sp.product_id
       WHERE sp.organization_id = p_org
         AND (COALESCE(ev.views, 0) > 0 OR COALESCE(ev.add_to_cart, 0) > 0 OR COALESCE(ord.qty_bought, 0) > 0)
       LIMIT 50
    ) t;

  -- Performa Lookbook
  WITH lk AS (
    SELECT look_slug,
           COUNT(DISTINCT session_id) FILTER (WHERE event = 'look_view') AS views,
           COUNT(DISTINCT session_id) FILTER (WHERE event = 'look_open_panel') AS panel_opens,
           COUNT(DISTINCT session_id) FILTER (WHERE event = 'look_add_all') AS add_alls
      FROM public.storefront_events
     WHERE organization_id = p_org AND look_slug IS NOT NULL
       AND created_at >= p_from AND created_at <= p_to
     GROUP BY look_slug
  ),
  disc AS (
    SELECT COUNT(*) AS bundle_orders
      FROM public.storefront_order_details sod
      JOIN public.orders o ON o.id = sod.order_id
     WHERE o.organization_id = p_org AND o.marketplace = 'website'
       AND o.status <> 'CANCELLED'
       AND COALESCE(sod.discount_amount, 0) > 0
       AND o.ordered_at >= p_from AND o.ordered_at <= p_to
  )
  SELECT jsonb_build_object(
    'bundle_orders', (SELECT bundle_orders FROM disc),
    'items', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'slug', l.slug,
        'title', l.title,
        'views', COALESCE(lk.views, 0),
        'panel_opens', COALESCE(lk.panel_opens, 0),
        'add_alls', COALESCE(lk.add_alls, 0)
      ) ORDER BY COALESCE(lk.views, 0) DESC)
      FROM public.storefront_looks l
      LEFT JOIN lk ON lk.look_slug = l.slug
      WHERE l.organization_id = p_org
    ), '[]'::jsonb)
  ) INTO v_looks;

  -- Sumber pengunjung
  SELECT COALESCE(jsonb_agg(row_to_json(s) ORDER BY s.sessions DESC), '[]'::jsonb)
    INTO v_sources
    FROM (
      SELECT COALESCE(NULLIF(utm_source, ''), NULLIF(referrer_host, ''), 'langsung') AS source,
             COUNT(DISTINCT session_id) AS sessions,
             COUNT(DISTINCT session_id) FILTER (WHERE event = 'place_order') AS orders
        FROM public.storefront_events
       WHERE organization_id = p_org AND created_at >= p_from AND created_at <= p_to
       GROUP BY 1
       LIMIT 15
    ) s;

  -- Perangkat
  SELECT COALESCE(jsonb_agg(row_to_json(d) ORDER BY d.sessions DESC), '[]'::jsonb)
    INTO v_devices
    FROM (
      SELECT COALESCE(device, 'desktop') AS device,
             COUNT(DISTINCT session_id) AS sessions,
             COUNT(DISTINCT session_id) FILTER (WHERE event = 'place_order') AS orders
        FROM public.storefront_events
       WHERE organization_id = p_org AND created_at >= p_from AND created_at <= p_to
       GROUP BY 1
    ) d;

  -- Checkout ditinggalkan + pesanan kedaluwarsa + top provinsi & kurir
  SELECT jsonb_build_object(
    'abandoned_sessions', (
      SELECT COUNT(DISTINCT session_id)
        FROM public.storefront_events e1
       WHERE e1.organization_id = p_org AND e1.event = 'begin_checkout'
         AND e1.created_at >= p_from AND e1.created_at <= p_to
         AND NOT EXISTS (
           SELECT 1 FROM public.storefront_events e2
            WHERE e2.organization_id = p_org AND e2.session_id = e1.session_id
              AND e2.event = 'place_order'
              AND e2.created_at >= p_from AND e2.created_at <= p_to
         )
    ),
    'expired_orders', (
      SELECT COUNT(*) FROM public.orders
       WHERE organization_id = p_org AND marketplace = 'website'
         AND status = 'CANCELLED' AND external_status = 'EXPIRED'
         AND ordered_at >= p_from AND ordered_at <= p_to
    ),
    'top_provinces', COALESCE((
      SELECT jsonb_agg(row_to_json(p))
        FROM (
          SELECT props->>'province' AS province, COUNT(*) AS count
            FROM public.storefront_events
           WHERE organization_id = p_org AND event = 'add_shipping_info'
             AND NULLIF(props->>'province', '') IS NOT NULL
             AND created_at >= p_from AND created_at <= p_to
           GROUP BY 1 ORDER BY 2 DESC LIMIT 5
        ) p
    ), '[]'::jsonb),
    'top_couriers', COALESCE((
      SELECT jsonb_agg(row_to_json(c))
        FROM (
          SELECT props->>'courier' AS courier, COUNT(*) AS count
            FROM public.storefront_events
           WHERE organization_id = p_org AND event = 'add_shipping_info'
             AND NULLIF(props->>'courier', '') IS NOT NULL
             AND created_at >= p_from AND created_at <= p_to
           GROUP BY 1 ORDER BY 2 DESC LIMIT 5
        ) c
    ), '[]'::jsonb)
  ) INTO v_abandoned;

  -- Tren harian (zona waktu WIB)
  SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.day ASC), '[]'::jsonb)
    INTO v_daily
    FROM (
      SELECT to_char((created_at AT TIME ZONE 'Asia/Jakarta')::date, 'YYYY-MM-DD') AS day,
             COUNT(DISTINCT session_id) AS sessions,
             COUNT(DISTINCT session_id) FILTER (WHERE event = 'place_order') AS orders
        FROM public.storefront_events
       WHERE organization_id = p_org AND created_at >= p_from AND created_at <= p_to
       GROUP BY (created_at AT TIME ZONE 'Asia/Jakarta')::date
    ) t;

  RETURN jsonb_build_object(
    'summary', jsonb_build_object(
      'visitors', v_visitors,
      'prev_visitors', v_prev_visitors,
      'order_sessions', v_order_sessions,
      'prev_order_sessions', v_prev_order_sessions,
      'orders_placed', v_orders_placed,
      'prev_orders_placed', v_prev_orders_placed,
      'orders_paid', v_orders_paid,
      'prev_orders_paid', v_prev_orders_paid,
      'paid_revenue', v_paid_revenue,
      'prev_paid_revenue', v_prev_paid_revenue
    ),
    'funnel', v_funnel,
    'products', v_products,
    'looks', v_looks,
    'sources', v_sources,
    'devices', v_devices,
    'abandoned_checkout', v_abandoned,
    'daily_trend', v_daily
  );
END;
$$;

REVOKE ALL ON FUNCTION public.storefront_analytics(UUID, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.storefront_analytics(UUID, TIMESTAMPTZ, TIMESTAMPTZ) TO service_role;

-- ----------------------------------------------------------------------------
-- 6. STORAGE BUCKET PUBLIK 'storefront' (MEDIA BRANDING & OG IMAGE)
-- Catatan: bila gagal karena hak akses storage, buat manual di Dashboard ->
-- Storage -> New bucket -> nama "storefront", Public: ON, limit 5 MB.
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'storefront',
  'storefront',
  true,
  5242880,
  ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "public_read_storefront_bucket" ON storage.objects;
CREATE POLICY "public_read_storefront_bucket"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'storefront');
