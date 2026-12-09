-- What the GST portal said about a customer's GSTIN, noted by hand after "Check status"
-- (December 2026): active, suspended or cancelled, and the day it was checked. Blank is "not
-- checked". The bill warns before billing a GSTIN marked suspended or cancelled.
alter table public.jde_customers add column if not exists gst_status text check (gst_status in ('active', 'suspended', 'cancelled'));
alter table public.jde_customers add column if not exists gst_checked_on date;
