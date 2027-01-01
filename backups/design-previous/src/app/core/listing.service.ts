import { Injectable, computed, signal } from '@angular/core';
import { DEFAULT_FILTERS, Filters, Listing } from './models';
import { LISTINGS } from '../data/listings';
import { loadListings } from './listing-source';

export interface Bounds { north: number; south: number; east: number; west: number; }

const FAV_KEY = 'kpax-saved';

@Injectable({ providedIn: 'root' })
export class ListingService {
  readonly all = signal<Listing[]>(LISTINGS);
  readonly filters = signal<Filters>({ ...DEFAULT_FILTERS });
  readonly bounds = signal<Bounds | null>(null);
  readonly searchAsMove = signal(true);
  readonly hoverId = signal<string | null>(null);
  readonly openId = signal<string | null>(null);
  readonly saved = signal<string[]>(this.readSaved());
  readonly toast = signal<string | null>(null);
  /** Bump to ask the map to zoom to all matching homes. */
  readonly fitTick = signal(0);

  /** Listings matching every filter (map pins). */
  readonly matching = computed(() => {
    const f = this.filters();
    const q = f.query.trim().toLowerCase();
    const saved = this.saved();
    const words = f.keywords.toLowerCase().split(/\s+/).filter(Boolean);
    const list = this.all().filter(l => {
      if (q && !`${l.street} ${l.neighbourhood} ${l.city} ${l.postal} ${l.province}`.toLowerCase().includes(q)) return false;
      if (l.status !== f.status) return false;
      if (f.minPrice != null && l.price < f.minPrice) return false;
      if (f.maxPrice != null && l.price > f.maxPrice) return false;
      if (f.beds && (f.bedsExact ? l.beds !== f.beds : l.beds < f.beds)) return false;
      if (l.baths < f.baths) return false;
      if (f.types.length && !f.types.includes(l.type)) return false;
      if (f.maxHoa != null && (l.hoa ?? 0) > f.maxHoa) return false;
      if (f.minSqft != null && l.sqft < f.minSqft) return false;
      if (f.maxSqft != null && l.sqft > f.maxSqft) return false;
      if (f.minLot != null && l.lotSqft < f.minLot) return false;
      if (f.minYear != null && l.yearBuilt < f.minYear) return false;
      if (f.maxYear != null && l.yearBuilt > f.maxYear) return false;
      if (f.maxDays != null && l.daysOnMarket > f.maxDays) return false;
      if (f.garage && !l.garage) return false;
      if (f.basement && !l.basement) return false;
      if (f.ac && !/central|heat pump|ductless/i.test(l.cooling)) return false;
      if (f.openHouse && !l.openHouse) return false;
      if (f.tour3d && !l.tour3d) return false;
      if (f.singleStory && l.stories !== 1) return false;
      if (words.length) {
        const text = `${l.headline} ${l.description} ${l.features.join(' ')}`.toLowerCase();
        if (!words.every(w => text.includes(w))) return false;
      }
      if (f.savedOnly && !saved.includes(l.id)) return false;
      return true;
    });
    const by: Record<Filters['sort'], (a: Listing, b: Listing) => number> = {
      newest: (a, b) => a.daysOnMarket - b.daysOnMarket,
      priceLow: (a, b) => a.price - b.price,
      priceHigh: (a, b) => b.price - a.price,
      sqft: (a, b) => b.sqft - a.sqft,
      beds: (a, b) => b.beds - a.beds,
      lot: (a, b) => b.lotSqft - a.lotSqft,
    };
    return [...list].sort(by[f.sort]);
  });

  /** Matching listings inside the visible map area (the list), when "search as I move" is on. */
  readonly results = computed(() => {
    const b = this.searchAsMove() ? this.bounds() : null;
    const m = this.matching();
    return b ? m.filter(l => l.lat <= b.north && l.lat >= b.south && l.lng <= b.east && l.lng >= b.west) : m;
  });

  /** How many filters differ from the defaults (shown on the More button). */
  readonly moreCount = computed(() => {
    const f = this.filters();
    return [f.maxHoa, f.minSqft, f.maxSqft, f.minLot, f.minYear, f.maxYear, f.maxDays].filter(v => v != null).length
      + [f.garage, f.basement, f.ac, f.openHouse, f.tour3d, f.singleStory, !!f.keywords.trim()].filter(Boolean).length;
  });

  /** Search box suggestions: neighbourhoods, cities, postal codes and addresses. */
  suggest(q: string) {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    const seen = new Set<string>(); const out: { label: string; kind: string; value: string; id?: string }[] = [];
    const add = (label: string, kind: string, value: string, id?: string) => {
      if (label.toLowerCase().includes(t) && !seen.has(kind + label)) { seen.add(kind + label); out.push({ label, kind, value, id }); }
    };
    for (const l of this.all()) {
      add(`${l.neighbourhood}, ${l.city}, ${l.province}`, 'Neighbourhood', l.neighbourhood);
      add(`${l.city}, ${l.province}`, 'City', l.city);
      add(l.postal, 'Postal code', l.postal);
      add(`${l.street}, ${l.city}`, 'Address', l.street, l.id);
    }
    return out.slice(0, 7);
  }

  readonly open = computed(() => this.all().find(l => l.id === this.openId()) ?? null);

  /** Which page is showing: the search (map + list) or Find a lead (#find-a-lead). */
  readonly page = signal<'search' | 'lead'>('search');

  constructor() {
    loadListings().then(list => { if (list?.length) this.all.set(list); });
    this.readHash();
    addEventListener('hashchange', () => this.readHash());
  }

  private readHash() {
    const h = location.hash;
    if (h === '#find-a-lead') { this.page.set('lead'); this.openId.set(null); return; }
    const home = h.match(/^#home-([\w-]+)$/);
    if (home) this.openId.set(home[1]);
    else { this.page.set('search'); this.openId.set(null); }
  }

  patch(p: Partial<Filters>) { this.filters.update(f => ({ ...f, ...p })); }
  reset() { this.filters.set({ ...DEFAULT_FILTERS }); }

  /** Tab to open straight away on the listing page ('3d', 'street', 'photos'), used by "Take 3D tour". */
  readonly startTour = signal<string | null>(null);

  openListing(id: string, tour?: string) {
    this.startTour.set(tour ?? null);
    this.openId.set(id);
    try { history.replaceState(null, '', '#home-' + id); } catch { /* sandboxed */ }
  }
  close() {
    this.openId.set(null);
    const back = this.page() === 'lead' ? '#find-a-lead' : '';
    try { history.replaceState(null, '', location.pathname + location.search + back); } catch { /* sandboxed */ }
  }

  isSaved = (id: string) => this.saved().includes(id);
  toggleSave(id: string) {
    const had = this.isSaved(id);
    this.saved.update(s => had ? s.filter(x => x !== id) : [...s, id]);
    try { localStorage.setItem(FAV_KEY, JSON.stringify(this.saved())); } catch { /* storage off */ }
    this.notify(had ? 'Removed from saved homes' : 'Saved to your homes');
  }

  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  notify(msg: string) {
    this.toast.set(msg);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 2600);
  }

  private readSaved(): string[] {
    try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch { return []; }
  }
}

export const fmtPrice = (l: Pick<Listing, 'price' | 'status'>) =>
  '$' + l.price.toLocaleString('en-US') + (l.status === 'rent' ? '/mo' : '');

export const shortPrice = (l: Pick<Listing, 'price' | 'status'>) => {
  if (l.status === 'rent') return '$' + (l.price / 1000).toFixed(1).replace('.0', '') + 'K/mo';
  return l.price >= 1e6 ? '$' + (l.price / 1e6).toFixed(2).replace(/0$/, '') + 'M' : '$' + Math.round(l.price / 1000) + 'K';
};
