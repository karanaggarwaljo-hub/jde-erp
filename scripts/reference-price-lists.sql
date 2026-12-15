-- Parts Lookup: a supplier's price list kept as a reference (December 2026, the owner: "with the help of
-- this list can you make a lookup feature in which it's not added in the inventory but it's added as
-- the reference for me, just to find the product").
--
-- A price list (the JCB dealer price list: about 87,700 parts) is uploaded from the Parts Lookup screen
-- and searched there. It is never stock: nothing here is read by Stock, Sales, Purchases or Reports.
-- One list per company is active; uploading a new one loads it beside the old one and swaps it in when
-- every row is in, so a failed upload never leaves the screen half empty (app/api/reference).
--
-- part_key and search_key are the part number, and the part number with its description, in upper
-- case with everything but letters and digits removed: "332/Y7055 BOOM RAM" is 332Y7055BOOMRAM, so a
-- search for "boom ram" or "332-y7055" finds it however the list spaced it.
--
-- Additive. Deleting a list deletes its parts. Applied as migration reference_price_lists.
-- Service role only, like every jde_ table.

create table if not exists public.jde_reference_lists (
  id text primary key default gen_random_uuid()::text,
  company_id text not null references public.jde_companies(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 200),
  file_name text not null default '' check (char_length(file_name) <= 300),
  row_count integer not null default 0,
  status text not null default 'loading' check (status in ('loading', 'active')),
  uploaded_by text,
  created_at timestamptz not null default now()
);
create index if not exists jde_reference_lists_company_idx on public.jde_reference_lists (company_id, status, created_at desc);

create table if not exists public.jde_reference_parts (
  id bigint generated always as identity primary key,
  list_id text not null references public.jde_reference_lists(id) on delete cascade,
  company_id text not null references public.jde_companies(id) on delete cascade,
  part_number text not null check (char_length(part_number) between 1 and 80),
  part_key text not null,
  description text not null default '',
  search_key text not null,
  dealer_price numeric,
  retail_price numeric,
  mrp numeric,
  hsn_code text not null default '',
  gst_percent numeric,
  cat1 text not null default '',
  cat2 text not null default '',
  part_type text not null default '',
  machine text not null default '',
  fits_3dx text not null default ''
);
create index if not exists jde_reference_parts_list_idx on public.jde_reference_parts (list_id, part_type);
create index if not exists jde_reference_parts_key_idx on public.jde_reference_parts (list_id, part_key);

alter table public.jde_reference_lists enable row level security;
alter table public.jde_reference_parts enable row level security;
revoke all on public.jde_reference_lists from anon, authenticated;
revoke all on public.jde_reference_parts from anon, authenticated;
grant all on public.jde_reference_lists to service_role;
grant all on public.jde_reference_parts to service_role;
