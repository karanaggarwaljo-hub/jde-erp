-- What each supplier calls a part (December 2026, the owner: "when it shows the item and it does not
-- match ... there should be an option in which I am able to select the item ... a different supplier
-- names the same item differently").
--
-- When a line on a scanned or uploaded supplier bill is linked by hand to a part already in stock,
-- the supplier's wording is kept here, so that supplier's next bill matches that line by itself
-- (lib/import-matching.ts). Per supplier: one supplier's "PIN BUSH 50X60" says nothing about
-- another's. name_key is the wording reduced to lowercase letters and digits.
--
-- Additive. A part that is deleted or merged away takes its remembered names with it.
-- Applied as migration supplier_part_names. Service role only, like every jde_ table.

create table if not exists public.jde_supplier_part_names (
  id text primary key default gen_random_uuid()::text,
  company_id text not null references public.jde_companies(id) on delete cascade,
  supplier text not null check (char_length(trim(supplier)) between 1 and 200),
  name_key text not null check (char_length(name_key) between 1 and 300),
  supplier_text text not null default '' check (char_length(supplier_text) <= 300),
  product_id text not null references public.jde_products(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (company_id, supplier, name_key)
);
create index if not exists jde_supplier_part_names_product_idx on public.jde_supplier_part_names (product_id);
alter table public.jde_supplier_part_names enable row level security;
revoke all on public.jde_supplier_part_names from anon, authenticated;
grant all on public.jde_supplier_part_names to service_role;
