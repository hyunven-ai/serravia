-- Hapus semua data contoh (SKU "CONTOH-") beserta varian, stok, data website, dan look contoh.
-- Jalankan di Supabase > SQL Editor. Pesanan uji yang memakai produk contoh ikut dibatalkan dulu.
DO $$
DECLARE r RECORD;
BEGIN
  -- batalkan pesanan PENDING yang berisi produk contoh agar stok reservasi dilepas
  FOR r IN
    SELECT DISTINCT o.id FROM public.orders o
    JOIN public.order_items oi ON oi.order_id = o.id
    JOIN public.product_variants v ON v.id = oi.variant_id
    WHERE v.sku LIKE 'CONTOH-%' AND o.status = 'PENDING'
  LOOP
    PERFORM public.apply_order_stock(r.id, 'RELEASED');
    UPDATE public.orders SET status = 'CANCELLED' WHERE id = r.id;
  END LOOP;
END $$;
DELETE FROM public.storefront_looks WHERE slug LIKE 'contoh-%';
DELETE FROM public.products WHERE base_sku LIKE 'CONTOH-%';
