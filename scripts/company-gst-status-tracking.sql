-- Settings → Companies: whether customers carry a GST status noted from the GST portal, and bills
-- warn on cancelled or suspended ones (December 2026). On unless switched off.
alter table public.jde_companies add column if not exists gst_status_tracking boolean not null default true;
