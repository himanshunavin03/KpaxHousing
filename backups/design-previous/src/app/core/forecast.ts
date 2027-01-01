import { Listing } from './models';

/**
 * PRICE FORECAST MODEL (sample assumptions — tune these to your market data)
 *
 * Expected yearly growth = neighbourhood base rate + home-type adjustment.
 * Low and high scenarios sit below/above it. Values compound yearly:
 *   value(t) = start × (1 + rate)^t
 * Replace BASE_GROWTH with figures from your board's HPI, CREA, or your own model / API.
 */
export const BASE_GROWTH: Record<string, number> = {
  'River Heights': 3.6, 'Exchange District': 2.4, 'Charleswood': 3.8, 'Osborne Village': 3.2,
  'Bridgwater': 4.2, 'Wolseley': 3.9, 'St. Vital': 3.4, 'Linden Woods': 4.0,
  'St. Boniface': 3.1, 'West End': 2.9, 'Downtown': 2.2, 'Norwood': 3.3,
};
const DEFAULT_GROWTH = 3.2;
const TYPE_ADJ: Partial<Record<Listing['type'], number>> = { Condo: -0.6, Apartment: -0.6, 'Multi-family': 0.2, Townhouse: -0.2 };
export const SPREAD = { low: -2.0, high: 2.2 };

export function expectedRate(l: Listing) {
  return Math.round(((BASE_GROWTH[l.neighbourhood] ?? DEFAULT_GROWTH) + (TYPE_ADJ[l.type] ?? 0)) * 10) / 10;
}

export interface ForecastPoint { year: number; low: number; mid: number; high: number; }

export function forecast(start: number, ratePct: number, years: number): ForecastPoint[] {
  const pts: ForecastPoint[] = [];
  for (let y = 0; y <= years; y++) {
    const g = (r: number) => start * Math.pow(1 + r / 100, y);
    pts.push({ year: y, low: g(ratePct + SPREAD.low), mid: g(ratePct), high: g(ratePct + SPREAD.high) });
  }
  return pts;
}
