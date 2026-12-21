-- Parts Lookup: the brand of a price list, shown as a tag on every part in it (December 2026, the
-- owner: "in the parts lookup you have to add the tag of JCB to every part").
--
-- The brand belongs to the list, not to each of its ~87,700 lines: one price list is one maker's.
-- Lists uploaded before this column existed were JCB's dealer price list, so the default is JCB.
-- Additive. Applied as migration reference_list_brand.

alter table public.jde_reference_lists
  add column if not exists brand text not null default 'JCB'
  check (char_length(trim(brand)) between 1 and 40);
