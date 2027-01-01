-- Quotations: items that are not in Stock, and no customer name (the owner, 1 January 2027).
--
-- WHY. The quotation form has always offered a one-off line for something not in Stock, but this
-- database refused it: jde_save_quotation wanted a product on every line, and
-- jde_quotation_items.product_id could not be blank. And a quotation could not be saved until a
-- saved customer was chosen, where a price is often asked for by someone with no account.
--
-- WHAT CHANGES
--   1. jde_quotation_items.product_id may be blank. The line then keeps the part number and name as
--      typed, exactly as a one-off line on a bill does.
--   2. jde_save_quotation takes such lines, and takes a quotation with no customer: it is stored
--      under 'Walk-in Customer' with no customer_id, the label a counter sale already uses. A
--      customer that IS given is still checked against the company.
--   3. jde_convert_quotation_to_invoice carries one-off lines onto the bill, where they move no
--      stock. It still refuses a quotation with no saved customer: the bill it makes is unpaid, and
--      money owed has to be on somebody's account.
--   4. A quotation's lines keep the order they were typed in. They were all stamped with the same
--      moment, so a bill made from a quotation could list them in a different order.
--
-- Same names and arguments, so create or replace keeps the privileges (service role only). No row is
-- changed and nothing is dropped except the "not blank" rule on one column. The arithmetic and the
-- draft / final rules are untouched. Rehearsed on the live database and rolled back.

alter table public.jde_quotation_items alter column product_id drop not null;

create or replace function public.jde_save_quotation(p_company_id text, p_quotation_id text, p_is_edit boolean, p_customer_id text, p_customer_label text, p_date text, p_validity text, p_items jsonb, p_subtotal numeric, p_discount_percent numeric, p_discount_amount numeric, p_gst_percent numeric, p_gst_amount numeric, p_total numeric, p_gst_mode text default 'exclusive'::text, p_status text default 'draft'::text)
 returns jde_quotations
 language plpgsql
 set search_path to 'public'
as $function$
declare v_id text; v_customer public.jde_customers%rowtype; v_product public.jde_products%rowtype;
  v_line record; v_subtotal numeric := 0; v_discount numeric; v_gst numeric; v_total numeric;
  v_after numeric; v_line_gross numeric; v_line_disc numeric; v_inclusive boolean; v_status text;
  v_customer_id text := nullif(trim(coalesce(p_customer_id,'')),'');
  v_customer_label text := nullif(trim(coalesce(p_customer_label,'')),'');
  v_part_number text; v_name text; v_at timestamptz := clock_timestamp(); v_position integer := 0;
  v_result public.jde_quotations%rowtype;
begin
  v_inclusive := coalesce(p_gst_mode,'exclusive') = 'inclusive';
  -- Parked as a draft, or confirmed as final. Anything else is refused rather than guessed at,
  -- and an omitted status parks it: only a confirmed quotation can be turned into an invoice, so
  -- the quiet default has to be the one that commits nothing.
  v_status := coalesce(nullif(trim(p_status),''),'draft');
  if v_status not in ('draft','final') then raise exception 'A quotation is either saved as a draft or confirmed as final.'; end if;
  if coalesce(trim(p_company_id),'') = '' then raise exception 'Company is required.'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Add at least one quotation line.'; end if;
  if coalesce(p_discount_percent,0) not between 0 and 100 or coalesce(p_gst_percent,0) not between 0 and 100 then raise exception 'Discount and GST must be between 0 and 100.'; end if;
  if coalesce(p_gst_mode,'exclusive') not in ('exclusive','inclusive') then raise exception 'GST mode must be exclusive or inclusive.'; end if;
  if p_validity::date < p_date::date then raise exception 'The validity date cannot be before the quotation date.'; end if;
  -- The customer may be left out. One that is given has to be this company's.
  if v_customer_id is null then
    v_customer_label := coalesce(v_customer_label,'Walk-in Customer');
  else
    select * into v_customer from public.jde_customers where id = v_customer_id and company_id = p_company_id;
    if not found or v_customer.name is distinct from p_customer_label then raise exception 'The selected customer does not belong to the active company.'; end if;
    v_customer_label := v_customer.name;
  end if;

  for v_line in select * from jsonb_to_recordset(p_items) as x(product_id text, name text, qty numeric, unit_price numeric, discount_percent numeric) loop
    if coalesce(v_line.qty,0) <= 0 or coalesce(v_line.unit_price,-1) < 0 then raise exception 'Every quotation line needs a quantity and a price that is not below zero.'; end if;
    if coalesce(v_line.discount_percent,0) not between 0 and 100 then raise exception 'A line discount must be between 0 and 100.'; end if;
    if coalesce(trim(v_line.product_id),'') = '' then
      -- Not in Stock: it is quoted as typed, so it has to say what it is.
      if coalesce(trim(v_line.name),'') = '' then raise exception 'Every quotation line needs a part or a name.'; end if;
    else
      perform 1 from public.jde_products where id = v_line.product_id and company_id = p_company_id;
      if not found then raise exception 'A quotation product is not in the active company.'; end if;
    end if;
    v_line_gross := round(v_line.qty * v_line.unit_price, 2);
    v_line_disc := round(v_line_gross * coalesce(v_line.discount_percent,0) / 100, 2);
    v_subtotal := v_subtotal + (v_line_gross - v_line_disc);
  end loop;

  -- Same fixed order as a sales invoice: each line is discounted first, the whole-quote discount
  -- comes off what remains, and the tax is read from that.
  v_discount := round(v_subtotal * coalesce(p_discount_percent,0) / 100, 2);
  v_after := v_subtotal - v_discount;
  if v_inclusive then
    v_gst := round(v_after * coalesce(p_gst_percent,0) / (100 + coalesce(p_gst_percent,0)), 2);
    v_total := round(v_after, 2);
  else
    v_gst := round(v_after * coalesce(p_gst_percent,0) / 100, 2);
    v_total := round(v_after + v_gst, 2);
  end if;
  if abs(coalesce(p_subtotal,0)-v_subtotal) > .01 or abs(coalesce(p_discount_amount,0)-v_discount) > .01 or abs(coalesce(p_gst_amount,0)-v_gst) > .01 or abs(coalesce(p_total,0)-v_total) > .01 then raise exception 'Quotation totals do not match its lines.'; end if;

  if p_is_edit then
    select * into v_result from public.jde_quotations where id = p_quotation_id and company_id = p_company_id for update;
    if not found then raise exception 'Quotation not found for the active company.'; end if;
    if v_result.status in ('converted','cancelled') then raise exception 'Converted or cancelled quotations cannot be edited.'; end if;
    -- The mirror of a live invoice that cannot be parked again: a confirmed quotation has been
    -- given to the customer and is ready to convert, so it cannot be pushed back to a draft.
    -- Enforced here rather than only by hiding a button, so nothing sent from the browser can
    -- talk the database out of it.
    if v_result.status <> 'draft' and v_status = 'draft' then raise exception 'This quotation has already been confirmed, so it cannot be turned back into a draft.'; end if;
    -- Only ever draft -> confirmed. A quotation that has already moved on keeps where it got to;
    -- editing its figures must not quietly rewrite its state.
    if v_result.status <> 'draft' then v_status := v_result.status; end if;
    v_id := p_quotation_id;
    delete from public.jde_quotation_items where company_id = p_company_id and quotation_id = v_id;
  else
    perform pg_advisory_xact_lock(hashtext('jde-quotation-number'));
    select 'QT-' || (greatest(coalesce(max(nullif(regexp_replace(id, '[^0-9]', '', 'g'), '')::int),1000), public.jde_number_floor('QT'))+1) into v_id from public.jde_quotations;
  end if;

  for v_line in select * from jsonb_to_recordset(p_items) as x(product_id text, part_number text, name text, qty numeric, unit_price numeric, discount_percent numeric) loop
    v_position := v_position + 1;
    if coalesce(trim(v_line.product_id),'') = '' then
      v_line.product_id := null;
      v_part_number := coalesce(trim(v_line.part_number),'');
      v_name := trim(v_line.name);
    else
      -- A part in Stock is quoted under its own number and name, whatever was sent.
      select * into v_product from public.jde_products where id = v_line.product_id and company_id = p_company_id;
      v_part_number := v_product.part_number;
      v_name := v_product.name;
    end if;
    v_line_gross := round(v_line.qty * v_line.unit_price, 2);
    v_line_disc := round(v_line_gross * coalesce(v_line.discount_percent,0) / 100, 2);
    -- line_total is what is actually quoted for the line, net of its own discount — same meaning
    -- as on an invoice, so the conversion below needs no translation. Each line is stamped a moment
    -- after the one before it, so they are always read back in the order they were typed.
    insert into public.jde_quotation_items(company_id,quotation_id,product_id,part_number,name,qty,unit_price,line_total,discount_percent,discount_amount,created_at)
    values (p_company_id,v_id,v_line.product_id,v_part_number,v_name,v_line.qty,v_line.unit_price,v_line_gross - v_line_disc,coalesce(v_line.discount_percent,0),v_line_disc,v_at + v_position * interval '1 microsecond');
  end loop;

  if p_is_edit then
    update public.jde_quotations set customer_id=v_customer_id,customer=v_customer_label,date=p_date,validity=p_validity,subtotal=v_subtotal,discount_percent=coalesce(p_discount_percent,0),discount_amount=v_discount,gst_percent=coalesce(p_gst_percent,0),gst_amount=v_gst,gst_mode=coalesce(p_gst_mode,'exclusive'),total=v_total,status=v_status where id=v_id and company_id=p_company_id returning * into v_result;
  else
    insert into public.jde_quotations(id,company_id,customer_id,customer,date,validity,subtotal,discount_percent,discount_amount,gst_percent,gst_amount,gst_mode,total,status)
    values(v_id,p_company_id,v_customer_id,v_customer_label,p_date,p_validity,v_subtotal,coalesce(p_discount_percent,0),v_discount,coalesce(p_gst_percent,0),v_gst,coalesce(p_gst_mode,'exclusive'),v_total,v_status) returning * into v_result;
  end if;
  return v_result;
end $function$;

create or replace function public.jde_convert_quotation_to_invoice(p_quotation_id text, p_company_id text)
 returns table("invoiceId" text)
 language plpgsql
 set search_path to 'public'
as $function$
declare v_quote public.jde_quotations%rowtype; v_items jsonb; v_invoice public.jde_invoices%rowtype;
begin
  perform pg_advisory_xact_lock(hashtext('jde-quotation:'||coalesce(p_quotation_id,'')));
  select * into v_quote from public.jde_quotations where id=p_quotation_id and company_id=p_company_id for update;
  if not found then raise exception 'Quotation not found for the active company.'; end if;
  if v_quote.status in ('converted','cancelled') then raise exception 'This quotation can no longer be converted.'; end if;
  if v_quote.status = 'draft' then raise exception 'This quotation is still a draft. Open it and press Confirm Quotation before turning it into an invoice.'; end if;
  if coalesce(v_quote.customer_id,'') = '' then raise exception 'This quotation has no customer. Open it, choose the customer and save it, then make the bill.'; end if;

  select jsonb_agg(jsonb_build_object(
           'product_id',product_id,'part_number',part_number,'name',name,
           'qty',qty,'unit_price',unit_price,'line_total',line_total,
           'discount_percent',discount_percent,'discount_amount',discount_amount
         ) order by created_at,id)
    into v_items
    from public.jde_quotation_items
   where company_id=p_company_id and quotation_id=p_quotation_id;
  if v_items is null then raise exception 'This quotation has no saved lines.'; end if;

  -- A line that names a part has to still find it. A line for something not in Stock names none.
  if exists (select 1 from public.jde_quotation_items qi left join public.jde_products p on p.id=qi.product_id and p.company_id=p_company_id where qi.company_id=p_company_id and qi.quotation_id=p_quotation_id and qi.product_id is not null and p.id is null) then raise exception 'A quoted product is no longer available in the active company.'; end if;

  select * into v_invoice from public.jde_save_sales_invoice(p_company_id,null,false,v_quote.customer,null,v_quote.customer_id,0,v_quote.total,v_quote.date,v_items,v_quote.total,0,'unpaid','credit',v_quote.discount_percent,v_quote.discount_amount,v_quote.gst_percent,v_quote.gst_amount,coalesce(v_quote.gst_mode,'exclusive'));

  update public.jde_quotations set status='converted',converted_invoice_id=v_invoice.id where id=p_quotation_id and company_id=p_company_id;
  return query select v_invoice.id;
end $function$;
