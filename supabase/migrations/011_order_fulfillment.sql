-- ============================================================================
-- TOKOL x SERRAVIA — MIGRASI 011: PROSES PESANAN (KEMAS, KIRIM, SELESAI)
-- Jalankan SETELAH 010a_revoke_view_writes.sql (Supabase -> SQL Editor).
-- Idempotent: aman dijalankan lebih dari sekali. File identik di repo Tokol & Serravia.
--
-- Hanya menambah satu fungsi; tidak mengubah tabel atau data yang ada.
--
--   pack            : PAID    -> PACKED
--   ship            : PACKED  -> SHIPPED   (simpan kurir & resi, stok dipotong)
--   complete        : SHIPPED -> DELIVERED
--   update_tracking : koreksi kurir & resi selama masih SHIPPED
--
-- Status dan stok berubah dalam satu transaksi. Baris pesanan dikunci, jadi klik ganda atau
-- dua tab yang bersamaan hanya mengubah status dan memotong stok satu kali.
-- Pesanan marketplace ditolak: statusnya ditentukan marketplace dan akan ditimpa sinkronisasi.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.advance_order_fulfillment(
  p_org_id UUID,
  p_order_id UUID,
  p_action TEXT,
  p_courier TEXT DEFAULT NULL,
  p_tracking_number TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order RECORD;
  v_from TEXT;
  v_to TEXT;
  v_courier TEXT := NULLIF(btrim(p_courier), '');
  v_tracking TEXT := NULLIF(btrim(p_tracking_number), '');
  v_stock_state TEXT;
BEGIN
  CASE p_action
    WHEN 'pack' THEN v_from := 'PAID'; v_to := 'PACKED';
    WHEN 'ship' THEN v_from := 'PACKED'; v_to := 'SHIPPED';
    WHEN 'complete' THEN v_from := 'SHIPPED'; v_to := 'DELIVERED';
    WHEN 'update_tracking' THEN v_from := 'SHIPPED'; v_to := 'SHIPPED';
    ELSE RAISE EXCEPTION 'AKSI_TIDAK_DIKENAL';
  END CASE;

  SELECT * INTO v_order FROM public.orders
   WHERE id = p_order_id AND organization_id = p_org_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PESANAN_TIDAK_DITEMUKAN';
  END IF;
  IF v_order.marketplace NOT IN ('website', 'whatsapp', 'offline') THEN
    RAISE EXCEPTION 'PESANAN_MARKETPLACE';
  END IF;

  IF p_action IN ('ship', 'update_tracking') THEN
    IF v_courier IS NULL OR char_length(v_courier) > 60 THEN
      RAISE EXCEPTION 'KURIR_TIDAK_VALID';
    END IF;
    IF v_tracking IS NULL AND v_order.marketplace = 'website' THEN
      RAISE EXCEPTION 'RESI_WAJIB';
    END IF;
    IF v_tracking IS NOT NULL AND v_tracking !~ '^[A-Za-z0-9-]{6,40}$' THEN
      RAISE EXCEPTION 'RESI_TIDAK_VALID';
    END IF;
  END IF;

  -- Klik ganda: permintaan yang sama sudah selesai diproses. Pengiriman dengan resi berbeda
  -- bukan pengulangan, jadi ditolak di bawah supaya resinya tidak hilang diam-diam.
  IF v_order.status = v_to
     AND (p_action IN ('pack', 'complete')
          OR (v_order.courier IS NOT DISTINCT FROM v_courier
              AND v_order.tracking_number IS NOT DISTINCT FROM v_tracking)) THEN
    RETURN jsonb_build_object('status', v_to, 'changed', false, 'order_number', v_order.order_number);
  END IF;

  IF v_order.status <> v_from THEN
    RAISE EXCEPTION 'STATUS_TIDAK_SESUAI:%', v_order.status;
  END IF;

  IF p_action = 'ship' THEN
    -- Kunci stok berurutan per varian, sama seperti checkout, supaya tidak saling mengunci.
    PERFORM 1 FROM public.inventory i
     WHERE i.organization_id = p_org_id
       AND i.variant_id IN (SELECT oi.variant_id FROM public.order_items oi WHERE oi.order_id = p_order_id)
     ORDER BY i.variant_id, i.warehouse_id
     FOR UPDATE;
    PERFORM public.apply_order_stock(p_order_id, 'DEDUCTED');
    -- apply_order_stock diam saja bila transisinya tidak berlaku (mis. stok sudah dilepas).
    SELECT stock_state INTO v_stock_state FROM public.orders WHERE id = p_order_id;
    IF v_stock_state <> 'DEDUCTED' THEN
      RAISE EXCEPTION 'STOK_TIDAK_SESUAI:%', v_stock_state;
    END IF;
  END IF;

  UPDATE public.orders SET
    status = v_to,
    courier = CASE WHEN p_action IN ('ship', 'update_tracking') THEN v_courier ELSE courier END,
    tracking_number = CASE WHEN p_action IN ('ship', 'update_tracking') THEN v_tracking ELSE tracking_number END,
    updated_at = NOW()
  WHERE id = p_order_id;

  RETURN jsonb_build_object('status', v_to, 'changed', true, 'order_number', v_order.order_number);
END;
$$;

-- Hanya server (service role) yang boleh memanggil fungsi ini.
REVOKE ALL ON FUNCTION public.advance_order_fulfillment(UUID, UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advance_order_fulfillment(UUID, UUID, TEXT, TEXT, TEXT) TO service_role;

-- API Supabase langsung mengenali fungsi baru ini.
NOTIFY pgrst, 'reload schema';
