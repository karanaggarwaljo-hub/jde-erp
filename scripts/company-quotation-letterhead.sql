-- The letterhead quotations are printed on (components/sales/Letterhead.tsx), after the owner's paper
-- one: a second mobile number and the "Deals in" line, each printed only when filled in
-- (Settings -> Companies -> Edit). The rest of the letterhead is already in this table.
--
-- Additive: two columns that may be blank. No row is changed.

alter table public.jde_companies
  add column if not exists second_phone text,
  add column if not exists deals_in text;
