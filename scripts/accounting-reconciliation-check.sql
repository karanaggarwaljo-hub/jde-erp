-- Run only on a disposable test database. Fixtures roll back.
begin;
do $test$
declare
  po jde_purchase_orders; line uuid; ret text; cid uuid; bid uuid; original uuid;
begin
 insert into jde_suppliers(id,company_id,name,balance) values('s','demo','Shop',0);
 insert into jde_products(id,company_id,name,current_stock) values('p','demo','Test pin',0);
 po:=jde_save_purchase_checked(18,152.54,'demo','s','Shop','2026-12-10','2026-12-10',
 '[{"product_id":"p","qty":10,"unit_cost":120,"line_total":1200,"supplier_unit_cost":100}]'::jsonb,
 1000,0,'received',null,'A1','2026-12-01');
 assert po.gst_amount=152.54 and po.supplier_invoice_date='2026-12-01';
 select id into line from jde_po_items where po_id=po.id;
 perform jde_record_purchase_return('demo',po.id,'s',jsonb_build_array(jsonb_build_object('po_item_id',line,'qty',2)));
 assert jde_order_due(po)=800;
 begin
   perform jde_pay_order('demo',po.id,801,'2026-12-14','too-much','{}','test');
   raise exception 'Overpayment allowed' using errcode='XX000';
 exception when raise_exception then null;
 end;
 perform jde_pay_order('demo',po.id,400,'2026-12-14','first','{"method":"cheque","chequeNo":"123456"}','test');
 perform jde_pay_order('demo',po.id,400,'2026-12-14','first','{"method":"cheque","chequeNo":"123456"}','test');
 assert (select paid from jde_purchase_orders where id=po.id)=400;
 assert (select count(*) from jde_supplier_payments where company_id='demo' and date='2026-12-14')=1;
 select id into cid from jde_cheques where company_id='demo';
 update jde_cheques set amount=401 where id=cid;
 begin
   perform jde_change_cheque('demo',cid,'bounced','2026-12-15');
   raise exception 'Mismatch should roll back' using errcode='XX000';
 exception when raise_exception then null;
 end;
 assert (select paid from jde_purchase_orders where id=po.id)=400;
 update jde_cheques set amount=400 where id=cid;
 perform jde_change_cheque('demo',cid,'bounced','2026-12-15');
 perform jde_change_cheque('demo',cid,'bounced','2026-12-15');
 assert (select paid from jde_purchase_orders where id=po.id)=0;
 assert (select balance from jde_suppliers where id='s')=800;
 perform jde_pay_supplier('demo','s','2026-12-16',800,'','pay-all');
 assert (select balance from jde_suppliers where id='s')=0;
 insert into jde_invoices(id,company_id,total,paid,items,status,gst_percent,discount_percent,settlement_write_off)
 values('demo-inv','demo',200,200,1,'paid',0,0,0);
 insert into jde_invoice_items(company_id,invoice_id,product_id,qty,unit_price,line_total)
 values('demo','demo-inv','p',1,200,200) returning id into line;
 update jde_stock_layers set qty_remaining=qty_remaining-1 where product_id='p' returning id into original;
 update jde_products set current_stock=current_stock-1 where id='p';
 insert into jde_stock_consumptions(company_id,invoice_item_id,product_id,layer_id,qty,unit_cost)
 values('demo',line,'p',original,1,120);
 select id into ret from jde_create_sales_return('demo','demo-inv',null,'test',jsonb_build_array(jsonb_build_object('invoice_item_id',line,'qty',1)));
 select id into bid from jde_add_stock_layer('p',1,150,null,true);
 perform jde_delete_sales_return('demo',ret);
 assert (select qty_remaining from jde_stock_layers where id=bid)=1;
 assert (select qty_remaining from jde_stock_layers where id=original)=7;
 assert (select sum(qty*unit_cost) from jde_stock_consumptions where invoice_item_id=line)=120;
 perform jde_restore_stock_layers_for_invoice_item(line);
 assert (select current_stock from jde_products where id='p')=9;
end $test$;
rollback;
