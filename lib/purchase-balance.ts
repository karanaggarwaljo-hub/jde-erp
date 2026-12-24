import { round2 } from './money';

export function purchaseDue(order: { status: string; total: unknown; paid: unknown; return_credit?: unknown }) {
  if (order.status !== 'received') return 0;
  return Math.max(0, round2(Number(order.total) - Number(order.paid) - Number(order.return_credit ?? 0)));
}
