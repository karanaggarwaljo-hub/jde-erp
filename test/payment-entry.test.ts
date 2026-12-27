/**
 * Whether a customer payment can be recorded (lib/payment-entry.ts), December 2026: the owner could
 * not record ₹26,365.92 received, with no word on why Record Payment stayed grey.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { checkPayment, rupees } from '../lib/payment-entry';

test('typing only into a bill’s Apply box is enough: the amount received follows it', () => {
  const check = checkPayment({ amount: 0, amountTyped: false, allocations: { '805': 26365.92 } });
  assert.equal(check.received, 26365.92);
  assert.equal(check.ready, true);
  assert.equal(check.problem, '');
});

test('a typed amount that matches to the paisa is ready', () => {
  assert.equal(checkPayment({ amount: 26365.92, amountTyped: true, allocations: { '805': 26365.92 } }).ready, true);
  assert.equal(checkPayment({ amount: 39782.52, amountTyped: true, allocations: { '805': 26365.92, '776': 13416.6 } }).ready, true);
});

test('a rounded amount received is explained with paise, and the fix is offered', () => {
  const check = checkPayment({ amount: 26366, amountTyped: true, allocations: { '805': 26365.92 } });
  assert.equal(check.ready, false);
  assert.equal(check.problem, '₹0.08 of the ₹26,366 received is not applied to a bill yet. Apply it to a bill, or lower the amount received.');
  assert.equal(check.suggestReceived, 26365.92);
  const less = checkPayment({ amount: 26000, amountTyped: true, allocations: { '805': 26365.92 } });
  assert.match(less.problem, /^₹365\.92 more is applied to the bills than the ₹26,000 received/);
});

test('what is missing is said when nothing or only one side is filled', () => {
  assert.match(checkPayment({ amount: 0, amountTyped: false, allocations: {} }).problem, /^Type the amount received/);
  assert.match(checkPayment({ amount: 5000, amountTyped: true, allocations: {} }).problem, /^Type how much of the ₹5,000 goes to each bill/);
  assert.equal(checkPayment({ amount: 0, amountTyped: true, allocations: { a: 10 } }).problem, 'Type the amount received.');
});

test('rupees show paise only when there are some', () => {
  assert.equal(rupees(26365.92), '26,365.92');
  assert.equal(rupees(26366), '26,366');
  assert.equal(rupees(0.1 + 0.2), '0.30');
});
