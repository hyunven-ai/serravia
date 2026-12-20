-- ============================================================================
-- TOKOL x SERRAVIA — MIGRASI 003: CHECKOUT, QRIS MANUAL, KONFIRMASI PEMBAYARAN
-- Jalankan SETELAH 002_serravia_storefront.sql (Supabase -> SQL Editor).
-- Idempotent: aman dijalankan lebih dari sekali.
--
-- Alur:
--   1. serravia.id memanggil storefront_place_order() (service role):
--      harga & stok dicek ulang di database, pesanan dibuat berstatus PENDING,
--      stok direservasi lewat apply_order_stock() milik Tokol, nominal unik dibuat.
--   2. Pembeli membayar QRIS sesuai nominal unik.
--   3. Admin menekan "Tandai lunas" di Tokol -> storefront_confirm_payment('confirm'):
--      pembayaran PAID, pesanan PAID (stok tetap RESERVED sampai dikirim).
--      "Batalkan" -> pembayaran FAILED, pesanan CANCELLED, stok dilepas.
--   4. Pesanan yang tidak dibayar sampai batas waktu dibatalkan otomatis
--      oleh storefront_expire_orders() (cron Serravia), stok dilepas.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Kolom tambahan detail pesanan website
-- ----------------------------------------------------------------------------
ALTER TABLE public.storefront_order_details
  ADD COLUMN IF NOT EXISTS access_token TEXT,          -- untuk halaman status pesanan tamu
  ADD COLUMN IF NOT EXISTS customer_name TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS shipping_courier TEXT,      -- jne, sicepat, ...
  ADD COLUMN IF NOT EXISTS shipping_etd TEXT,
  ADD COLUMN IF NOT EXISTS weight_grams INTEGER,
  ADD COLUMN IF NOT EXISTS subtotal NUMERIC(14,2) NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS uq_sf_order_access_token
  ON public.storefront_order_details (access_token) WHERE access_token IS NOT NULL;

-- Nominal unik: tidak boleh ada dua pembayaran manual PENDING dengan nominal sama,
-- supaya admin bisa mencocokkan mutasi QRIS dengan pesanan.
CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_pending_amount
  ON public.payments (amount) WHERE status = 'PENDING' AND provider IN ('manual_qris', 'bank_transfer');
CREATE INDEX IF NOT EXISTS idx_payments_status_expires ON public.payments (status, expires_at);
CREATE INDEX IF NOT EXISTS idx_payments_order ON public.payments (order_id);

-- ----------------------------------------------------------------------------
-- 2. Buat pesanan (atomik)
--    p_input = {
--      "items": [{"variant_id": "...", "quantity": 1}],
--      "customer": {"name": "...", "email": "...", "phone": "..."},
--      "address": {...},                     -- salinan alamat lengkap
--      "shipping": {"courier": "jne", "service": "REG", "cost": 18000, "etd": "2-3 hari"},
--      "weight_grams": 1200,
--      "notes": "...",
--      "provider": "manual_qris",
--      "ttl_minutes": 720
--    }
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
  v_subtotal NUMERIC(14,2) := 0;
  v_cogs NUMERIC(14,2) := 0;
  v_discount NUMERIC(14,2) := 0;
  v_bundle JSONB := '{}'::jsonb;
  v_shipping NUMERIC(14,2);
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

  -- Gabungkan item per varian, urutkan agar kunci baris selalu berurutan (hindari deadlock).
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
           COALESCE(sp.display_name, p.name) AS product_name
      INTO v_row
      FROM product_variants v
      JOIN products p ON p.id = v.product_id AND p.status <> 'ARCHIVED'
      JOIN storefront_products sp ON sp.product_id = p.id AND sp.is_published
     WHERE v.id = v_item.variant_id AND v.organization_id = v_conn.organization_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'PRODUK_TIDAK_TERSEDIA:%', v_item.variant_id;
    END IF;

    -- Kunci baris stok gudang utama (tempat apply_order_stock mereservasi).
    INSERT INTO inventory (organization_id, warehouse_id, variant_id, on_hand)
    VALUES (v_conn.organization_id, v_wh, v_item.variant_id, 0)
    ON CONFLICT (warehouse_id, variant_id) DO NOTHING;
    SELECT available INTO v_available FROM inventory
     WHERE warehouse_id = v_wh AND variant_id = v_item.variant_id FOR UPDATE;
    IF COALESCE(v_available, 0) < v_item.quantity THEN
      RAISE EXCEPTION 'STOK_TIDAK_CUKUP:%:%', v_row.sku, GREATEST(COALESCE(v_available, 0), 0);
    END IF;

    v_subtotal := v_subtotal + v_row.selling_price * v_item.quantity;
    v_cogs := v_cogs + COALESCE(v_row.cost_price, 0) * v_item.quantity;
  END LOOP;

  -- Diskon "beli satu look" (fungsi dari 004_serravia_looks.sql, bila sudah dijalankan).
  IF to_regprocedure('public.storefront_bundle_discount(uuid,jsonb)') IS NOT NULL THEN
    EXECUTE 'SELECT public.storefront_bundle_discount($1, $2)'
      INTO v_bundle USING v_conn.organization_id, p_input->'items';
    v_discount := LEAST(COALESCE((v_bundle->>'discount')::NUMERIC, 0), v_subtotal);
  END IF;

  -- Nominal unik 1..999 (diserialkan agar dua checkout bersamaan tidak bentrok).
  PERFORM pg_advisory_xact_lock(hashtext('serravia_unique_amount'));
  v_code := NULL;
  FOR v_try IN 1..60 LOOP
    v_code := 1 + floor(random() * 999)::INTEGER;
    v_total := v_subtotal - v_discount + v_shipping + v_code;
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM payments WHERE status = 'PENDING' AND amount = v_total
         AND provider IN ('manual_qris', 'bank_transfer'));
    v_code := NULL;
  END LOOP;
  IF v_code IS NULL THEN
    RAISE EXCEPTION 'KODE_UNIK_PENUH';
  END IF;

  -- Nomor pesanan: SRV-YYMMDD-XXXXX (zona waktu WIB).
  FOR v_try IN 1..10 LOOP
    v_order_number := 'SRV-' || to_char(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYMMDD') || '-' ||
                      upper(substr(replace(gen_random_uuid()::TEXT, '-', ''), 1, 5));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM orders WHERE organization_id = v_conn.organization_id AND order_number = v_order_number);
  END LOOP;

  v_token := replace(gen_random_uuid()::TEXT, '-', '') || replace(gen_random_uuid()::TEXT, '-', '');
  v_expires := NOW() + make_interval(mins => v_ttl);

  INSERT INTO orders (organization_id, marketplace_connection_id, order_number, external_order_id, marketplace,
                      customer_name, status, courier, gross_amount, marketplace_fee, net_profit, ordered_at, updated_at)
  VALUES (v_conn.organization_id, v_conn.id, v_order_number, v_order_number, 'website',
          left(p_input->'customer'->>'name', 120), 'PENDING',
          upper(COALESCE(p_input->'shipping'->>'courier', '')) || ' ' || COALESCE(p_input->'shipping'->>'service', ''),
          v_total, 0, v_subtotal - v_discount - v_cogs, NOW(), NOW())
  RETURNING id INTO v_order_id;

  INSERT INTO order_items (order_id, variant_id, sku, product_name, variant_name, quantity, unit_price, unit_cogs)
  SELECT v_order_id, v.id, v.sku, COALESCE(sp.display_name, p.name), v.variant_name, i.quantity, v.selling_price, COALESCE(v.cost_price, 0)
    FROM _sf_items i
    JOIN product_variants v ON v.id = i.variant_id
    JOIN products p ON p.id = v.product_id
    JOIN storefront_products sp ON sp.product_id = p.id;

  INSERT INTO storefront_order_details (order_id, email, phone, customer_name, shipping_address, shipping_service,
                                        shipping_courier, shipping_etd, shipping_cost, discount_amount, weight_grams, subtotal, notes,
                                        access_token, reservation_expires_at)
  VALUES (v_order_id, lower(p_input->'customer'->>'email'), p_input->'customer'->>'phone', p_input->'customer'->>'name',
          COALESCE(p_input->'address', '{}'::jsonb), p_input->'shipping'->>'service', p_input->'shipping'->>'courier',
          p_input->'shipping'->>'etd', v_shipping, v_discount, NULLIF(p_input->>'weight_grams', '')::INTEGER, v_subtotal,
          left(NULLIF(p_input->>'notes', ''), 500), v_token, v_expires);

  INSERT INTO payments (order_id, provider, external_id, method, unique_code, amount, status, expires_at)
  VALUES (v_order_id, v_provider, v_order_number, CASE WHEN v_provider = 'manual_qris' THEN 'qris' ELSE 'transfer' END,
          v_code, v_total, 'PENDING', v_expires);

  PERFORM apply_order_stock(v_order_id, 'RESERVED');

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'access_token', v_token,
    'subtotal', v_subtotal,
    'shipping_cost', v_shipping,
    'discount', v_discount,
    'bundles', COALESCE(v_bundle->'looks', '[]'::jsonb),
    'unique_code', v_code,
    'total', v_total,
    'expires_at', v_expires
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Batalkan otomatis pesanan yang lewat batas bayar (dipanggil cron Serravia)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.storefront_expire_orders()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pay RECORD;
  v_count INTEGER := 0;
BEGIN
  FOR v_pay IN
    SELECT py.id, py.order_id FROM payments py
     WHERE py.status = 'PENDING' AND py.expires_at < NOW()
       AND py.provider IN ('manual_qris', 'bank_transfer')
     FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE payments SET status = 'EXPIRED', updated_at = NOW() WHERE id = v_pay.id;
    UPDATE orders SET status = 'CANCELLED', external_status = 'EXPIRED', updated_at = NOW()
     WHERE id = v_pay.order_id AND status = 'PENDING';
    PERFORM apply_order_stock(v_pay.order_id, 'RELEASED');
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Konfirmasi / batalkan pembayaran dari Tokol
--    p_action: 'confirm' (Tandai lunas) | 'reject' (Batalkan pesanan)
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

-- Hanya server (service role) yang boleh memanggil fungsi-fungsi ini.
REVOKE ALL ON FUNCTION public.storefront_place_order(JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.storefront_expire_orders() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.storefront_confirm_payment(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.storefront_place_order(JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.storefront_expire_orders() TO service_role;
GRANT EXECUTE ON FUNCTION public.storefront_confirm_payment(UUID, TEXT, TEXT) TO service_role;
