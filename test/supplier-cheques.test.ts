import assert from 'node:assert/strict';
import test from 'node:test';
import { readSupplierCheques, supplierChequeConflict, validPaymentAmount, type SupplierChequeHistory } from '../lib/supplier-cheques';

const cheque = { chequeNo: '001', chequeDate: '2028-02-29', amount: 60.01 };
const date = '2028-02-10';

test('invalid cheque lists, impossible dates and fractional paise cannot turn into supplier payments', () => {
  for (const raw of [null, {}, [], [null], Array(25).fill(cheque), [{ ...cheque, chequeDate: '2027-02-29' }]]) {
    assert.equal(typeof readSupplierCheques(raw, cheque.amount), 'string');
  }
  for (const amount of [Infinity, NaN, 0, -10, true, 0.001, 60.011]) {
    assert.equal(validPaymentAmount(amount), false);
    assert.equal(typeof readSupplierCheques([{ ...cheque, amount }], cheque.amount), 'string');
  }
  assert.equal(validPaymentAmount(0.29), true);
});

test('numbers retain leading zeroes, blanks may repeat, totals must match to the paisa', () => {
  const spaced = { ...cheque, chequeNo: ' 0 01 ' };
  const blank = { ...cheque, chequeNo: '' };
  assert.deepEqual(readSupplierCheques([spaced], 60.01), [cheque]);
  assert.match(String(readSupplierCheques([cheque, spaced], 120.02)), /twice/);
  assert.deepEqual(readSupplierCheques([blank, blank], 120.02), [blank, blank]);
  assert.equal(typeof readSupplierCheques([blank, blank], 120.01), 'string');
});

test('a leaf already used by this bank is allowed only for a replay of the matching payment part', () => {
  const prior = { id: 'SP-1', supplier_id: 's1', reference: 'retry:1', date, amount: '60.01' };
  const history: SupplierChequeHistory = {
    payments: [prior],
    registered: [{ account_id: 'bank', cheque_no: '001', cheque_date: cheque.chequeDate, source_id: prior.id }],
    used: [{ cheque_no: '001', source_table: 'supplier_payments', source_id: prior.id }],
  };
  const check = (rows: SupplierChequeHistory, draft = cheque) => supplierChequeConflict([draft], ['retry:1'], 's1', date, 'bank', rows);
  assert.equal(check(history), null);
  assert.match(check({ ...history, registered: [], payments: [] }) ?? '', /already in the register/);
  assert.ok(check({ ...history, used: [{ cheque_no: '001', source_table: null, source_id: null }] }));
  assert.ok(check({ ...history, payments: [{ ...prior, reference: 'retry:2' }] }));
  assert.ok(check({ ...history, payments: [prior, { ...prior, id: 'SP-2', reference: 'retry:2' }] }));
  assert.ok(check(history, { ...cheque, chequeNo: '002' }));
  assert.ok(check(history, { ...cheque, amount: 60 }));
  assert.ok(check(history, { ...cheque, chequeDate: '2028-03-01' }));
});
