import type { CounterSaleInput } from '@/lib/counter-sale';
import { parseJsonOrThrow } from '@/lib/parseJsonOrThrow';

async function post<T>(body: Record<string, unknown>): Promise<T> {
  const response = await fetch('/api/sales/counter-sale', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return (await parseJsonOrThrow(response, 'The sale could not be saved.')) as T;
}

/** Records a sale with no bill given, or changes one (`saleId`). */
export function saveCounterSale(companyId: string, saleId: string | null, sale: CounterSaleInput) {
  return post<{ id: string; customer: string; total: number }>({ action: 'save', companyId, saleId, sale });
}

/** Gives the sale a bill number, which makes it an ordinary bill. */
export function makeBillFor(companyId: string, saleId: string, billNumber: string) {
  return post<{ id: string }>({ action: 'make-bill', companyId, saleId, billNumber });
}
