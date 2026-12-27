/**
 * Payment reminders: a customer's phone number in the form WhatsApp wants, and a reminder of their
 * open bills ready to send. Pure.
 */

const round2 = (value: number) => Math.round(value * 100) / 100;

/** An Indian mobile number in the form WhatsApp wants (91 + 10 digits), or null when the number on
 *  file cannot be one. */
export function whatsappNumber(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/\D+/g, '');
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
  if (/^0[6-9]\d{9}$/.test(digits)) return `91${digits.slice(1)}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return digits;
  return null;
}

/** Opens WhatsApp (app or web) with the message typed in, ready to send — nothing is sent until
 *  the owner presses send there. */
export function whatsappLink(phone: string | null | undefined, text: string): string | null {
  const number = whatsappNumber(phone);
  return number ? `https://wa.me/${number}?text=${encodeURIComponent(text)}` : null;
}

export type ReminderBill = { id: string; date: string; due: number };

/** A short, polite reminder listing the open bills. Plain text — WhatsApp shows *text* as bold. */
export function reminderText(input: { shopName: string; customerName: string; bills: ReminderBill[]; total: number; shopPhone?: string | null }): string {
  const rupees = (value: number) => `₹${round2(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const bills = [...input.bills].sort((a, b) => a.date.localeCompare(b.date));
  const lines = [
    `Namaste ${input.customerName.trim() || 'ji'},`,
    '',
    `This is a reminder from *${input.shopName.trim() || 'our shop'}* that *${rupees(input.total)}* is pending on your account.`,
  ];
  if (bills.length > 0) {
    lines.push('');
    for (const bill of bills.slice(0, 10)) lines.push(`• ${bill.id} of ${bill.date}: ${rupees(bill.due)}`);
    if (bills.length > 10) lines.push(`• and ${bills.length - 10} more`);
  }
  lines.push('', 'Kindly arrange the payment at your earliest convenience. Please ignore this if already paid.', '', 'Thank you,', input.shopName.trim() || '');
  if (input.shopPhone?.trim()) lines.push(input.shopPhone.trim());
  return lines.join('\n').trim();
}
