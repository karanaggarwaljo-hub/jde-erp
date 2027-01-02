-- Daily Sales: a sale recorded without giving the customer a bill (the owner, January 2027).
--
-- It is saved by the same transaction a bill is (jde_save_sales_invoice), into the same tables, so it
-- moves stock and the customer's balance and counts in every report and in the GST summary. What is
-- added here is only its number and how it was paid:
--   * a new one takes the next CS-<n>, a series of its own, so the shop's bill numbers are never used
--     up by it. A number once given is remembered in jde_number_floors, so deleting a sale never hands
--     its number to another one.
--   * mode says Cash, UPI or Credit. jde_save_sales_invoice leaves mode alone on an edit, so it is set
--     here.
-- A sale that is not fully paid needs a saved customer. Only a CS- sale can be changed through this;
-- once it has a bill number it is changed in Sales like any bill.
--
-- A new function only: no table, row or existing function is changed.
create or replace function public.jde_save_counter_sale(
  p_company_id text, p_sale_id text, p_customer_id text, p_date text, p_items jsonb,
  p_total numeric, p_paid numeric, p_status text, p_mode text, p_gst_percent numeric, p_gst_amount numeric
) returns public.jde_invoices
language plpgsql
set search_path to 'public'
as $function$
declare
  v_customer_id text := nullif(btrim(coalesce(p_customer_id, '')), '');
  v_label text := 'Walk-in Customer';
  v_id text := nullif(btrim(coalesce(p_sale_id, '')), '');
  v_edit boolean := v_id is not null;
  v_number integer;
  v_sale public.jde_invoices%rowtype;
begin
  if p_mode is null or p_mode not in ('Cash', 'UPI', 'Credit') then raise exception 'Choose how the sale was paid.'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Add at least one item.'; end if;
  if coalesce(p_total, 0) <= 0 then raise exception 'The sale comes to nothing. Type the prices.'; end if;
  if v_customer_id is not null then
    select c.name into v_label from public.jde_customers c where c.id = v_customer_id and c.company_id = p_company_id;
    if not found then raise exception 'That customer was not found in this company.'; end if;
  elsif coalesce(p_paid, 0) + 0.005 < p_total then
    raise exception 'It is not fully paid, so choose the customer who owes it.';
  end if;

  if v_edit then
    if v_id !~ '^CS-\d+$' then raise exception '% has a bill, so change it in Sales.', v_id; end if;
  else
    -- The same lock every new bill takes, so two computers saving together cannot take one number.
    perform pg_advisory_xact_lock(hashtext('jde-invoice-number'));
    select greatest(coalesce(max(substring(i.id from '^CS-(\d{1,9})$')::int), 1000), public.jde_number_floor('CS')) + 1
      into v_number from public.jde_invoices i;
    v_id := 'CS-' || v_number;
    insert into public.jde_number_floors (prefix, last_used) values ('CS', v_number)
    on conflict (prefix) do update set last_used = greatest(public.jde_number_floors.last_used, excluded.last_used);
  end if;

  select * into v_sale from public.jde_save_sales_invoice(
    p_company_id, v_id, v_edit, v_label, null, v_customer_id, 0, p_total - coalesce(p_paid, 0), p_date, p_items,
    p_total, coalesce(p_paid, 0), p_status, p_mode, 0, 0, p_gst_percent, p_gst_amount, 'inclusive');
  update public.jde_invoices i set mode = p_mode where i.id = v_sale.id and i.company_id = p_company_id returning * into v_sale;
  return v_sale;
end;
$function$;
revoke all on function public.jde_save_counter_sale(text, text, text, text, jsonb, numeric, numeric, text, text, numeric, numeric) from public, anon, authenticated;
grant execute on function public.jde_save_counter_sale(text, text, text, text, jsonb, numeric, numeric, text, text, numeric, numeric) to service_role;
