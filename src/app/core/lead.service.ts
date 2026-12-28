import { Injectable, computed, inject, signal } from '@angular/core';
import { ListingService } from './listing.service';
import { AiService } from './ai.service';
import { Listing } from './models';

/**
 * FIND A LEAD
 *
 * An agent types a lead's postal or ZIP code and gets the homes available near it.
 *
 * LIVE (LEADS_ENDPOINT set): the Kpax backend (server/ai-search.mjs) asks Claude to search the web
 *   for up to 30 homes listed for sale or rent near the code, each with a link to the site it is on
 *   (Zillow, Realtor.com, Realtor.ca, a brokerage …). Needs your Claude API key on the server.
 * SAMPLE (no endpoint): Kpax's own sample listings, nearest first. Claude (or your AI_ENDPOINT)
 *   places the code; without AI only codes that the sample listings use can be placed.
 */
export const LEADS_ENDPOINT = 'http://localhost:8787/api/find-leads'; // '' = never call the backend

export type LeadFilter = 'all' | 'sale' | 'rent';

/** One home on the Find a lead page, live or sample. */
export interface LeadCard {
  key: string;
  address: string;
  city: string;
  status: 'sale' | 'rent';
  price: number | null;
  currency: 'CAD' | 'USD';
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  lotSqft: number | null;
  yearBuilt: number | null;
  type: string;
  description: string;
  /** Live: the listing page on the source site. Sample: empty (opens the Kpax page instead). */
  url: string;
  source: string;
  km?: number;
  /** Sample listings only: the Kpax listing id. */
  listingId?: string;
}

/** One line of the live search's progress: what Claude is doing and where the details come from. */
export interface LeadStep {
  kind: 'start' | 'search' | 'read' | 'found' | 'write' | 'check' | 'cache';
  text: string;
  sites?: string[];
  at: number;
}

export interface LeadResult {
  code: string;
  place: string;
  live: boolean;
  /** Found on the web by Claude and saved in public/leads/. */
  saved: boolean;
  cards: LeadCard[];
  searchedAt: string;
  note: string;
}

/** "r3n0a1" → "R3N 0A1", "r3n" → "R3N", "55401-1234" → "55401". Null when it is not a postal or ZIP code. */
export function normaliseCode(raw: string): string | null {
  const t = raw.trim().toUpperCase().replace(/\s+/g, '');
  const ca = t.match(/^([A-Z]\d[A-Z])(\d[A-Z]\d)?$/);
  if (ca) return ca[2] ? `${ca[1]} ${ca[2]}` : ca[1];
  const us = t.match(/^(\d{5})(?:-?\d{4})?$/);
  return us ? us[1] : null;
}

/** Great-circle distance in km. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

@Injectable({ providedIn: 'root' })
export class LeadService {
  private svc = inject(ListingService);
  private ai = inject(AiService);

  readonly live = !!LEADS_ENDPOINT;
  readonly code = signal('');
  readonly filter = signal<LeadFilter>('all');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly result = signal<LeadResult | null>(null);
  /** Live search progress, oldest first. */
  readonly steps = signal<LeadStep[]>([]);
  /** Every site Claude has looked at during this search, in the order it first saw them. */
  readonly sites = signal<string[]>([]);
  readonly startedAt = signal(0);
  private run = 0;

  readonly cards = computed(() => {
    const r = this.result(), f = this.filter();
    return r ? r.cards.filter(c => f === 'all' || c.status === f) : [];
  });
  readonly counts = computed(() => {
    const c = this.result()?.cards ?? [];
    return { all: c.length, sale: c.filter(x => x.status === 'sale').length, rent: c.filter(x => x.status === 'rent').length };
  });

  async search(raw = this.code()) {
    const code = normaliseCode(raw);
    this.error.set('');
    if (!code) { this.error.set('Enter a Canadian postal code (like R3N 0A1) or a US ZIP code (like 55401).'); return; }
    this.code.set(code);
    const id = ++this.run;
    this.busy.set(true);
    this.result.set(null);
    this.steps.set([]);
    this.sites.set([]);
    this.startedAt.set(Date.now());
    let out: LeadResult | string;
    let offline = !this.live;
    try {
      out = this.live ? await this.searchLive(code) : '';
    } catch (e) {
      // The backend isn't running (fetch itself failed): show saved or sample listings instead.
      console.warn('Kpax backend not reachable', e);
      offline = true; out = '';
    }
    if (offline) {
      out = (await this.searchSaved(code)) ?? await this.searchSample(code);
      if (typeof out !== 'string' && this.live) out.note = 'The live search backend isn\'t running (node server/ai-search.mjs), so these are ' + (out.saved ? 'saved results.' : 'sample listings.');
    }
    if (id !== this.run) return;
    this.busy.set(false);
    if (typeof out === 'string') this.error.set(out); else this.result.set(out);
  }

  /* ---------- live: the backend searches the web with Claude ---------- */
  private async searchLive(code: string): Promise<LeadResult | string> {
    const id = this.run;
    const res = await fetch(LEADS_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, stream: true }) });
    if (!(res.headers.get('content-type') ?? '').includes('ndjson') || !res.body) {
      // Older backend: one JSON answer.
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) return data?.error || `The search failed (${res.status}). Try again.`;
      return toResult(code, data, 'live');
    }
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (value) buf += value;
      let i: number;
      while ((i = buf.indexOf('\n')) >= 0 || (done && buf.trim())) {
        const line = i >= 0 ? buf.slice(0, i) : buf;
        buf = i >= 0 ? buf.slice(i + 1) : '';
        let ev: any; try { ev = JSON.parse(line); } catch { continue; }
        if (ev.type === 'done') { reader.cancel(); return toResult(code, ev.data, 'live'); }
        if (ev.type === 'error') { reader.cancel(); return String(ev.error || 'The live search failed. Try again.'); }
        if (ev.type === 'step' && id === this.run) this.addStep(ev);
      }
      if (done) return 'The live search stopped before it finished. Try again.';
    }
  }
  private addStep(ev: any) {
    const sites: string[] = Array.isArray(ev.sites) ? ev.sites.filter((x: any) => typeof x === 'string').slice(0, 8) : [];
    const step: LeadStep = { kind: ev.kind, text: String(ev.text ?? '').slice(0, 220), sites, at: Date.now() };
    const prev = this.steps().at(-1);
    if (prev && prev.text === step.text) return;           // same step twice in a row
    this.steps.update(s => [...s, step].slice(-40));
    if (sites.length) this.sites.update(all => [...all, ...sites.filter(x => !all.includes(x))].slice(0, 24));
  }

  /**
   * Saved searches: public/leads/<CODE>.json (e.g. leads/R3N.json, leads/55401.json), written by
   * Claude in the same format as the backend's answer. A full Canadian code also finds its FSA file.
   */
  private async searchSaved(code: string): Promise<LeadResult | null> {
    const names = [...new Set([code.replace(' ', ''), code.slice(0, 3)].filter(n => /^[A-Z0-9]{3,6}$/.test(n)))];
    for (const n of names) {
      try {
        const res = await fetch(`leads/${n}.json`, { cache: 'no-cache' });
        if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) continue;
        const r = toResult(code, await res.json(), 'saved');
        if (r.cards.length) return r;
      } catch { /* not saved */ }
    }
    return null;
  }

  /* ---------- sample: Kpax's own listings, nearest first ---------- */
  private async searchSample(code: string): Promise<LeadResult | string> {
    const p = await this.locate(code);
    if (typeof p === 'string') return p;
    const cards = this.svc.all()
      .filter(l => l.status !== 'sold')
      .map(l => sampleCard(l, distanceKm(p, l)))
      .sort((a, b) => a.km! - b.km!)
      .slice(0, 30);
    return { code, place: p.name, live: false, saved: false, cards, searchedAt: new Date().toISOString(), note: '' };
  }
  private async locate(code: string): Promise<{ name: string; lat: number; lng: number } | string> {
    const out = await this.ai.askJson(`Where is this postal or ZIP code? "${code}"
Reply with JSON only, shaped {"found": boolean, "place": string, "lat": number, "lng": number}.
- place: the neighbourhood or town, and the province or state, e.g. "River Heights, Winnipeg MB". At most 60 characters.
- lat, lng: the approximate centre of the code's area, in decimal degrees. A Canadian postal code's first three characters are enough.
- Set found to false if it is not a real postal or ZIP code that you can place.`);
    if (out && typeof out === 'object') {
      if (out.found === false) return `Claude couldn't find ${code}. Check the code and try again.`;
      const lat = Number(out.lat), lng = Number(out.lng);
      if (isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng))
        return { name: typeof out.place === 'string' && out.place.trim() ? out.place.trim().slice(0, 80) : code, lat, lng };
    }
    const all = this.svc.all(), flat = (s: string) => s.replace(/\s/g, '').toUpperCase();
    const exact = all.filter(l => flat(l.postal) === flat(code));
    const near = exact.length ? exact : all.filter(l => flat(l.postal).startsWith(code.slice(0, 3)));
    if (near.length) {
      return {
        name: `${near[0].neighbourhood}, ${near[0].city} ${near[0].province}`,
        lat: near.reduce((s, l) => s + l.lat, 0) / near.length,
        lng: near.reduce((s, l) => s + l.lng, 0) / near.length,
      };
    }
    return this.ai.engine() === 'local'
      ? 'Without AI, the sample search can only place postal codes that the sample listings use (try R3N 0A1). Connect the backend for live listings anywhere.'
      : `Couldn't place ${code} right now. Try again, or try another code.`;
  }
}

/** Reads the fixed listing format (backend answer or saved file) into cards. Bad rows are dropped. */
function toResult(code: string, data: any, kind: 'live' | 'saved'): LeadResult {
  const rows: any[] = Array.isArray(data?.listings) ? data.listings : [];
  const cards = rows.map((l, i): LeadCard | null => {
    const url = typeof l?.url === 'string' && /^https:\/\//i.test(l.url) ? l.url : '';
    if (!url || typeof l.address !== 'string') return null;
    return {
      key: kind + '-' + i, address: l.address, city: String(l.city ?? ''), status: l.status === 'rent' ? 'rent' : 'sale',
      price: num(l.price), currency: l.currency === 'USD' ? 'USD' : 'CAD',
      beds: num(l.beds), baths: num(l.baths), sqft: num(l.sqft), lotSqft: num(l.lotSqft), yearBuilt: num(l.yearBuilt),
      type: String(l.type ?? 'Other'), description: String(l.description ?? ''), url, source: String(l.source || new URL(url).hostname),
    };
  }).filter((c): c is LeadCard => !!c).slice(0, 30);
  return {
    code, place: String(data?.place || code), live: true, saved: kind === 'saved', cards,
    searchedAt: String(data?.searchedAt ?? new Date().toISOString()), note: String(data?.note ?? ''),
  };
}

const num = (v: any) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : null);

/** A sample listing in Find a lead's card shape, with a plain-English description. */
function sampleCard(l: Listing, km: number): LeadCard {
  const extras = [l.garage && 'a garage', l.basement && 'a basement', /central|heat pump|ductless/i.test(l.cooling) && 'air conditioning'].filter(Boolean) as string[];
  const what = l.type === 'Lot/Land' ? 'lot' : l.type.toLowerCase();
  const parts = [
    `${l.beds ? `${l.beds}-bedroom, ` : ''}${l.baths}-bathroom ${what} with about ${l.sqft.toLocaleString('en-US')} sq ft${l.stories ? ` on ${l.stories === 1 ? 'one level' : `${l.stories} floors`}` : ''}, built in ${l.yearBuilt}.`,
    extras.length ? `It has ${listJoin(extras)}.` : '',
    l.description.split(/(?<=\.)\s/)[0] ?? '',
  ];
  return {
    key: l.id, address: l.street, city: `${l.neighbourhood}, ${l.city} ${l.province} ${l.postal}`, status: l.status === 'rent' ? 'rent' : 'sale',
    price: l.price, currency: 'CAD', beds: l.beds, baths: l.baths, sqft: l.sqft, lotSqft: l.lotSqft || null, yearBuilt: l.yearBuilt,
    type: l.type, description: parts.filter(Boolean).join(' '), url: '', source: 'Kpax sample', km, listingId: l.id,
  };
}
const listJoin = (a: string[]) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0] ?? '');
