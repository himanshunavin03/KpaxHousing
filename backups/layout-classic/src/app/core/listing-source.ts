import { Listing } from './models';
import { LISTINGS } from '../data/listings';

/**
 * WHERE LISTINGS COME FROM
 *
 * 'sample'     – the made-up homes in data/listings.ts (default).
 * 'simplyrets' – real MLS listings through the SimplyRETS IDX API
 *                (https://simplyrets.com). Their test key 'simplyrets'/'simplyrets'
 *                returns demo MLS data; your broker's feed gives live listings.
 *
 * Other IDX/RESO Web API providers (Bridge Interactive, Spark API, Repliers, CREA DDF in
 * Canada) follow the same pattern: fetch, then map each record with toListing().
 * Showing MLS listings requires an IDX agreement through a licensed brokerage.
 */
export const SOURCE: 'sample' | 'simplyrets' = 'sample';

const SIMPLYRETS = {
  url: 'https://api.simplyrets.com/properties?limit=25',
  user: 'simplyrets',
  pass: 'simplyrets',
};

export async function loadListings(): Promise<Listing[] | null> {
  if (SOURCE !== 'simplyrets') return null;
  try {
    const res = await fetch(SIMPLYRETS.url, {
      headers: { Authorization: 'Basic ' + btoa(`${SIMPLYRETS.user}:${SIMPLYRETS.pass}`) },
    });
    if (!res.ok) return null;
    const rows: any[] = await res.json();
    return rows.map(toListing);
  } catch {
    return null;
  }
}

const styles = ['craftsman', 'modern', 'bungalow'] as const;

/** Maps one SimplyRETS record onto the Kpax Listing shape. */
function toListing(r: any, i: number): Listing {
  const tmpl = LISTINGS[i % LISTINGS.length];
  const p = r.property ?? {};
  const a = r.address ?? {};
  const type = /condo/i.test(p.subType ?? p.type) ? 'Condo' : /town/i.test(p.subType ?? '') ? 'Townhouse' : 'House';
  return {
    ...tmpl,
    id: String(r.mlsId),
    status: r.leaseType || /rent|lease/i.test(p.type) ? 'rent' : 'sale',
    price: r.listPrice ?? 0,
    beds: p.bedrooms ?? 0,
    baths: (p.bathsFull ?? 0) + (p.bathsHalf ?? 0) / 2,
    sqft: p.area ?? 0,
    type,
    style: type === 'Condo' ? 'condo' : type === 'Townhouse' ? 'town' : styles[i % 3],
    street: a.full ?? '',
    neighbourhood: r.geo?.marketArea ?? a.city ?? '',
    city: a.city ?? '',
    province: a.state ?? '',
    postal: a.postalCode ?? '',
    lat: r.geo?.lat ?? tmpl.lat,
    lng: r.geo?.lng ?? tmpl.lng,
    yearBuilt: p.yearBuilt ?? tmpl.yearBuilt,
    lot: p.lotSize ? `${p.lotSize} sq ft` : '—',
    parking: p.parking?.description ?? '—',
    heating: p.heating ?? '—',
    cooling: p.cooling ?? '—',
    daysOnMarket: r.mls?.daysOnMarket ?? 0,
    headline: p.style ?? 'Listing',
    description: r.remarks ?? '',
    features: (p.interiorFeatures ?? '').split(',').map((s: string) => s.trim()).filter(Boolean).slice(0, 8),
    photos: r.photos ?? [],
    panoramas: [],
    matterportId: undefined,
    openHouse: undefined,
    priceCut: undefined,
    agent: { ...tmpl.agent, name: [r.agent?.firstName, r.agent?.lastName].filter(Boolean).join(' ') || tmpl.agent.name, brokerage: r.office?.name ?? tmpl.agent.brokerage },
    sample: false,
  };
}
