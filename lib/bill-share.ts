/**
 * Sending a sales bill on WhatsApp (components/sales/WhatsAppBillDialog.tsx): the name its PDF arrives
 * under, and what to do with a mobile number typed there. The owner (December 2026) asked to share a
 * bill directly from the ERP to WhatsApp, and then: "I don't want this [message], I only want the PDF".
 * So nothing here writes a message, and no link carries one.
 *
 * A WhatsApp link (wa.me) can never carry a file. The PDF goes through the device's own share list,
 * which hands the file to WhatsApp; where that is missing the PDF downloads and is attached by hand.
 * Pure.
 */

import { whatsappNumber } from './credit';

/** Why a bill cannot be sent, or '' when it can. A draft is not a bill yet: its number, parts and
 *  amount can all still change. */
export function shareBlockedReason(bill: { status?: string | null }): string {
  return bill.status === 'draft' ? 'This is a draft. Confirm the bill first.' : '';
}

/** What the PDF is called when it reaches the customer: "Bill 901 - Shop Name.pdf". */
export function billFileName(billId: string, shopName?: string | null): string {
  const clean = (value: string) => value.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();
  const shop = clean(String(shopName ?? ''));
  return `Bill ${clean(billId) || 'copy'}${shop ? ` - ${shop}` : ''}.pdf`;
}

/** The empty WhatsApp chat with this number, or null when it cannot be an Indian mobile. */
export function billChatLink(typedNumber: string): string | null {
  const number = whatsappNumber(typedNumber);
  return number ? `https://wa.me/${number}` : null;
}

/** The 10-digit number worth saving on the customer: '' when nothing usable was typed, or when it is
 *  the number already there. */
export function numberToSave(typedNumber: string, savedPhone: string | null | undefined): string {
  const typed = whatsappNumber(typedNumber);
  return typed && typed !== whatsappNumber(savedPhone) ? typed.slice(2) : '';
}
