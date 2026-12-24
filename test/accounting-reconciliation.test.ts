import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCustomerLedger, runningBalanceAfter } from '../lib/customer-ledger';
import { buildDayBook, dayBookTotals, withinRange, type DayBookSources } from '../lib/daybook';
import { costOfSales, periodWriteoffs } from '../lib/period-accounts';
import { purchaseDue } from '../lib/purchase-balance';
import { invoiceCostOfGoods } from '../lib/invoice-profit';

const day = '2026-11-01', next = '2026-12-01';
const bill = {id:'I',customer:'A',date:day,total:1000,paid:800,status:'paid',settlement_write_off:200,
  writeoffs:[{date:next,amount:200}]};
const credit = {id:'R',invoice_id:'I',credit_total:200,refund_or_credit_amount:200,created_at:next+'T09:00:00Z',reason:null};
const sources: DayBookSources = {invoices:[], receipts:[], purchases:[], paymentAllocations:[],
  supplierPayments:[],supplierPaymentAllocations:[], expenses:[],salesReturns:[],purchaseReturns:[],settlements:[]};

test('ledger handles mixed counter money, later receipts, waivers and parked bills',()=>{
  const receipt = {id:'P',date:next,created_at:next+'T07:00:00Z',customer:'A',amount:500};
  const result = buildCustomerLedger('A',[bill,{...bill,id:'D',status:'draft'},{...bill,id:'C',status:'cancelled'}],
    [receipt],[{payment_id:'P',invoice_id:'I',amount:500}]);
  assert.equal(result.length,3);
  assert.equal(runningBalanceAfter(result.slice(0,1)),700);
  assert.equal(runningBalanceAfter(result),0);
  assert.equal(periodWriteoffs([bill],{start:next,end:next}),200);
  assert.equal(periodWriteoffs([bill],{start:day,end:day}),0);
});
test('refund stays on its day and does not reduce counter receipts twice',()=>{
  const invoice={...bill,total:800,settlement_write_off:0};
  const entries=buildDayBook({...sources,invoices:[invoice],salesReturns:[credit]});
  assert.equal(dayBookTotals(withinRange(entries,day,day)).netCash,1000);
  assert.equal(dayBookTotals(withinRange(entries,next,next)).netCash,-200);
  assert.equal(dayBookTotals(entries).netCash,800);
  assert.equal(runningBalanceAfter(buildCustomerLedger('A',[invoice],[],[],[credit])),0);
});
test('failed expense and refund cheques do not reduce cash',()=>{
  const entries=buildDayBook({...sources,salesReturns:[{...credit,refund_bounced:true}],
    expenses:[{id:'E',category:'Repair',date:day,amount:100,mode:'cheque',cheque_status:'bounced',description:'Maintenance'}]});
  assert.equal(dayBookTotals(entries).cashOut,0);
  assert.equal(dayBookTotals(entries).spent,100);
});
test('cost follows resellable quantities and unknown units never become free',()=>{
  const line={id:'x',invoice_id:'I',product_id:'p',qty:2};
  const draws=[{invoice_item_id:'x',qty:1,unit_cost:600},{invoice_item_id:'x',qty:1,unit_cost:0}];
  assert.equal(costOfSales([bill],[line],draws,()=>700).complete,false);
  assert.equal(invoiceCostOfGoods([line],draws).cost_known,false);
  assert.equal(costOfSales([bill],[{...line,restocked:2}],[],()=>700).cost,0);
  assert.equal(costOfSales([bill],[{...line,restocked:1}],draws.slice(0,1)).cost,600);
});
test('supplier credit reduces the payable without inventing payments',()=>{
  const order={total:1000,paid:400,status:'received',return_credit:200};
  assert.equal(purchaseDue(order),400);
  assert.equal(purchaseDue({...order,paid:1000}),0);
  assert.equal(purchaseDue({...order,status:'pending'}),0);
});
