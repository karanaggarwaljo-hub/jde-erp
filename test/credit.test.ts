import assert from 'node:assert/strict';
import test from 'node:test';
import { reminderText, whatsappLink, whatsappNumber } from '../lib/credit';

test('phone numbers become WhatsApp numbers, or nothing', () => {
  assert.equal(whatsappNumber('94173 92417'), '919417392417');
  assert.equal(whatsappNumber('+91-94173-92417'), '919417392417');
  assert.equal(whatsappNumber('09417392417'), '919417392417');
  assert.equal(whatsappNumber('0172-2345678'), null, 'a landline cannot get WhatsApp');
  assert.equal(whatsappNumber(''), null);
  assert.equal(whatsappLink(null, 'hi'), null);
  assert.ok(whatsappLink('9417392417', 'a b')!.startsWith('https://wa.me/919417392417?text=a%20b'));
});

test('the reminder lists the open bills, oldest first, with the total', () => {
  const text = reminderText({
    shopName: 'M/S Jai Durga Enterprises', customerName: 'Bawa', total: 7502.62, shopPhone: '9417392417',
    bills: [{ id: 'INV-1031', date: '2026-10-12', due: 2500 }, { id: 'INV-1005', date: '2026-08-21', due: 5002.62 }],
  });
  assert.ok(text.startsWith('Namaste Bawa,'));
  assert.ok(text.includes('*₹7,502.62*'));
  assert.ok(text.indexOf('INV-1005') < text.indexOf('INV-1031'), 'oldest first');
  assert.ok(text.endsWith('9417392417'));
});
