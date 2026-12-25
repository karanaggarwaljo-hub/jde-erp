/**
 * Sending a bill on WhatsApp (lib/bill-share.ts), December 2026: the owner asked for an icon that
 * shares a bill from the ERP straight to WhatsApp, and for only the PDF to go, with no message.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { billChatLink, billFileName, numberToSave, shareBlockedReason } from '../lib/bill-share';

test('a draft cannot be sent; any other bill can', () => {
  assert.notEqual(shareBlockedReason({ status: 'draft' }), '');
  for (const status of ['paid', 'unpaid', 'partial', 'cancelled']) assert.equal(shareBlockedReason({ status }), '');
});

test('the PDF arrives under a name the customer understands', () => {
  assert.equal(billFileName('901', 'Test Spares'), 'Bill 901 - Test Spares.pdf');
  assert.equal(billFileName('JDE/26-27/045', ''), 'Bill JDE-26-27-045.pdf');
});

test('the chat opens empty: the link never carries a message', () => {
  assert.equal(billChatLink('98765 43210'), 'https://wa.me/919876543210');
  assert.equal(billChatLink('+91 98765-43210'), 'https://wa.me/919876543210');
  assert.equal(billChatLink('  '), null);
  assert.equal(billChatLink('12345'), null);
});

test('only a new, usable number is offered to be saved', () => {
  assert.equal(numberToSave('+91 98765 43210', ''), '9876543210');
  assert.equal(numberToSave('09876543210', '98765 43210'), '');
  assert.equal(numberToSave('12345', ''), '');
  assert.equal(numberToSave('', '9876543210'), '');
});
