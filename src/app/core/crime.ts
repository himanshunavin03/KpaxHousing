/**
 * CRIME INDEX — SAMPLE FIGURES FOR THE TEMPLATE, NOT REAL STATISTICS.
 *
 * Replace with real data before launch, for example:
 *  - Winnipeg Police Service CrimeStat (crime by neighbourhood)
 *  - City of Winnipeg Open Data portal (data.winnipeg.ca)
 *  - Statistics Canada Crime Severity Index (city level)
 *
 * index: 0–100, where 50 = city average and higher means more reported crime.
 * Rates are incidents per 1,000 residents per year.
 */
export interface CrimeStats {
  index: number;
  violent: number;
  property: number;
  breakIns: number;
  vehicle: number;
  trend: [number, number, number]; // index two years ago, last year, this year
}

const SAMPLE_INDEX: Record<string, number> = {
  'River Heights': 28, 'Exchange District': 71, 'Charleswood': 22, 'Osborne Village': 52,
  'Bridgwater': 18, 'Wolseley': 41, 'St. Vital': 37, 'Linden Woods': 20,
  'St. Boniface': 46, 'West End': 74, 'Downtown': 82, 'Norwood': 39,
};
export const CITY_AVG = 50;
export const CRIME_IS_SAMPLE = true;

function build(index: number, seed: number): CrimeStats {
  const wobble = (n: number) => ((seed * (n + 3)) % 7) - 3; // small deterministic variation
  const r = (k: number) => Math.round(index * k * 10) / 10;
  return {
    index,
    violent: r(0.22), property: r(0.85), breakIns: r(0.16), vehicle: r(0.09),
    trend: [index + 4 + wobble(1), index + 2 + wobble(2), index],
  };
}

export function crimeFor(neighbourhood: string): CrimeStats {
  const idx = SAMPLE_INDEX[neighbourhood] ?? CITY_AVG;
  return build(idx, neighbourhood.length);
}
export const CITY = build(CITY_AVG, 7);

export function crimeLevel(index: number) {
  if (index < 30) return { label: 'Low', color: '#0c8a66' };
  if (index < 55) return { label: 'Moderate', color: '#c98a00' };
  if (index < 75) return { label: 'High', color: '#e0601b' };
  return { label: 'Very high', color: '#c8102e' };
}
