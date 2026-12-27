-- Parts Lookup: the shop's own names for a part (December 2026, the owner: "in the parts lookup add
-- the option of different name as the items in the local slangs are called differently").
--
-- A local name belongs to a part number, not to one upload of the price list, so it stays when a new
-- list replaces the old one. part_key is the part number in upper case with everything but letters
-- and digits removed (lib/reference-parts.ts partKey); name_key is the name reduced the same way but
-- keeping letters of any script, so a name typed in Hindi is kept whole (lib/reference-parts.ts
-- wordKey). Each name is also written into the search key of the price-list lines with that part
-- number, so the Lookup search finds the part by it.
--
-- Additive. Applied as migration part_local_names. Service role only, like every jde_ table.

create table if not exists public.jde_part_local_names (
  id text primary key default gen_random_uuid()::text,
  company_id text not null references public.jde_companies(id) on delete cascade,
  part_key text not null check (char_length(part_key) between 1 and 80),
  part_number text not null check (char_length(part_number) between 1 and 80),
  name text not null check (char_length(trim(name)) between 1 and 60),
  name_key text not null check (char_length(name_key) between 1 and 60),
  added_by text,
  created_at timestamptz not null default now(),
  unique (company_id, part_key, name_key)
);
create index if not exists jde_part_local_names_part_idx on public.jde_part_local_names (company_id, part_key);

alter table public.jde_part_local_names enable row level security;
revoke all on public.jde_part_local_names from anon, authenticated;
grant all on public.jde_part_local_names to service_role;
