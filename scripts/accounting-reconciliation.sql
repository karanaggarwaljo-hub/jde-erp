-- Apply before switching the application. No historical bills or stock balances are rewritten.
begin;
alter table public.jde_po_items add column if not exists supplier_unit_cost numeric;
alter table public.jde_sales_return_items add column if not exists restored_draws jsonb;

create or replace function public.jde_order_due(p_order public.jde_purchase_orders)
returns numeric language sql stable set search_path=public as $$
  select greatest(0,round(coalesce(p_order.total,0) - coalesce(p_order.paid,0)
    - coalesce((select sum(r.total) from public.jde_purchase_returns r
       where r.company_id=p_order.company_id and r.purchase_order_id=p_order.id),0),2))
$$;

CREATE OR REPLACE FUNCTION public.jde_save_purchase_checked(p_gst_rate numeric, p_gst_amount numeric, p_company_id text, p_supplier_id text, p_supplier_name text, p_date text, p_received_at text, p_items jsonb, p_total numeric, p_paid numeric, p_status text, p_source_file_hash text DEFAULT NULL::text, p_supplier_invoice_no text DEFAULT NULL::text, p_supplier_invoice_date text DEFAULT NULL::text)
 RETURNS jde_purchase_orders
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_po_id text; v_grn_id text; v_item jsonb; v_due numeric;
  v_existing_po_id text; v_bill text; result jde_purchase_orders;
begin
  if p_gst_amount < 0 or p_gst_amount > p_total or p_paid < 0 or p_paid > p_total
     or p_total is null or p_total <= 0 or jsonb_array_length(p_items)=0 then
    raise exception 'Check the purchase total, tax and payment.';
  end if;
  if p_supplier_invoice_date is not null and (p_supplier_invoice_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or p_supplier_invoice_date::date > p_date::date) then
    raise exception 'Check the date on the supplier bill.';
  end if;
  if p_source_file_hash is not null then
    select id into v_existing_po_id from jde_purchase_orders
      where company_id = p_company_id and source_file_hash = p_source_file_hash limit 1;
    if v_existing_po_id is not null then
      raise exception 'This exact invoice file has already been recorded as purchase % — it cannot be recorded again.', v_existing_po_id;
    end if;
  end if;

  -- Business-level duplicate control, which the file hash cannot give: the same bill re-typed, or
  -- re-photographed into a different file, is still the same bill and must not be paid twice.
  v_bill := nullif(trim(coalesce(p_supplier_invoice_no, '')), '');
  if v_bill is not null then
    select id into v_existing_po_id from jde_purchase_orders
      where company_id = p_company_id
        and lower(trim(supplier)) = lower(trim(p_supplier_name))
        and upper(trim(supplier_invoice_no)) = upper(v_bill)
      limit 1;
    if v_existing_po_id is not null then
      raise exception 'Bill % from % is already recorded as purchase %. Recording it again would pay the same bill twice.', v_bill, p_supplier_name, v_existing_po_id;
    end if;
  end if;

  select 'PO-' || (greatest(coalesce(max(substring(id from '\d+$')::int), 1000), public.jde_number_floor('PO')) + 1) into v_po_id from jde_purchase_orders;
  select 'GRN-' || (greatest(coalesce(max(substring(id from '\d+$')::int), 1000), public.jde_number_floor('GRN')) + 1) into v_grn_id from jde_grns;

  begin
    insert into jde_purchase_orders (id, company_id, supplier, date, items, total, paid, status, source_file_hash, supplier_invoice_no, supplier_invoice_date, gst_rate, gst_amount)
    values (v_po_id, p_company_id, p_supplier_name, p_date, jsonb_array_length(p_items), p_total, p_paid, p_status, p_source_file_hash, v_bill, nullif(trim(coalesce(p_supplier_invoice_date, '')), ''), p_gst_rate, round(p_gst_amount,2))
    returning * into result;
  exception when unique_violation then
    -- Reached only when two saves of the same bill race each other past the check above.
    raise exception 'This bill from % has already been recorded as a purchase — it cannot be recorded again.', p_supplier_name;
  end;

  insert into jde_grns (id, company_id, po_number, supplier, received_at, status)
  values (v_grn_id, p_company_id, v_po_id, p_supplier_name, p_received_at, 'verified');

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    if coalesce((v_item->>'qty')::numeric,0)<=0 or coalesce((v_item->>'unit_cost')::numeric,-1)<0
       or (v_item->>'supplier_unit_cost')::numeric < 0 then raise exception 'Invalid purchase line.'; end if;
    insert into jde_po_items (company_id, po_id, product_id, part_number, name, qty, unit_cost, line_total, supplier_unit_cost)
    values (
      p_company_id, v_po_id,
      nullif(v_item->>'product_id', ''),
      coalesce(v_item->>'part_number', ''),
      coalesce(v_item->>'name', ''),
      (v_item->>'qty')::numeric,
      (v_item->>'unit_cost')::numeric,
      (v_item->>'line_total')::numeric,
      coalesce((v_item->>'supplier_unit_cost')::numeric,(v_item->>'unit_cost')::numeric)
    );
    if nullif(v_item->>'product_id', '') is not null then
      perform jde_add_stock_layer(v_item->>'product_id', (v_item->>'qty')::numeric, (v_item->>'unit_cost')::numeric, v_po_id, true);
    end if;
  end loop;

  v_due := p_total - p_paid;
  if v_due > 0 and p_supplier_id is not null then
    perform jde_adjust_supplier_balance(p_supplier_id, v_due);
  end if;

  return result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.jde_record_purchase_return(p_company_id text, p_po_id text, p_supplier_id text, p_lines jsonb, p_note text DEFAULT ''::text)
 RETURNS TABLE(return_number text, total numeric)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare v_po public.jde_purchase_orders%rowtype; v_supplier public.jde_suppliers%rowtype; v_item public.jde_po_items%rowtype;
  v_line record; v_request record; v_layer record; v_id text; v_total numeric:=0; v_returned numeric; v_remaining numeric; v_taken numeric;
begin
  if coalesce(trim(p_company_id),'')='' or coalesce(trim(p_po_id),'')='' or coalesce(trim(p_supplier_id),'')='' then raise exception 'Company, purchase order, and supplier are required.'; end if;
  if p_lines is null or jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines)=0 then raise exception 'Select at least one purchase line.'; end if;
  if exists(select 1 from jsonb_to_recordset(p_lines) as x(po_item_id uuid,qty numeric) where qty is null or qty<=0) or exists(select po_item_id from jsonb_to_recordset(p_lines) as x(po_item_id uuid,qty numeric) group by po_item_id having count(*)>1) then raise exception 'Return quantities must be positive and unique by purchase line.'; end if;
  perform pg_advisory_xact_lock(hashtext('jde-purchase-return:'||p_po_id));
  select * into v_po from public.jde_purchase_orders where id=p_po_id and company_id=p_company_id for update;
  if not found or v_po.status<>'received' then raise exception 'Only a received purchase order can be returned.'; end if;
  select * into v_supplier from public.jde_suppliers where id=p_supplier_id and company_id=p_company_id;
  if not found or v_supplier.name is distinct from v_po.supplier then raise exception 'The supplier does not match this purchase order.'; end if;
  -- A legacy purchase with separate charges needs a verified supplier rate before crediting it.
  if exists(select from jde_po_items pi where pi.po_id=p_po_id and pi.company_id=p_company_id
      group by pi.po_id having bool_or(pi.supplier_unit_cost is null) and abs(sum(pi.line_total)-v_po.total)>0.01) then
    raise exception 'Confirm the supplier credit rates for this older purchase before returning goods.';
  end if;
  for v_line in select * from jsonb_to_recordset(p_lines) as x(po_item_id uuid,qty numeric) loop
    select * into v_item from public.jde_po_items where id=v_line.po_item_id and company_id=p_company_id and po_id=p_po_id for update;
    if not found or v_item.product_id is null then raise exception 'A selected purchase line cannot be returned from inventory.'; end if;
    select coalesce(sum(qty),0) into v_returned from public.jde_purchase_return_items where company_id=p_company_id and po_item_id=v_item.id;
    if v_line.qty>v_item.qty-v_returned then raise exception 'Return quantity exceeds the original remaining quantity for %.',v_item.part_number; end if;
    v_total:=v_total+round(coalesce(v_item.supplier_unit_cost,v_item.unit_cost)*v_line.qty,2);
  end loop;
  for v_request in select pi.product_id,sum(x.qty) qty from jsonb_to_recordset(p_lines) as x(po_item_id uuid,qty numeric) join public.jde_po_items pi on pi.id=x.po_item_id group by pi.product_id loop
    select coalesce(sum(qty_remaining),0) into v_remaining from public.jde_stock_layers where company_id=p_company_id and source_po_id=p_po_id and product_id=v_request.product_id;
    if v_request.qty>v_remaining then raise exception 'Only % unit(s) from this purchase batch remain available to return.',v_remaining; end if;
  end loop;
  if v_total+(select coalesce(sum(pr.total),0) from jde_purchase_returns pr
       where pr.company_id=p_company_id and pr.purchase_order_id=p_po_id) > v_po.total then
    raise exception 'Credit exceeds the supplier bill. Check rounding and supplier rates.';
  end if;
  perform pg_advisory_xact_lock(hashtext('jde-purchase-return-number'));
  select 'PRN-'||(greatest(coalesce(max(nullif(regexp_replace(id,'[^0-9]','','g'),'')::int),1000), public.jde_number_floor('PRN'))+1) into v_id from public.jde_purchase_returns;
  insert into public.jde_purchase_returns(id,company_id,purchase_order_id,supplier_id,supplier,note,total) values(v_id,p_company_id,p_po_id,p_supplier_id,v_supplier.name,coalesce(trim(p_note),''),v_total);
  for v_line in select * from jsonb_to_recordset(p_lines) as x(po_item_id uuid,qty numeric) loop
    select * into v_item from public.jde_po_items where id=v_line.po_item_id;
    insert into public.jde_purchase_return_items(purchase_return_id,company_id,po_item_id,product_id,qty,unit_cost,line_total) values(v_id,p_company_id,v_item.id,v_item.product_id,v_line.qty,coalesce(v_item.supplier_unit_cost,v_item.unit_cost),round(coalesce(v_item.supplier_unit_cost,v_item.unit_cost)*v_line.qty,2));
  end loop;
  for v_request in select pi.product_id,sum(x.qty) qty from jsonb_to_recordset(p_lines) as x(po_item_id uuid,qty numeric) join public.jde_po_items pi on pi.id=x.po_item_id group by pi.product_id loop
    v_remaining:=v_request.qty;
    for v_layer in select id,qty_remaining from public.jde_stock_layers where company_id=p_company_id and source_po_id=p_po_id and product_id=v_request.product_id and qty_remaining>0 order by created_at desc,id desc for update loop
      exit when v_remaining<=0; v_taken:=least(v_remaining,v_layer.qty_remaining); update public.jde_stock_layers set qty_remaining=qty_remaining-v_taken where id=v_layer.id; v_remaining:=v_remaining-v_taken;
    end loop;
    if v_remaining>0 then raise exception 'Unable to reserve the requested returned stock.'; end if;
    update public.jde_products set current_stock=current_stock-v_request.qty where id=v_request.product_id and company_id=p_company_id;
  end loop;
  update public.jde_suppliers set balance=coalesce(balance,0)-v_total where id=p_supplier_id and company_id=p_company_id;
  return query select v_id,v_total;
end $function$;

CREATE OR REPLACE FUNCTION public.jde_pay_supplier(p_company_id text, p_supplier_id text, p_date text, p_amount numeric, p_note text, p_reference text)
 RETURNS TABLE(payment_id text, applied_total numeric, orders_paid integer)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_supplier public.jde_suppliers%rowtype; v_po record; v_id text; v_amount numeric;
  v_remaining numeric; v_apply numeric; v_owed numeric; v_count integer := 0;
  v_existing public.jde_supplier_payments%rowtype;
begin
  if coalesce(trim(p_company_id),'') = '' or coalesce(trim(p_supplier_id),'') = '' or coalesce(trim(p_date),'') = '' then
    raise exception 'Company, supplier and date are required.';
  end if;
  v_amount := round(coalesce(p_amount, 0), 2);
  if v_amount <= 0 then raise exception 'Enter a payment amount greater than zero.'; end if;

  -- A repeated submission returns the payment already recorded rather than recording a second
  -- one. Checked before anything is written, so a retry is free of side effects.
  if p_reference is not null then
    select * into v_existing from public.jde_supplier_payments sp
      where sp.company_id = p_company_id and sp.reference = p_reference;
    if found then
      return query select v_existing.id, v_existing.amount,
        (select count(*)::integer from public.jde_supplier_payment_allocations a where a.payment_id = v_existing.id);
      return;
    end if;
  end if;

  -- Held for the rest of the transaction so two people paying the same supplier at once cannot
  -- both read the same outstanding orders and both be allowed through.
  perform pg_advisory_xact_lock(hashtext('jde-supplier-payment:' || p_supplier_id));

  select * into v_supplier from public.jde_suppliers s
    where s.id = p_supplier_id and s.company_id = p_company_id for update;
  if not found then raise exception 'Supplier not found for the active company.'; end if;

  -- Orders are matched to the supplier by name within the company, which is how jde_save_purchase
  -- records the supplier on the order in the first place.
  select coalesce(sum(public.jde_order_due(o)), 0) into v_owed
    from public.jde_purchase_orders o
   where o.company_id = p_company_id and lower(o.supplier) = lower(v_supplier.name)
     and o.status = 'received' and public.jde_order_due(o) > 0;

  if v_owed <= 0 then
    raise exception 'There are no unpaid purchase orders for % to put this payment against.', v_supplier.name;
  end if;
  if v_amount > least(v_owed,coalesce(v_supplier.balance,v_owed)) then
    raise exception 'Only ₹% is still owed to % — a larger payment cannot be recorded.', round(v_owed, 2), v_supplier.name;
  end if;

  perform pg_advisory_xact_lock(hashtext('jde-supplier-payment-number'));
  select 'SPAY-' || (greatest(coalesce(max(nullif(regexp_replace(sp.id, '[^0-9]', '', 'g'), '')::int), 1000), public.jde_number_floor('SPAY')) + 1)
    into v_id from public.jde_supplier_payments sp;

  insert into public.jde_supplier_payments (id, company_id, supplier_id, supplier, date, amount, note, reference)
  values (v_id, p_company_id, p_supplier_id, v_supplier.name, p_date, v_amount, coalesce(trim(p_note), ''), p_reference);

  -- Oldest bill first, which is how the trade settles an account.
  v_remaining := v_amount;
  for v_po in
    select o.id, public.jde_order_due(o) as due
      from public.jde_purchase_orders o
     where o.company_id = p_company_id and lower(o.supplier) = lower(v_supplier.name)
       and o.status = 'received' and public.jde_order_due(o) > 0
     order by o.date, o.id for update
  loop
    exit when v_remaining <= 0;
    v_apply := least(v_po.due, v_remaining);
    insert into public.jde_supplier_payment_allocations (payment_id, company_id, po_id, amount)
    values (v_id, p_company_id, v_po.id, v_apply);
    update public.jde_purchase_orders set paid = round(coalesce(paid, 0) + v_apply, 2)
     where id = v_po.id and company_id = p_company_id;
    v_remaining := round(v_remaining - v_apply, 2);
    v_count := v_count + 1;
  end loop;

  -- Cannot happen given the check above, but a payment that did not fully land on documents would
  -- be money recorded against nothing — refuse the whole transaction rather than absorb it.
  if v_remaining > 0 then
    raise exception 'Only ₹% of this payment could be put against purchase orders.', round(v_amount - v_remaining, 2);
  end if;

  perform public.jde_adjust_supplier_balance(p_supplier_id, -v_amount);

  return query select v_id, v_amount, v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION public.jde_record_purchase_payment(p_company_id text, p_po_id text, p_amount numeric)
 RETURNS jde_purchase_orders
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_po jde_purchase_orders;
  v_due numeric;
  v_supplier_id text;
begin
  -- Locked for the rest of the transaction: two people paying the same order at once would
  -- otherwise each read the same "still owing" and both be allowed through.
  select * into v_po from jde_purchase_orders where id = p_po_id and company_id = p_company_id for update;
  if not found then
    raise exception 'Purchase % was not found for this company.', p_po_id;
  end if;

  if p_amount is null or round(p_amount, 2) <= 0 then
    raise exception 'Enter a payment amount greater than zero.';
  end if;

  if v_po.status is distinct from 'received' then raise exception 'Receive the purchase first.'; end if;
  v_due := public.jde_order_due(v_po);
  if v_due <= 0 then
    raise exception 'Purchase % is already fully paid.', p_po_id;
  end if;
  if round(p_amount, 2) > v_due then
    raise exception 'Purchase % has only % still owing — a larger payment cannot be recorded against it.', p_po_id, v_due;
  end if;

  update jde_purchase_orders
     set paid = round(coalesce(paid, 0) + p_amount, 2)
   where id = p_po_id
  returning * into v_po;

  -- The payable this purchase added is settled by the same amount. Matched by name within the
  -- company, which is how jde_save_purchase records the supplier on the order in the first place.
  select id into v_supplier_id from jde_suppliers
   where company_id = v_po.company_id and lower(name) = lower(v_po.supplier)
   limit 1;
  if v_supplier_id is not null then
    perform jde_adjust_supplier_balance(v_supplier_id, -round(p_amount, 2));
  end if;

  return v_po;
end;
$function$;

-- Use the same dated payments and allocations as the supplier screen, with one explicit target.
create or replace function public.jde_pay_order(p_company_id text, p_po_id text, p_amount numeric,
 p_date text, p_reference text, p_money jsonb, p_actor text)
returns jde_purchase_orders language plpgsql set search_path=public as $$
declare
  po jde_purchase_orders; s jde_suppliers; previous jde_supplier_payments;
  pid text; bank uuid; cheque boolean := coalesce(p_money->>'method','')='cheque';
  num text := nullif(regexp_replace(p_money->>'chequeNo','[[:space:]]+','','g'),'');
  ref text := 'order-' || p_reference;
begin
  if nullif(trim(p_reference),'') is null or p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) then
    raise exception 'Check the payment amount and reference.';
  end if;
  select * into strict po from jde_purchase_orders where id=p_po_id and company_id=p_company_id;
  select * into strict s from jde_suppliers where company_id=p_company_id and lower(name)=lower(po.supplier);
  perform pg_advisory_xact_lock(hashtext('jde-supplier-payment:'||s.id));
  select * into strict s from jde_suppliers where id=s.id and company_id=p_company_id for update;
  select * into strict po from jde_purchase_orders where id=p_po_id and company_id=p_company_id for update;
  if lower(po.supplier) is distinct from lower(s.name) then raise exception 'Supplier changed. Reload the purchase.'; end if;
  select * into previous from jde_supplier_payments where company_id=p_company_id and reference=ref;
  if found then
    if previous.amount<>p_amount or not exists(select from jde_supplier_payment_allocations
      where payment_id=previous.id and po_id=p_po_id and company_id=p_company_id) then
      raise exception 'This reference already belongs to another payment.';
    end if;
    return po;
  end if;
  if p_amount>s.balance then raise exception 'Amount exceeds net supplier balance.'; end if;
  po := jde_record_purchase_payment(p_company_id,p_po_id,p_amount);
  perform pg_advisory_xact_lock(hashtext('jde-supplier-payment-number'));
  select 'SPAY-'||(greatest(coalesce(max(nullif(regexp_replace(id,'[^0-9]','','g'),'')::int),1000),jde_number_floor('SPAY'))+1)
    into pid from jde_supplier_payments;
  if cheque then bank := (p_money->>'accountId')::uuid; end if;
  insert into jde_supplier_payments(id,company_id,supplier_id,supplier,date,amount,note,reference)
    values(pid,p_company_id,s.id,s.name,p_date,p_amount,'Payment on '||p_po_id,ref);
  insert into jde_supplier_payment_allocations(payment_id,company_id,po_id,amount)
    values(pid,p_company_id,p_po_id,p_amount);
  if cheque then
    update jde_supplier_payments set account_id=bank,method='cheque',cheque_no=num,
      cheque_date=p_money->>'chequeDate',cheque_status='pending' where id=pid;
    insert into jde_cheques(company_id,direction,account_id,cheque_no,cheque_date,issued_on,party,party_type,
      amount,purpose,status,source_table,source_id,created_by)
      values(p_company_id,'out',bank,num,p_money->>'chequeDate',p_date,s.name,'supplier',p_amount,'payment',
        'pending','supplier_payments',pid,p_actor);
  end if;
  return po;
end $$;

CREATE OR REPLACE FUNCTION public.jde_create_sales_return(p_company_id text, p_invoice_id text, p_customer_id text, p_reason text, p_items jsonb)
 RETURNS TABLE(id text, credit_total numeric)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare v_invoice public.jde_invoices%rowtype; v_customer public.jde_customers%rowtype; v_item public.jde_invoice_items%rowtype;
  v_line record; v_consume record; v_id text; v_subtotal numeric:=0; v_discount numeric; v_gst numeric; v_credit numeric;
  v_old_due numeric; v_new_total numeric; v_new_paid numeric; v_new_due numeric; v_refund numeric; v_returned numeric; v_remaining numeric; v_restore numeric; v_units numeric:=0;
  v_detail uuid; v_net_rate numeric; v_after numeric; v_rate numeric; v_new_writeoff numeric;
begin
  if coalesce(trim(p_company_id),'')='' or coalesce(trim(p_invoice_id),'')='' or coalesce(trim(p_reason),'')='' then raise exception 'Company, invoice, and return reason are required.'; end if;
  if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'Select at least one invoice line.'; end if;
  if exists(select 1 from jsonb_to_recordset(p_items) as x(invoice_item_id uuid,qty numeric,condition text) where x.qty is null or x.qty<=0) or exists(select x.invoice_item_id from jsonb_to_recordset(p_items) as x(invoice_item_id uuid,qty numeric,condition text) group by x.invoice_item_id having count(*)>1) then raise exception 'Return quantities must be positive and unique by invoice line.'; end if;
  perform pg_advisory_xact_lock(hashtext('jde-sales-return:'||p_invoice_id));
  select * into v_invoice from public.jde_invoices inv where inv.id=p_invoice_id and inv.company_id=p_company_id for update;
  if not found then raise exception 'Invoice not found for the active company.'; end if;
  if v_invoice.status = 'draft' then raise exception 'Invoice % is a parked draft — take the goods off the draft instead of returning them.', p_invoice_id; end if;
  if v_invoice.status = 'cancelled' then raise exception 'Invoice % is cancelled — its goods are already back in stock.', p_invoice_id; end if;
  -- Refuse to add to a history that cannot be read. Where an earlier return points at invoice
  -- lines that no longer exist, every "already returned" figure below reads as zero and the same
  -- goods could be returned again.
  if exists (select 1 from public.jde_sales_returns sr
               join public.jde_sales_return_items sri on sri.sales_return_id = sr.id
               left join public.jde_invoice_items ii on ii.id = sri.invoice_item_id
              where sr.invoice_id = p_invoice_id and sr.company_id = p_company_id and ii.id is null) then
    raise exception 'An earlier return against % no longer points at the invoice lines it came from, so how much is still returnable cannot be worked out. That history has to be corrected before another return is recorded against this invoice.', p_invoice_id;
  end if;
  if p_customer_id is not null then select * into v_customer from public.jde_customers c where c.id=p_customer_id and c.company_id=p_company_id; if not found or v_customer.name is distinct from v_invoice.customer then raise exception 'The customer does not match this invoice.'; end if; end if;

  for v_line in select * from jsonb_to_recordset(p_items) as x(invoice_item_id uuid,qty numeric,condition text) loop
    select * into v_item from public.jde_invoice_items ii where ii.id=v_line.invoice_item_id and ii.company_id=p_company_id and ii.invoice_id=p_invoice_id for update;
    if not found then raise exception 'A selected line does not belong to this invoice.'; end if;
    select coalesce(sum(sri.qty),0) into v_returned from public.jde_sales_return_items sri where sri.company_id=p_company_id and sri.invoice_item_id=v_item.id;
    if v_line.qty > v_item.qty-v_returned then raise exception 'Return quantity exceeds the remaining quantity for %.',v_item.part_number; end if;
    -- Credit what was CHARGED for the line, not its list price. line_total is already net of the
    -- line's own discount, so a share of it is the right amount for a partial return too.
    v_net_rate := case when coalesce(v_item.qty,0) > 0 then v_item.line_total / v_item.qty else 0 end;
    v_subtotal := v_subtotal + round(v_net_rate * v_line.qty, 2);
    v_units := v_units + v_line.qty;
  end loop;

  v_discount := round(v_subtotal * coalesce(v_invoice.discount_percent,0)/100, 2);
  v_after := v_subtotal - v_discount;
  v_rate := coalesce(v_invoice.gst_percent,0);
  -- Read the tax the same way the invoice was priced. On a GST-inclusive invoice the tax is
  -- already inside the line amount; adding it again would over-credit by the whole tax.
  if coalesce(v_invoice.gst_mode,'exclusive') = 'inclusive' then
    v_gst := round(v_after * v_rate / (100 + v_rate), 2);
    v_credit := round(v_after, 2);
  else
    v_gst := round(v_after * v_rate / 100, 2);
    v_credit := round(v_after + v_gst, 2);
  end if;

  v_old_due:=greatest(coalesce(v_invoice.total,0)-coalesce(v_invoice.paid,0)-coalesce(v_invoice.settlement_write_off,0),0); v_new_total:=greatest(coalesce(v_invoice.total,0)-v_credit,0); v_new_paid:=least(coalesce(v_invoice.paid,0),v_new_total); v_new_writeoff:=least(coalesce(v_invoice.settlement_write_off,0),greatest(v_new_total-v_new_paid,0)); v_new_due:=greatest(v_new_total-v_new_paid-v_new_writeoff,0); v_refund:=greatest(coalesce(v_invoice.paid,0)-v_new_total,0);
  perform pg_advisory_xact_lock(hashtext('jde-sales-return-number'));
  select 'SRN-'||(greatest(coalesce(max(nullif(regexp_replace(sr.id,'[^0-9]','','g'),'')::int),1000), public.jde_number_floor('SRN'))+1) into v_id from public.jde_sales_returns sr;
  insert into public.jde_sales_returns(id,company_id,invoice_id,customer_id,reason,subtotal,discount_amount,gst_amount,credit_total,refund_or_credit_amount) values(v_id,p_company_id,p_invoice_id,p_customer_id,trim(p_reason),v_subtotal,v_discount,v_gst,v_credit,v_refund);

  for v_line in select * from jsonb_to_recordset(p_items) as x(invoice_item_id uuid,qty numeric,condition text) loop
    select * into v_item from public.jde_invoice_items ii where ii.id=v_line.invoice_item_id;
    v_net_rate := case when coalesce(v_item.qty,0) > 0 then v_item.line_total / v_item.qty else 0 end;
    -- unit_price stays the price as sold; line_total is what is credited, mirroring how an
    -- invoice line already records both.
    insert into public.jde_sales_return_items(sales_return_id,company_id,invoice_item_id,product_id,qty,unit_price,line_total,condition) values(v_id,p_company_id,v_item.id,v_item.product_id,v_line.qty,v_item.unit_price,round(v_net_rate * v_line.qty,2),case when v_line.condition = 'damaged' then 'damaged' else 'resellable' end) returning jde_sales_return_items.id into v_detail;
    if v_item.product_id is not null and coalesce(v_line.condition, 'resellable') <> 'damaged' then
      v_remaining:=v_line.qty;
      for v_consume in select sc.id,sc.layer_id,sc.qty,sc.unit_cost from public.jde_stock_consumptions sc join public.jde_stock_layers sl on sl.id=sc.layer_id where sc.invoice_item_id=v_item.id and sc.company_id=p_company_id order by sl.created_at desc,sc.id desc for update of sc,sl loop
        exit when v_remaining<=0; v_restore:=least(v_remaining,v_consume.qty); if v_consume.layer_id is null then raise exception 'FIFO audit is incomplete for %.',v_item.part_number; end if;
        update jde_sales_return_items r set restored_draws=coalesce(r.restored_draws,'[]'::jsonb)
          || jsonb_build_array(jsonb_build_object('layer',v_consume.layer_id,'qty',v_restore,'cost',v_consume.unit_cost))
          where r.id=v_detail and r.company_id=p_company_id;
        update public.jde_stock_layers sl set qty_remaining=sl.qty_remaining+v_restore where sl.id=v_consume.layer_id;
        if v_restore=v_consume.qty then delete from public.jde_stock_consumptions sc where sc.id=v_consume.id; else update public.jde_stock_consumptions sc set qty=sc.qty-v_restore where sc.id=v_consume.id; end if;
        v_remaining:=v_remaining-v_restore;
      end loop;
      if v_remaining>0 then raise exception 'FIFO audit is incomplete for %.',v_item.part_number; end if;
      update public.jde_products p set current_stock=p.current_stock+v_line.qty where p.id=v_item.product_id and p.company_id=p_company_id;
    end if;
  end loop;

  update public.jde_invoices inv set total=v_new_total,paid=v_new_paid,items=greatest(coalesce(inv.items,0)-v_units::integer,0),discount_amount=greatest(coalesce(inv.discount_amount,0)-v_discount,0),gst_amount=greatest(coalesce(inv.gst_amount,0)-v_gst,0),settlement_write_off=v_new_writeoff,status=case when v_new_paid+v_new_writeoff>=v_new_total then 'paid' when v_new_paid>0 then 'partial' else 'unpaid' end where inv.id=p_invoice_id and inv.company_id=p_company_id;
  if p_customer_id is not null then perform public.jde_adjust_customer_balance(p_customer_id,v_new_due-v_old_due); end if;
  return query select v_id,v_credit;
end $function$;

CREATE OR REPLACE FUNCTION public.jde_delete_sales_return(p_company_id text, p_return_id text)
 RETURNS TABLE(id text, credit_total numeric, invoice_restored boolean)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_return public.jde_sales_returns%rowtype;
  v_invoice public.jde_invoices%rowtype;
  v_item record;
  v_layer record;
  v_remaining numeric;

  v_lines_live boolean;
  v_has_invoice boolean;
  v_units integer := 0;
  v_old_due numeric;
  v_new_total numeric;
  v_new_paid numeric;
  v_new_due numeric;
  v_restore_invoice boolean := false;
begin
  if coalesce(trim(p_company_id), '') = '' or coalesce(trim(p_return_id), '') = '' then
    raise exception 'Company and credit note are required.';
  end if;

  perform pg_advisory_xact_lock(hashtext('jde-sales-return:' || p_return_id));

  select * into v_return from public.jde_sales_returns r
   where r.id = p_return_id and r.company_id = p_company_id
     for update;
  if not found then
    raise exception 'Credit note % was not found for the active company.', p_return_id;
  end if;

  select * into v_invoice from public.jde_invoices inv
   where inv.id = v_return.invoice_id and inv.company_id = p_company_id
     for update;
  v_has_invoice := found;

  if v_has_invoice and coalesce(v_invoice.settlement_write_off, 0) > 0 then
    raise exception 'Invoice % was settled for less than it was billed for, so this credit note cannot be undone automatically — the two overlap. Reopen the settlement first.', v_invoice.id;
  end if;

  select not exists (
    select 1
      from public.jde_sales_return_items sri
      left join public.jde_invoice_items ii on ii.id = sri.invoice_item_id
     where sri.sales_return_id = p_return_id
       and sri.company_id = p_company_id
       and ii.id is null
  ) into v_lines_live;
  v_restore_invoice := v_has_invoice and v_lines_live;

  for v_item in
    select sri.* from public.jde_sales_return_items sri
     where sri.sales_return_id = p_return_id and sri.company_id = p_company_id
  loop
    v_units := v_units + v_item.qty::integer;
    if v_item.product_id is null or coalesce(v_item.condition, 'resellable') = 'damaged' then
      continue;
    end if;

    if not v_restore_invoice or v_item.restored_draws is null then
      raise exception 'Original batch history missing. Reconcile this return manually.';
    end if;
    v_remaining := v_item.qty;
    for v_layer in select * from jsonb_to_recordset(v_item.restored_draws) as l(layer uuid,qty numeric,cost numeric)
    loop
      update jde_stock_layers sl set qty_remaining=sl.qty_remaining-v_layer.qty
       where sl.id=v_layer.layer and sl.product_id=v_item.product_id and sl.company_id=p_company_id
         and sl.qty_remaining>=v_layer.qty;
      if not found then raise exception 'Returned stock is no longer in its original batch.'; end if;
      insert into jde_stock_consumptions(company_id,invoice_item_id,product_id,layer_id,qty,unit_cost)
        values(p_company_id,v_item.invoice_item_id,v_item.product_id,v_layer.layer,v_layer.qty,v_layer.cost);
      v_remaining:=v_remaining-v_layer.qty;
    end loop;
    if v_remaining<>0 then raise exception 'Return history incomplete.'; end if;
    update public.jde_products p
       set current_stock = p.current_stock - v_item.qty
     where p.id = v_item.product_id and p.company_id = p_company_id;
  end loop;

  if v_restore_invoice then
    v_old_due := greatest(coalesce(v_invoice.total, 0) - coalesce(v_invoice.paid, 0), 0);
    v_new_total := coalesce(v_invoice.total, 0) + coalesce(v_return.credit_total, 0);
    v_new_paid := coalesce(v_invoice.paid, 0) + coalesce(v_return.refund_or_credit_amount, 0);
    v_new_due := greatest(v_new_total - v_new_paid, 0);

    update public.jde_invoices inv
       set total = v_new_total,
           paid = v_new_paid,
           items = coalesce(inv.items, 0) + v_units,
           discount_amount = coalesce(inv.discount_amount, 0) + coalesce(v_return.discount_amount, 0),
           gst_amount = coalesce(inv.gst_amount, 0) + coalesce(v_return.gst_amount, 0),
           status = case
                      when v_new_paid >= v_new_total then 'paid'
                      when v_new_paid > 0 then 'partial'
                      else 'unpaid'
                    end
     where inv.id = v_invoice.id and inv.company_id = p_company_id;

    if v_return.customer_id is not null then
      perform public.jde_adjust_customer_balance(v_return.customer_id, v_new_due - v_old_due);
    end if;
  end if;

  delete from public.jde_sales_return_items sri
   where sri.sales_return_id = p_return_id and sri.company_id = p_company_id;
  delete from public.jde_sales_returns r
   where r.id = p_return_id and r.company_id = p_company_id;

  return query select v_return.id, v_return.credit_total, v_restore_invoice;
end
$function$;

-- Keep the permanent cheque row as the reversal receipt. All changes commit together.
create or replace function public.jde_change_cheque(p_company_id text,p_id uuid,p_status text,p_day text)
returns jsonb language plpgsql set search_path=public as $$
declare
  c jde_cheques; m jde_money_entries; applied numeric; outcome text;
  failed boolean := p_status in ('bounced','cancelled');
  state text := case when p_status in ('cleared','pending') then p_status else 'bounced' end;
  cleared text := case when p_status='cleared' then p_day end;
begin
  select * into strict c from jde_cheques where id=p_id and company_id=p_company_id for update;
  if c.status=p_status then return jsonb_build_object('cheque',to_jsonb(c),'undone',null); end if;
  if c.reversed then raise exception 'Payment already reversed. Record a new payment.'; end if;
  if p_status='returned' and c.purpose<>'security' then raise exception 'Only security cheques may be returned.'; end if;
  if c.purpose='payment' and c.source_id is not null then
    if c.source_table='supplier_payments' and failed then
      select reversed_amount into applied from jde_reverse_supplier_payment(p_company_id,c.source_id);
      outcome:='Supplier payment reversed.';
    elsif c.source_table='payments_received' and failed then
      select amount into strict applied from jde_payments_received where id=c.source_id and company_id=p_company_id for update;
      perform jde_delete_customer_payment(p_company_id,c.source_id);
      outcome:='Receipt reversed.';
    elsif c.source_table='money_entries' then
      select * into strict m from jde_money_entries where company_id=p_company_id and id=c.source_id::uuid for update;
      if failed and m.kind in ('purchase_paid','purchase_payment','sale_counter') then
        if m.kind='sale_counter' and m.amount>0 then
          applied:=jde_unpay_invoice(p_company_id,m.source_id,m.amount);
        elsif m.kind in ('purchase_paid','purchase_payment') and m.amount<0 then
          applied:=jde_unpay_purchase(p_company_id,m.source_id,-m.amount);
        else raise exception 'Check the cheque direction.'; end if;
        delete from jde_money_entries where id=m.id and company_id=p_company_id;
        outcome:='Bill payment reversed.';
      else
        update jde_money_entries set cheque_status=state,cleared_on=cleared where id=m.id;
        if failed and m.kind='sale_refund' then
          outcome:='Refund unpaid. Check the customer balance before replacing the cheque.';
          applied:=abs(m.amount);
        end if;
      end if;
    elsif c.source_table='expenses' then
      update jde_expenses set cheque_status=state,cleared_on=cleared where id=c.source_id and company_id=p_company_id;
      if not found then raise exception 'Expense missing.'; end if;
    elsif c.source_table='supplier_payments' then
      update jde_supplier_payments set cheque_status=state,cleared_on=cleared where id=c.source_id and company_id=p_company_id;
      if not found then raise exception 'Supplier payment missing.'; end if;
    elsif c.source_table='payments_received' then
      update jde_payments_received set cheque_status=state,cleared_on=cleared where id=c.source_id and company_id=p_company_id;
      if not found then raise exception 'Receipt missing.'; end if;
    end if;
  end if;
  if outcome is not null and applied is distinct from c.amount then raise exception 'Cheque amount does not match payment. Check the original entry.'; end if;
  update jde_cheques set status=p_status,status_on=p_day,reversed=(outcome is not null)
    where id=c.id returning * into c;
  return jsonb_build_object('cheque',to_jsonb(c),'undone',outcome);
end $$;


do $grants$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname in
    ('jde_save_purchase_checked','jde_order_due','jde_pay_order','jde_change_cheque')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated',f);
    execute format('grant execute on function %s to service_role',f);
  end loop;
end $grants$;
notify pgrst, 'reload schema';
commit;
