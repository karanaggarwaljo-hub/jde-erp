-- Run before deploying the part photo route. Only the ERP server calls this
-- after verifying the company and uploading a new, uniquely named object.
create or replace function public.jde_save_part_photo(
  p_company_id text, p_product_id text, p_image_url text
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  previous_url text;
  saved_part public.jde_products%rowtype;
  listings integer := 0;
begin
  select image_url into previous_url from public.jde_products
   where company_id = p_company_id and id = p_product_id for update;
  if not found then return null; end if;

  update public.jde_products set image_url = p_image_url
   where company_id = p_company_id and id = p_product_id
   returning * into strict saved_part;

  -- Removing a Stock photo leaves the published picture in place. A draft
  -- must keep its own photo and publication workflow.
  if p_image_url is not null then
    update public.jde_catalog_products
       set image_url = p_image_url, image_status = 'ready',
           generation_error = null, updated_at = now()
     where company_id = p_company_id and erp_product_id = p_product_id
       and publication_status = 'published';
    get diagnostics listings = row_count;
  end if;
  return jsonb_build_object('row', to_jsonb(saved_part), 'previous', previous_url, 'listings', listings);
end;
$$;
revoke execute on function public.jde_save_part_photo(text, text, text) from public, anon, authenticated;
grant execute on function public.jde_save_part_photo(text, text, text) to service_role;
