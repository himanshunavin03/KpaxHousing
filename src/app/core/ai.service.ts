import { Injectable, inject, signal } from '@angular/core';
import { ListingService } from './listing.service';
import { DEFAULT_FILTERS, Filters, HOME_TYPES, HomeType } from './models';

/**
 * AI SEARCH + VOICE
 *
 * Turns a spoken or typed request ("3 bedroom house under 600k in River Heights with a garage")
 * into Kpax filters. Three engines, tried in order:
 *  1. 'claude' – Claude's built-in AI when the page runs as a claude.ai artifact.
 *  2. 'api'    – your own backend at AI_ENDPOINT. It receives { query, prompt } and must return
 *                { filters, reply } JSON. Call the Claude API (or any LLM) from there, never from
 *                the browser, so your API key stays secret. See README.
 *  3. 'local'  – a built-in rule-based parser (no AI). Used when nothing else is set up.
 *
 * Voice: Claude dictation / voice inside claude.ai, otherwise the browser's Web Speech API
 * (Chrome, Edge and Safari) for listening and speechSynthesis for speaking.
 */
export const AI_ENDPOINT = 'http://localhost:8787/api/ai-search'; // '' = no backend

type Engine = 'claude' | 'api' | 'local';
type FilterPatch = Partial<Filters>;
export interface AiResult { reply: string; chips: string[]; count: number; engine: Engine; }

@Injectable({ providedIn: 'root' })
export class AiService {
  private svc = inject(ListingService);
  private sample: any = null;
  private dict: any = null;
  private tts: any = null;
  private rec: any = null;
  private inArtifact = typeof (window as any).claude?.use === 'function';

  readonly engine = signal<Engine>(AI_ENDPOINT ? 'api' : 'local');
  readonly micReady = signal(false);
  readonly voiceReady = signal(false);
  readonly listening = signal(false);
  readonly speaking = signal(false);
  readonly partial = signal('');
  readonly busy = signal(false);
  readonly result = signal<AiResult | null>(null);
  readonly speakReplies = signal(true);
  private before: Filters | null = null;
  private heard = '';
  private onHeard: ((text: string) => void) | null = null;

  constructor() {
    const c = (window as any).claude;
    if (this.inArtifact) {
      c.use('sample').then((s: any) => { if (s) { this.sample = s; this.engine.set('claude'); } }).catch(() => {});
      c.use('dictation').then((d: any) => {
        if (!d) return;
        this.dict = d; this.micReady.set(true);
        d.onPartial(({ text }: any) => this.partial.set(this.heard + text));
        d.onFinal(({ text }: any) => { this.heard = (this.heard + ' ' + text).trim(); this.partial.set(this.heard); });
        d.onState(({ state }: any) => { const on = state === 'listening'; if (this.listening() && !on) this.finishListening(); this.listening.set(on); });
      }).catch(() => {});
      c.use('tts').then((t: any) => {
        if (!t) return;
        this.tts = t; this.voiceReady.set(true);
        t.onState(({ state }: any) => this.speaking.set(state === 'speaking'));
      }).catch(() => {});
    } else {
      const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SR) {
        const r = (this.rec = new SR());
        r.lang = 'en-CA'; r.interimResults = true; r.continuous = false;
        r.onresult = (e: any) => {
          let txt = '';
          for (let i = 0; i < e.results.length; i++) txt += e.results[i][0].transcript;
          this.heard = txt.trim(); this.partial.set(this.heard);
        };
        r.onend = () => { this.listening.set(false); this.finishListening(); };
        r.onerror = () => { this.listening.set(false); };
        this.micReady.set(true);
      }
      if ('speechSynthesis' in window) this.voiceReady.set(true);
    }
  }

  /* ---------- voice ---------- */
  /** Call straight from a click: starts listening, then runs the search with what was heard. */
  listen(onHeard: (text: string) => void) {
    if (this.listening()) { this.stopListening(); return; }
    this.stopSpeaking();
    this.heard = ''; this.partial.set(''); this.onHeard = onHeard;
    if (this.dict) {
      this.dict.start().catch((e: any) => {
        this.listening.set(false);
        if (e?.code === 'not_granted') { this.micReady.set(false); this.svc.notify('Microphone access was turned off. You can still type.'); }
      });
      this.listening.set(true);
    } else if (this.rec) {
      try { this.rec.start(); this.listening.set(true); } catch { /* already running */ }
    }
  }
  stopListening() {
    if (this.dict) this.dict.stop().catch(() => {});
    else this.rec?.stop();
  }
  private finishListening() {
    const text = this.heard.trim();
    const cb = this.onHeard; this.onHeard = null;
    if (text && cb) cb(text);
  }
  speak(text: string) {
    if (!this.speakReplies() || !text) return;
    if (this.tts) { this.tts.speak(text).catch(() => {}); return; }
    if ('speechSynthesis' in window) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text); u.lang = 'en-CA';
      u.onstart = () => this.speaking.set(true); u.onend = () => this.speaking.set(false);
      speechSynthesis.speak(u);
    }
  }
  stopSpeaking() {
    if (this.tts) { try { this.tts.stop(); } catch { /* idle */ } }
    else if ('speechSynthesis' in window) speechSynthesis.cancel();
    this.speaking.set(false);
  }

  /* ---------- search ---------- */
  async run(text: string) {
    const q = text.trim();
    if (!q || this.busy()) return;
    this.busy.set(true);
    this.before = this.svc.filters();
    let patch: FilterPatch | null = null, reply = '', engine = this.engine();
    try {
      if (engine === 'claude') ({ patch, reply } = await this.askClaude(q));
      else if (engine === 'api') ({ patch, reply } = await this.askApi(q));
    } catch (e) {
      console.warn('AI search fell back to the local parser', e);
      patch = null;
    }
    if (!patch) { engine = 'local'; patch = parseLocal(q, this.hoods()); reply = ''; }
    this.svc.filters.set({ ...DEFAULT_FILTERS, ...patch });
    this.svc.searchAsMove.set(false);
    this.svc.fitTick.update(n => n + 1);
    const count = this.svc.results().length;
    const chips = describe(this.svc.filters());
    const lead = reply || sentence(this.svc.filters());
    const tail = count ? ` I found ${count} ${count === 1 ? 'home' : 'homes'}.` : ' Nothing matches yet. Try widening the price or area.';
    const full = lead.replace(/\s*$/, '') + tail;
    this.result.set({ reply: full, chips, count, engine });
    this.busy.set(false);
    this.speak(full);
  }

  undo() {
    if (this.before) this.svc.filters.set(this.before);
    this.before = null; this.result.set(null); this.stopSpeaking();
  }

  /** Sends a prompt that asks for a JSON reply to the active AI engine. Null on the local engine or on failure. */
  async askJson(prompt: string): Promise<any | null> {
    try {
      if (this.engine() === 'claude') return await this.sample.json(prompt, { modelTier: 'quick' });
      if (this.engine() === 'api') {
        const res = await fetch(AI_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt }) });
        return res.ok ? await res.json() : null;
      }
    } catch (e) { console.warn('AI request failed', e); }
    return null;
  }

  private hoods() { return [...new Set(this.svc.all().map(l => l.neighbourhood))]; }

  private prompt(q: string) {
    return `You turn a home-search request into filters for Kpax, a real estate website for Winnipeg, Manitoba (prices in CAD).
Reply with JSON only, shaped {"filters": {...}, "reply": "..."}.
"reply" is one short, friendly sentence (max 22 words) saying what you are searching for. Do not mention numbers of results.
Allowed "filters" keys (omit any the request does not mention):
- query: one neighbourhood from this list, or "": ${this.hoods().join(', ')}
- status: "sale" | "rent" | "sold"  (default "sale")
- minPrice, maxPrice: numbers. For rent these are monthly rent.
- beds: integer 0-5 (minimum), bedsExact: boolean
- baths: one of 0, 1, 1.5, 2, 3, 4 (minimum)
- types: array from ${JSON.stringify(HOME_TYPES)}
- maxHoa, minSqft, maxSqft, minLot (sq ft), minYear, maxYear, maxDays: numbers
- keywords: short string of must-have words, e.g. "fireplace"
- garage, basement, ac, openHouse, tour3d, singleStory: booleans (true only when asked)
- sort: "newest" | "priceLow" | "priceHigh" | "sqft" | "beds" | "lot"
Interpret "600k" as 600000 and "1.2m" as 1200000. "Cheap" or "affordable" means sort priceLow. "Family home" means at least 3 beds.
Request: """${q.replace(/"""/g, '"')}"""`;
  }

  private async askClaude(q: string) {
    const out = await this.sample.json(this.prompt(q), { modelTier: 'quick' });
    return { patch: clean(out?.filters, this.hoods()), reply: typeof out?.reply === 'string' ? out.reply.slice(0, 200) : '' };
  }
  private async askApi(q: string) {
    const res = await fetch(AI_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: q, prompt: this.prompt(q) }) });
    if (!res.ok) throw new Error('AI endpoint ' + res.status);
    const out = await res.json();
    return { patch: clean(out?.filters, this.hoods()), reply: typeof out?.reply === 'string' ? out.reply.slice(0, 200) : '' };
  }
}

/* ---------- validation: only known keys and types reach the filters ---------- */
function clean(raw: any, hoods: string[]): FilterPatch | null {
  if (!raw || typeof raw !== 'object') return null;
  const p: any = {};
  const num = (v: any) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : undefined);
  const bool = (v: any) => (typeof v === 'boolean' ? v : undefined);
  if (typeof raw.query === 'string') { const h = hoods.find(x => x.toLowerCase() === raw.query.toLowerCase()); if (h) p.query = h; }
  if (['sale', 'rent', 'sold'].includes(raw.status)) p.status = raw.status;
  for (const k of ['minPrice', 'maxPrice', 'maxHoa', 'minSqft', 'maxSqft', 'minLot', 'minYear', 'maxYear', 'maxDays']) { const v = num(raw[k]); if (v !== undefined) p[k] = v; }
  const beds = num(raw.beds); if (beds !== undefined) p.beds = Math.min(5, Math.round(beds));
  const baths = num(raw.baths); if (baths !== undefined) p.baths = [0, 1, 1.5, 2, 3, 4].reduce((a, b) => (Math.abs(b - baths) < Math.abs(a - baths) ? b : a), 0);
  if (Array.isArray(raw.types)) p.types = raw.types.filter((t: any) => HOME_TYPES.includes(t));
  if (typeof raw.keywords === 'string') p.keywords = raw.keywords.slice(0, 60);
  for (const k of ['bedsExact', 'garage', 'basement', 'ac', 'openHouse', 'tour3d', 'singleStory']) { const v = bool(raw[k]); if (v !== undefined) p[k] = v; }
  if (['newest', 'priceLow', 'priceHigh', 'sqft', 'beds', 'lot'].includes(raw.sort)) p.sort = raw.sort;
  return p;
}

/* ---------- local parser (no AI) ---------- */
const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, single: 1 };
function money(n: string, unit: string | undefined, rent: boolean) {
  let v = parseFloat(n.replace(/,/g, ''));
  const u = (unit || '').toLowerCase();
  if (u.startsWith('k') || u.startsWith('thousand')) v *= 1e3;
  else if (u.startsWith('m')) v *= 1e6;
  else if (!rent && v < 5000) v *= 1e3; // "under 600" → $600K when buying
  return Math.round(v);
}
export function parseLocal(text: string, hoods: string[]): FilterPatch {
  const t = ' ' + text.toLowerCase().replace(/[–—]/g, '-') + ' ';
  const p: FilterPatch = {};
  const rent = /\b(rent|rental|lease|renting)\b/.test(t);
  p.status = rent ? 'rent' : /\b(sold|recently sold)\b/.test(t) ? 'sold' : 'sale';
  const M = String.raw`\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m|thousand|million)?\b`;
  let m = t.match(new RegExp(String.raw`between\s+${M}\s+(?:and|to|-)\s+${M}`));
  if (m) { p.minPrice = money(m[1], m[2] || m[4], rent); p.maxPrice = money(m[3], m[4], rent); }
  else {
    m = t.match(new RegExp(String.raw`(?:under|below|less than|max(?:imum)?|up to|no more than|budget(?: of| is)?|within)\s+${M}`));
    if (m) p.maxPrice = money(m[1], m[2], rent);
    m = t.match(new RegExp(String.raw`(?:over|above|more than|at least|min(?:imum)?|from|starting at)\s+${M}(?!\s*(?:sq|square|bed|bath))`));
    if (m) p.minPrice = money(m[1], m[2], rent);
  }
  m = t.match(/\b(\d|one|two|three|four|five)\s*\+?\s*-?\s*(?:bed|beds|bedroom|bedrooms|bd|br)\b/);
  if (m) { p.beds = WORDS[m[1]] ?? +m[1]; if (/\bexactly\b/.test(t)) p.bedsExact = true; }
  else if (/\bfamily\b/.test(t)) p.beds = 3;
  m = t.match(/\b(\d(?:\.5)?|one|two|three|four)\s*\+?\s*-?\s*(?:bath|baths|bathroom|bathrooms|ba)\b/);
  if (m) { const b = WORDS[m[1]] ?? +m[1]; p.baths = [0, 1, 1.5, 2, 3, 4].reduce((a, x) => (x <= b ? x : a), 0); }
  const types: HomeType[] = [];
  if (/\b(house|houses|detached|bungalow)\b/.test(t)) types.push('House');
  if (/\b(townhouse|townhome|town house|townhomes)\b/.test(t)) types.push('Townhouse');
  if (/\b(condo|condos|condominium)\b/.test(t)) types.push('Condo');
  if (/\b(apartment|apartments|apt|flat)\b/.test(t)) types.push('Apartment');
  if (/\b(duplex|multi-?family|triplex|fourplex|investment)\b/.test(t)) types.push('Multi-family');
  if (/\b(land|lot for|vacant lot)\b/.test(t)) types.push('Lot/Land');
  if (/\b(manufactured|mobile home)\b/.test(t)) types.push('Manufactured');
  if (types.length) p.types = types;
  const hood = hoods.find(h => t.includes(h.toLowerCase()) || t.includes(h.toLowerCase().replace('st. ', 'st ')));
  if (hood) p.query = hood;
  m = t.match(/(\d[\d,]*)\s*\+?\s*(?:sq\.?\s*ft|sqft|square feet|sf)\b/);
  if (m) p.minSqft = +m[1].replace(/,/g, '');
  if (/\bgarage\b/.test(t)) p.garage = true;
  if (/\bbasement\b/.test(t)) p.basement = true;
  if (/\b(a\/c|ac|air condition\w*|central air)\b/.test(t)) p.ac = true;
  if (/\bopen house\b/.test(t)) p.openHouse = true;
  if (/\b(3d|virtual tour|3-d)\b/.test(t)) p.tour3d = true;
  if (/\b(single[- ]stor(?:e)?y|one[- ]stor(?:e)?y|bungalow|no stairs)\b/.test(t)) p.singleStory = true;
  if (/\b(new|newer|modern|recent build)\b/.test(t)) p.minYear = 2010;
  if (/\b(big|large) (yard|lot)\b/.test(t)) p.minLot = 5000;
  if (/\b(cheap|cheapest|affordable|lowest price)\b/.test(t)) p.sort = 'priceLow';
  else if (/\b(biggest|largest|most space)\b/.test(t)) p.sort = 'sqft';
  const kw = ['fireplace', 'balcony', 'deck', 'solar', 'pool', 'view', 'views', 'office', 'pantry', 'patio', 'pet', 'pets', 'laundry', 'trails', 'park'].filter(k => new RegExp(`\\b${k}\\b`).test(t));
  if (kw.length) p.keywords = kw.join(' ').replace(/\bpets\b/, 'pet').replace(/\bviews\b/, 'view');
  return p;
}

/** Human-readable chips for the active filters. */
export function describe(f: Filters): string[] {
  const out: string[] = [];
  const $ = (n: number) => (n >= 1e6 ? `$${+(n / 1e6).toFixed(2)}M` : n >= 1000 ? `$${Math.round(n / 1000)}K` : `$${n}`);
  out.push(f.status === 'rent' ? 'for rent' : f.status === 'sold' ? 'recently sold' : 'for sale');
  if (f.types.length) out.push(f.types.map(t => t.toLowerCase()).join(' or '));
  if (f.beds) out.push(`${f.beds}${f.bedsExact ? '' : '+'} beds`);
  if (f.baths) out.push(`${f.baths}+ baths`);
  if (f.minPrice != null && f.maxPrice != null) out.push(`${$(f.minPrice)}–${$(f.maxPrice)}`);
  else if (f.maxPrice != null) out.push(`under ${$(f.maxPrice)}${f.status === 'rent' ? '/mo' : ''}`);
  else if (f.minPrice != null) out.push(`over ${$(f.minPrice)}`);
  if (f.query) out.push(`in ${f.query}`);
  if (f.minSqft) out.push(`${f.minSqft.toLocaleString()}+ sq ft`);
  if (f.minLot) out.push(`lot ${f.minLot.toLocaleString()}+ sq ft`);
  if (f.minYear) out.push(`built ${f.minYear}+`);
  if (f.garage) out.push('garage'); if (f.basement) out.push('basement'); if (f.ac) out.push('A/C');
  if (f.singleStory) out.push('single-storey'); if (f.openHouse) out.push('open house'); if (f.tour3d) out.push('3D tour');
  if (f.keywords) out.push(`“${f.keywords}”`);
  if (f.sort === 'priceLow') out.push('cheapest first'); if (f.sort === 'sqft') out.push('biggest first');
  return out;
}

/** A friendly sentence for the local parser's answer. */
function sentence(f: Filters): string {
  const plural: Record<string, string> = { House: 'houses', Townhouse: 'townhouses', Condo: 'condos', Apartment: 'apartments', 'Multi-family': 'multi-family homes', 'Lot/Land': 'lots', Manufactured: 'manufactured homes' };
  const noun = f.types.length ? f.types.map(t => plural[t]).join(' and ') : 'homes';
  const $ = (n: number) => (n >= 1e6 ? `$${+(n / 1e6).toFixed(2)}M` : n >= 1000 ? `$${Math.round(n / 1000)}K` : `$${n}`);
  const bits = [`Looking for ${noun} ${f.status === 'rent' ? 'for rent' : f.status === 'sold' ? 'that recently sold' : 'for sale'}`];
  if (f.query) bits.push(`in ${f.query}`);
  if (f.beds || f.baths) bits.push(`with ${[f.beds ? `${f.beds}${f.bedsExact ? '' : '+'} beds` : '', f.baths ? `${f.baths}+ baths` : ''].filter(Boolean).join(' and ')}`);
  const per = f.status === 'rent' ? ' a month' : '';
  if (f.minPrice != null && f.maxPrice != null) bits.push(`between ${$(f.minPrice)} and ${$(f.maxPrice)}${per}`);
  else if (f.maxPrice != null) bits.push(`under ${$(f.maxPrice)}${per}`);
  else if (f.minPrice != null) bits.push(`over ${$(f.minPrice)}${per}`);
  const must = [f.garage && 'a garage', f.basement && 'a basement', f.ac && 'A/C', f.singleStory && 'one storey', f.openHouse && 'an open house', f.tour3d && 'a 3D tour', f.keywords && `“${f.keywords}”`].filter(Boolean) as string[];
  if (must.length) bits.push(`with ${must.length > 1 ? must.slice(0, -1).join(', ') + ' and ' + must.at(-1) : must[0]}`);
  return bits.join(' ') + '.';
}
