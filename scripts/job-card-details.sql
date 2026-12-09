-- Job cards, the details a workshop job card carries (December 2026, the owner: "the job card is
-- kinda broken ... lots of features missing"): the customer's phone, the machine's hour meter
-- reading, the mechanic on the job, the date promised to the customer, the estimate given, the
-- labour charge (added to the job's bill as its own line when it is billed), and the work done.
--
-- Additive, every column optional; existing job cards are unchanged. Applied as migration
-- job_card_details. Service role only, like every jde_ table.

alter table public.jde_job_cards
  add column if not exists phone text not null default '' check (char_length(phone) <= 20),
  add column if not exists hour_meter text not null default '' check (char_length(hour_meter) <= 20),
  add column if not exists mechanic text not null default '' check (char_length(mechanic) <= 60),
  add column if not exists promised_on date,
  add column if not exists estimate numeric(12,2) check (estimate is null or estimate >= 0),
  add column if not exists labour numeric(12,2) check (labour is null or labour >= 0),
  add column if not exists work_done text not null default '' check (char_length(work_done) <= 1000);
