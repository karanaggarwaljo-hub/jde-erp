/**
 * The supplier's phone number and email as a scanned bill prints them in its letterhead (the owner,
 * December 2026: "when I scan the bill the ERP is not extracting the number and email"). Cleaned
 * here so a scan's stray text never lands in the supplier list, and filled in only where the
 * supplier has none yet: a number the owner typed is never replaced.
 */

/** One phone number, as digits with an optional leading +, spaces kept between groups; '' when the
 *  text holds no plausible number (6 to 15 digits). Of several ("98140 12345, 0172-2654321") the
 *  first is kept. */
export function cleanScannedPhone(value: unknown): string {
  const first = String(value ?? '').split(/[,/;|]|\s{2,}/)[0] ?? '';
  const kept = first.replace(/[^0-9+\s-]/g, '').replace(/\s+/g, ' ').trim();
  const digits = kept.replace(/\D/g, '');
  if (digits.length < 6 || digits.length > 15) return '';
  return kept.replace(/-+/g, '-').slice(0, 20);
}

/** One email address, lowercased; '' when the text holds none. */
export function cleanScannedEmail(value: unknown): string {
  const match = String(value ?? '').match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  return match ? match[0].toLowerCase().slice(0, 120) : '';
}

/** Which of a supplier's blank contact details a bill can fill in. Nothing already typed is
 *  replaced. */
export function contactFills(
  supplier: { phone?: string | null; email?: string | null; gstin?: string | null },
  fromBill: { phone?: string; email?: string; gstin?: string },
): Record<string, string> {
  const fills: Record<string, string> = {};
  if (!String(supplier.phone ?? '').trim() && fromBill.phone?.trim()) fills.phone = fromBill.phone.trim();
  if (!String(supplier.email ?? '').trim() && fromBill.email?.trim()) fills.email = fromBill.email.trim();
  if (!String(supplier.gstin ?? '').trim() && fromBill.gstin?.trim()) fills.gstin = fromBill.gstin.trim().toUpperCase();
  return fills;
}
