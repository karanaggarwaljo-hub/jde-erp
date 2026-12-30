-- The first online shop (July 2026) left six tables open to anyone with the public key. Nothing uses
-- them now: not the ERP, not the website. This takes the public permissions away.
--
-- No rows are touched, no table is altered or removed, and a GRANT would put it back.

revoke all on table public.products, public.orders, public.order_items, public.profiles, public.reviews, public.subscribers from anon, authenticated;
revoke execute on function public.update_product_rating() from public, anon, authenticated;
