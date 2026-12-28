// Only the catalogue price is public. Never promote an inventory price on a stock refresh.
export function publicPrice(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(String(value).trim())) return null;
  const price = Number(value);
  return price > 0 && Number.isSafeInteger(Math.round(price * 100)) ? price : null;
}

export function syncedPrice(current: unknown, stock: unknown): number | null {
  return publicPrice(current) === null ? null : publicPrice(stock);
}
