/**
 * Sending a sales bill on WhatsApp (components/sales/WhatsAppBillDialog.tsx): the message that goes
 * with it, the name its PDF arrives under, and what to do with a mobile number typed there. The owner
 * (December 2026): "there is no icon on which I can share the bill directly from the ERP to WhatsApp".
 *
 * A WhatsApp link (wa.me) can only carry text, never a file. The PDF itself goes through the device's
 * own share list, which hands the file to WhatsApp; where that is missing the PDF downloads and the
 * chat opens for it to be attached. Pure.
 */

import { whatsappNumber } from './credit';
import { invoiceBalanceDue, invoicePaid, wasSettledShort, type BalanceableInvoice } from './invoice-balance';

export type ShareableBill = BalanceableInvoice & { id: string; date: string; customer?: string | null };

const WALK_IN = 'walk-in customer';

const rupees = (value: number) => `₹${(Number(value) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** "2026-12-23" → "23 Dec 2026". */
function plainDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso;
  return new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Why a bill cannot be sent, or '' when it can. A draft is not a bill yet: its number, parts and
 *  amount can all still change. */
export function shareBlockedReason(bill: { status?: string | null }): string {
  return bill.status === 'draft' ? 'This is a draft. Confirm the bill first.' : '';
}

/** The message that goes with the bill. WhatsApp shows *text* as bold. */
export function billMessage(bill: ShareableBill, shop: { name?: string | null; phone?: string | null }): string {
  const shopName = String(shop.name ?? '').trim();
  const customer = String(bill.customer ?? '').trim();
  const due = invoiceBalanceDue(bill);
  const paid = invoicePaid(bill);
  const lines = [
    `Namaste ${customer && customer.toLowerCase() !== WALK_IN ? customer : 'ji'},`,
    '',
    `Please find your bill *${bill.id}* dated ${plainDate(bill.date)}${shopName ? ` from *${shopName}*` : ''}.`,
    '',
    `Bill amount: *${rupees(Number(bill.total))}*`,
  ];
  if (bill.status === 'cancelled') lines.push('This bill has been cancelled.');
  else if (due > 0.009) {
    if (paid > 0) lines.push(`Received: ${rupees(paid)}`);
    lines.push(`Balance to pay: *${rupees(due)}*`);
  } else lines.push(wasSettledShort(bill) ? 'Settled in full.' : 'Paid in full.');
  lines.push('', 'Thank you,');
  if (shopName) lines.push(shopName);
  const phone = String(shop.phone ?? '').trim();
  if (phone) lines.push(phone);
  return lines.join('\n');
}

/** What the PDF is called when it reaches the customer: "Bill 823 - Shop Name.pdf". */
export function billFileName(billId: string, shopName?: string | null): string {
  const clean = (value: string) => value.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();
  const shop = clean(String(shopName ?? ''));
  return `Bill ${clean(billId) || 'copy'}${shop ? ` - ${shop}` : ''}.pdf`;
}

/** The WhatsApp chat with the message typed in: with the number, straight to that person; without
 *  one, WhatsApp asks who to send it to. Null for a number that cannot be an Indian mobile. */
export function billChatLink(typedNumber: string, message: string): string | null {
  const text = encodeURIComponent(message);
  if (!typedNumber.trim()) return `https://wa.me/?text=${text}`;
  const number = whatsappNumber(typedNumber);
  return number ? `https://wa.me/${number}?text=${text}` : null;
}

/** The 10-digit number worth saving on the customer: '' when nothing usable was typed, or when it is
 *  the number already there. */
export function numberToSave(typedNumber: string, savedPhone: string | null | undefined): string {
  const typed = whatsappNumber(typedNumber);
  return typed && typed !== whatsappNumber(savedPhone) ? typed.slice(2) : '';
}
