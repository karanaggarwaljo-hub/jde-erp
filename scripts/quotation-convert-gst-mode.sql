-- Turning a quotation into a bill failed every time (found 1 January 2027): jde_save_sales_invoice takes
-- p_gst_mode and writes it to jde_invoices.gst_mode, which may not be blank, and this function did not
-- pass it. It passes the quotation's own reading now, so the separate update that used to stamp it on
-- afterwards is gone.
--
-- Same name and arguments, so create or replace keeps its privileges (service role only). No table and
-- no row is touched, and there is no DROP. Rehearsed on the live database and rolled back: every saved
-- quotation converts, with its total, GST mode and lines unchanged.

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
  if coalesce(v_quote.customer_id,'') = '' then raise exception 'This quotation has no saved customer and cannot be converted.'; end if;

  select jsonb_agg(jsonb_build_object(
           'product_id',product_id,'part_number',part_number,'name',name,
           'qty',qty,'unit_price',unit_price,'line_total',line_total,
           'discount_percent',discount_percent,'discount_amount',discount_amount
         ) order by created_at,id)
    into v_items
    from public.jde_quotation_items
   where company_id=p_company_id and quotation_id=p_quotation_id;
  if v_items is null then raise exception 'This quotation has no saved lines.'; end if;

  if exists (select 1 from public.jde_quotation_items qi left join public.jde_products p on p.id=qi.product_id and p.company_id=p_company_id where qi.company_id=p_company_id and qi.quotation_id=p_quotation_id and p.id is null) then raise exception 'A quoted product is no longer available in the active company.'; end if;

  select * into v_invoice from public.jde_save_sales_invoice(p_company_id,null,false,v_quote.customer,null,v_quote.customer_id,0,v_quote.total,v_quote.date,v_items,v_quote.total,0,'unpaid','credit',v_quote.discount_percent,v_quote.discount_amount,v_quote.gst_percent,v_quote.gst_amount,coalesce(v_quote.gst_mode,'exclusive'));

  update public.jde_quotations set status='converted',converted_invoice_id=v_invoice.id where id=p_quotation_id and company_id=p_company_id;
  return query select v_invoice.id;
end $function$;
