/** ₹ per base unit (g, ml, pcs) shown per kg / litre, which read better than per gram, else per piece. */
export const perUnit = (rate: number, unit: string) =>
  unit === 'g' ? { v: rate * 1000, u: 'kg' } : unit === 'ml' ? { v: rate * 1000, u: 'l' } : { v: rate, u: unit || 'unit' };
