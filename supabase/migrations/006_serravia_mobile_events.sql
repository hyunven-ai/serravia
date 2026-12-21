-- ============================================================================
-- TOKOL x SERRAVIA — MIGRASI 006: EVENT ANALITIK MOBILE (WISHLIST, FILTER, MENU)
-- Jalankan SETELAH 005_serravia_settings.sql. Idempotent.
-- ============================================================================

ALTER TABLE public.storefront_events
  DROP CONSTRAINT IF EXISTS storefront_events_event_check;

ALTER TABLE public.storefront_events
  ADD CONSTRAINT storefront_events_event_check
  CHECK (event IN (
    'page_view', 'view_item', 'add_to_cart', 'remove_from_cart', 'view_cart',
    'begin_checkout', 'add_shipping_info', 'place_order', 'payment_paid',
    'look_view', 'look_open_panel', 'look_add_all', 'try_on_start', 'chat_open',
    'add_to_wishlist', 'filter_apply', 'category_menu_open'
  ));
