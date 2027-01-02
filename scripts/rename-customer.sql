-- Change a customer's name (January 2027, at the owner's request: "there is no option to add or change
-- the customer name").
--
-- A bill finds its customer by name, so the name could only be fixed on the day the customer was added:
-- changed on the customer alone, every earlier bill would have belonged to nobody and the ledger, the
-- balance and the last-price hints would have stopped matching. This changes it everywhere it is
-- written, in one transaction: bills, receipts, quotations, short settlements, repair jobs, cheques
-- and the cash book. Nothing else on those records moves, and no balance changes.
--
-- Refused: a blank name, the counter's own 'Walk-in Customer', and a name another customer of the
-- company already has (their bills could not be told apart). Also refused when two customers already
-- share the old name, for the same reason.
--
-- A cancelled bill keeps its copy of itself as it was issued, so it still prints the old name. The
-- audit log keeps the old name as history.
create or replace function public.jde_rename_customer(p_company_id text, p_customer_id text, p_name text)
returns jsonb
language plpgsql
set search_path to 'public'
as $function$
declare
  v_new text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_customer public.jde_customers%rowtype;
  v_bills integer; v_payments integer; v_quotations integer;
begin
  perform pg_advisory_xact_lock(hashtext('jde-customer-name:' || coalesce(p_company_id, '')));
  select * into v_customer from public.jde_customers c where c.id = p_customer_id and c.company_id = p_company_id for update;
  if not found then raise exception 'Customer not found for the active company.'; end if;
  if v_new = '' then raise exception 'Type the customer''s name.'; end if;
  if length(v_new) > 150 then raise exception 'That name is too long. Use up to 150 letters.'; end if;
  if v_new = v_customer.name then
    return jsonb_build_object('name', v_new, 'bills', 0, 'payments', 0, 'quotations', 0);
  end if;
  if lower(v_new) = 'walk-in customer' then raise exception 'Walk-in Customer is the name for counter sales. Type the customer''s own name.'; end if;
  if exists (select 1 from public.jde_customers c where c.company_id = p_company_id and c.id <> v_customer.id and lower(btrim(c.name)) = lower(v_new)) then
    raise exception 'Another customer is already saved as %. Add something to tell them apart, like the city.', v_new;
  end if;
  if exists (select 1 from public.jde_customers c where c.company_id = p_company_id and c.id <> v_customer.id and c.name = v_customer.name) then
    raise exception 'Two customers are saved as %, so their bills cannot be told apart. The name cannot be changed here.', v_customer.name;
  end if;

  update public.jde_customers c set name = v_new where c.id = v_customer.id;
  update public.jde_invoices i set customer = v_new where i.company_id = p_company_id and i.customer = v_customer.name;
  get diagnostics v_bills = row_count;
  update public.jde_payments_received p set customer = v_new where p.company_id = p_company_id and p.customer_id = v_customer.id;
  get diagnostics v_payments = row_count;
  update public.jde_quotations q set customer = v_new
   where q.company_id = p_company_id and (q.customer_id = v_customer.id or (q.customer_id is null and q.customer = v_customer.name));
  get diagnostics v_quotations = row_count;
  update public.jde_invoice_writeoffs w set customer = v_new
   where w.company_id = p_company_id and (w.customer_id = v_customer.id or (w.customer_id is null and w.customer = v_customer.name));
  update public.jde_job_cards j set customer = v_new where j.company_id = p_company_id and j.customer = v_customer.name;
  update public.jde_cheques q set party = v_new where q.company_id = p_company_id and q.party_type = 'customer' and q.party = v_customer.name;
  update public.jde_money_entries m set party = v_new
   where m.company_id = p_company_id and m.source_type in ('invoice', 'sales_return') and m.party = v_customer.name;

  return jsonb_build_object('name', v_new, 'bills', v_bills, 'payments', v_payments, 'quotations', v_quotations);
end;
$function$;
revoke all on function public.jde_rename_customer(text, text, text) from public, anon, authenticated;
grant execute on function public.jde_rename_customer(text, text, text) to service_role;
