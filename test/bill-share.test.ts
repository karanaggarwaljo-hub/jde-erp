/**
 * Sending a bill on WhatsApp (lib/bill-share.ts), December 2026: the owner asked for an icon that
 * shares a bill from the ERP straight to WhatsApp.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { billChatLink, billFileName, billMessage, numberToSave, shareBlockedReason } from '../lib/bill-share';

const shop = { name: 'Test Spares', phone: '98765 00000' };
const bill = { id: '901', date: '2026-12-23', customer: 'Himachal Builders', total: 500684, paid: 500684, status: 'paid' };

test('the message names the customer, bill, date, shop and amount', () => {
  assert.equal(billMessage(bill, shop), [
    'Namaste Himachal Builders,', '',
    'Please find your bill *901* dated 23 Dec 2026 from *Test Spares*.', '',
    'Bill amount: *₹5,00,684*', 'Paid in full.', '',
    'Thank you,', 'Test Spares', '98765 00000',
  ].join('\n'));
});

test('what is still to pay is said, and only what is really owed', () => {
  assert.match(billMessage({ ...bill, paid: 200000, status: 'partial' }, shop), /Received: ₹2,00,000\nBalance to pay: \*₹3,00,684\*/);
  const unpaid = billMessage({ ...bill, paid: 0, status: 'unpaid' }, shop);
  assert.match(unpaid, /Balance to pay: \*₹5,00,684\*/);
  assert.doesNotMatch(unpaid, /Received/);
  assert.match(billMessage({ ...bill, paid: 500000, settlement_write_off: 684 }, shop), /Settled in full\./);
  const cancelled = billMessage({ ...bill, paid: 0, status: 'cancelled' }, shop);
  assert.match(cancelled, /has been cancelled/);
  assert.doesNotMatch(cancelled, /Balance|Paid/);
});

test('a walk-in is greeted without a name, and blank shop details leave no gaps', () => {
  assert.match(billMessage({ ...bill, customer: 'Walk-in Customer' }, shop), /^Namaste ji,/);
  assert.match(billMessage(bill, {}), /dated 23 Dec 2026\.\n[\s\S]*Thank you,$/);
});

test('a draft cannot be sent; any other bill can', () => {
  assert.notEqual(shareBlockedReason({ status: 'draft' }), '');
  for (const status of ['paid', 'unpaid', 'partial', 'cancelled']) assert.equal(shareBlockedReason({ status }), '');
});

test('the PDF arrives under a name the customer understands', () => {
  assert.equal(billFileName('901', 'Test Spares'), 'Bill 901 - Test Spares.pdf');
  assert.equal(billFileName('JDE/26-27/045', ''), 'Bill JDE-26-27-045.pdf');
});

test('the chat opens on the number typed, or lets WhatsApp ask who', () => {
  assert.equal(billChatLink('98765 43210', 'a & b'), 'https://wa.me/919876543210?text=a%20%26%20b');
  assert.equal(billChatLink('+91 98765-43210', 'x'), 'https://wa.me/919876543210?text=x');
  assert.equal(billChatLink('  ', 'x'), 'https://wa.me/?text=x');
  assert.equal(billChatLink('12345', 'x'), null);
});

test('only a new, usable number is offered to be saved', () => {
  assert.equal(numberToSave('+91 98765 43210', ''), '9876543210');
  assert.equal(numberToSave('09876543210', '98765 43210'), '');
  assert.equal(numberToSave('12345', ''), '');
  assert.equal(numberToSave('', '9876543210'), '');
});
