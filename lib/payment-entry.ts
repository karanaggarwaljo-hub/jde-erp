/**
 * Whether a customer payment can be recorded yet, and if not, why not, in words
 * (components/ReceivePaymentModal.tsx).
 *
 * Every rupee received is applied to a bill, so the amount received must equal what is applied, to
 * the paisa. The window used to grey out Record Payment without saying which part was missing, and
 * showed both figures rounded to the rupee, so "Applied ₹26,366 of ₹26,366" could sit above a button
 * that would not press (the owner, December 2026: "not able to record the amount received"). Now the
 * reason is always said, with paise, and when nothing has been typed in Amount Received it simply
 * follows what is applied to the bills.
 */

const round2 = (value: number) => Math.round((Number(value) || 0) * 100) / 100;

/** Rupees as the counter reads them: whole rupees plainly, paise only when there are some. */
export function rupees(value: number): string {
  const amount = round2(value);
  return Number.isInteger(amount)
    ? amount.toLocaleString('en-IN')
    : amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export type PaymentCheck = {
  /** The amount received: as typed, or, while nothing is typed, what is applied to the bills. */
  received: number;
  applied: number;
  /** Received less applied: above zero, not all applied; below zero, more applied than received. */
  remainder: number;
  ready: boolean;
  /** Why it cannot be recorded yet; empty when it can. */
  problem: string;
  /** When the two differ, what Amount Received would need to be for them to match. */
  suggestReceived: number | null;
};

export function checkPayment(input: { amount: number; amountTyped: boolean; allocations: Record<string, number> }): PaymentCheck {
  const applied = round2(Object.values(input.allocations).reduce((sum, value) => sum + (Number(value) || 0), 0));
  const received = input.amountTyped ? round2(input.amount) : applied;
  const remainder = round2(received - applied);
  const ready = received > 0 && applied > 0 && Math.abs(remainder) <= 0.01;
  let problem = '';
  if (!ready) {
    if (received <= 0 && applied <= 0) problem = 'Type the amount received, or how much goes to each bill below.';
    else if (applied <= 0) problem = `Type how much of the ₹${rupees(received)} goes to each bill below, or press Fill oldest first.`;
    else if (received <= 0) problem = 'Type the amount received.';
    else if (remainder > 0) problem = `₹${rupees(remainder)} of the ₹${rupees(received)} received is not applied to a bill yet. Apply it to a bill, or lower the amount received.`;
    else problem = `₹${rupees(-remainder)} more is applied to the bills than the ₹${rupees(received)} received. Lower an amount below, or raise the amount received.`;
  }
  return { received, applied, remainder, ready, problem, suggestReceived: !ready && applied > 0 && received > 0 ? applied : null };
}
