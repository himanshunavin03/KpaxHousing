import { Component, ElementRef, HostListener, computed, inject, signal } from '@angular/core';
import { ListingService } from '../core/listing.service';
import { AiService } from '../core/ai.service';
import { AiPanel } from './ai-panel';
import { HOME_TYPES, HomeType, ListingStatus } from '../core/models';

type Panel = 'status' | 'price' | 'beds' | 'type' | 'more' | null;

const SALE_PRICES = [100000, 200000, 300000, 400000, 500000, 600000, 700000, 800000, 1000000, 1500000, 2000000];
const RENT_PRICES = [500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 5000];

@Component({
  selector: 'kp-filter-bar',
  imports: [AiPanel],
  template: `
  <div class="bar">
    <div class="search">
      <input #q type="search" [value]="f().query" placeholder="Address, neighbourhood, city, postal code" aria-label="Search location"
        (input)="term.set(q.value); open.set(null)" (keydown.enter)="commit(q.value)" (keydown.escape)="term.set('')" (blur)="blurSoon()" autocomplete="off">
      <button class="go" aria-label="Search" (click)="commit(q.value)">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
      </button>
      @if (sugg().length) {
        <ul class="sugg" role="listbox">
          @for (s of sugg(); track s.kind + s.label) {
            <li role="option" (mousedown)="$event.preventDefault(); pick(s)">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg>
              <span>{{ s.label }}</span><small>{{ s.kind }}</small>
            </li>
          }
        </ul>
      }
    </div>

    <div class="pill-wrap">
      <button class="pill" [class.set]="true" [attr.aria-expanded]="open() === 'status'" (click)="toggle('status')">
        <i class="dot" [class]="f().status"></i>{{ statusLabel() }} <span class="car">▾</span></button>
      @if (open() === 'status') {
        <div class="pop narrow">
          @for (s of statuses; track s.v) {
            <label class="radio"><input type="radio" name="st" [checked]="f().status === s.v" (change)="setStatus(s.v)"><i class="dot" [class]="s.v"></i>{{ s.l }}</label>
          }
          <button class="btn primary block" (click)="open.set(null)">Apply</button>
        </div>
      }
    </div>

    <div class="pill-wrap">
      <button class="pill" [class.set]="f().minPrice != null || f().maxPrice != null" (click)="toggle('price')">{{ priceLabel() }} <span class="car">▾</span></button>
      @if (open() === 'price') {
        <div class="pop">
          <h4>{{ f().status === 'rent' ? 'Monthly rent' : 'Price range' }}</h4>
          <div class="two">
            <label class="field">Minimum<select (change)="setNum('minPrice', $any($event.target).value)">
              <option value="" [selected]="f().minPrice == null">No min</option>
              @for (p of prices(); track p) { <option [value]="p" [selected]="f().minPrice === p">{{ money(p) }}</option> }
            </select></label>
            <span class="dash">–</span>
            <label class="field">Maximum<select (change)="setNum('maxPrice', $any($event.target).value)">
              <option value="" [selected]="f().maxPrice == null">No max</option>
              @for (p of prices(); track p) { <option [value]="p" [selected]="f().maxPrice === p">{{ money(p) }}</option> }
            </select></label>
          </div>
          <button class="btn primary block" (click)="open.set(null)">Apply</button>
        </div>
      }
    </div>

    <div class="pill-wrap">
      <button class="pill" [class.set]="f().beds || f().baths" (click)="toggle('beds')">{{ bedsLabel() }} <span class="car">▾</span></button>
      @if (open() === 'beds') {
        <div class="pop">
          <h4>Number of bedrooms</h4>
          <div class="seg">
            @for (b of [0,1,2,3,4,5]; track b) {
              <button [class.on]="f().beds === b" (click)="svc.patch({ beds: b })">{{ b === 0 ? 'Any' : b + (f().bedsExact ? '' : '+') }}</button>
            }
          </div>
          <label class="chk"><input type="checkbox" [checked]="f().bedsExact" (change)="svc.patch({ bedsExact: !f().bedsExact })">Use exact match</label>
          <h4>Number of bathrooms</h4>
          <div class="seg">
            @for (b of [0,1,1.5,2,3,4]; track b) {
              <button [class.on]="f().baths === b" (click)="svc.patch({ baths: b })">{{ b === 0 ? 'Any' : b + '+' }}</button>
            }
          </div>
          <button class="btn primary block" (click)="open.set(null)">Apply</button>
        </div>
      }
    </div>

    <div class="pill-wrap">
      <button class="pill" [class.set]="f().types.length" (click)="toggle('type')">Home type{{ f().types.length ? ' (' + f().types.length + ')' : '' }} <span class="car">▾</span></button>
      @if (open() === 'type') {
        <div class="pop">
          <div class="row"><h4>Home type</h4>
            <button class="btn ghost sm" (click)="svc.patch({ types: f().types.length ? [] : types.slice() })">{{ f().types.length ? 'Deselect all' : 'Select all' }}</button></div>
          <div class="grid2">
            @for (t of types; track t) {
              <label class="chk"><input type="checkbox" [checked]="f().types.includes(t)" (change)="toggleType(t)">{{ typeLabel(t) }}</label>
            }
          </div>
          <button class="btn primary block" (click)="open.set(null)">Apply</button>
        </div>
      }
    </div>

    <div class="pill-wrap">
      <button class="pill" [class.set]="svc.moreCount()" (click)="toggle('more')">More{{ svc.moreCount() ? ' (' + svc.moreCount() + ')' : '' }} <span class="car">▾</span></button>
      @if (open() === 'more') {
        <div class="pop wide">
          <div class="scroll">
            <label class="field">Max HOA / condo fee
              <select (change)="setNum('maxHoa', $any($event.target).value)">
                <option value="" [selected]="f().maxHoa == null">Any</option>
                @for (h of [0, 100, 200, 300, 400, 500, 750, 1000]; track h) { <option [value]="h" [selected]="f().maxHoa === h">{{ h === 0 ? 'No HOA fee' : money(h) + '/month' }}</option> }
              </select></label>
            <h4>Square feet</h4>
            <div class="two">
              <label class="field">Min<select (change)="setNum('minSqft', $any($event.target).value)"><option value="">No min</option>
                @for (v of sqft; track v) { <option [value]="v" [selected]="f().minSqft === v">{{ v.toLocaleString() }}</option> }</select></label>
              <span class="dash">–</span>
              <label class="field">Max<select (change)="setNum('maxSqft', $any($event.target).value)"><option value="">No max</option>
                @for (v of sqft; track v) { <option [value]="v" [selected]="f().maxSqft === v">{{ v.toLocaleString() }}</option> }</select></label>
            </div>
            <label class="field">Lot size (min)
              <select (change)="setNum('minLot', $any($event.target).value)"><option value="">No min</option>
                @for (v of lots; track v) { <option [value]="v" [selected]="f().minLot === v">{{ v.toLocaleString() }} sq ft</option> }</select></label>
            <h4>Year built</h4>
            <div class="two">
              <label class="field">Min<input type="number" inputmode="numeric" placeholder="No min" [value]="f().minYear ?? ''" (change)="setNum('minYear', $any($event.target).value)"></label>
              <span class="dash">–</span>
              <label class="field">Max<input type="number" inputmode="numeric" placeholder="No max" [value]="f().maxYear ?? ''" (change)="setNum('maxYear', $any($event.target).value)"></label>
            </div>
            <label class="field">Days on Kpax
              <select (change)="setNum('maxDays', $any($event.target).value)"><option value="">Any</option>
                @for (d of [1, 7, 14, 30, 90]; track d) { <option [value]="d" [selected]="f().maxDays === d">{{ d === 1 ? '1 day' : d + ' days' }}</option> }</select></label>
            <label class="field">Keywords<input type="text" placeholder="Garage, pool, fireplace…" [value]="f().keywords" (input)="svc.patch({ keywords: $any($event.target).value })"></label>
            <h4>Must have</h4>
            <div class="grid2">
              <label class="chk"><input type="checkbox" [checked]="f().garage" (change)="svc.patch({ garage: !f().garage })">Garage</label>
              <label class="chk"><input type="checkbox" [checked]="f().basement" (change)="svc.patch({ basement: !f().basement })">Basement</label>
              <label class="chk"><input type="checkbox" [checked]="f().ac" (change)="svc.patch({ ac: !f().ac })">Air conditioning</label>
              <label class="chk"><input type="checkbox" [checked]="f().singleStory" (change)="svc.patch({ singleStory: !f().singleStory })">Single-storey only</label>
            </div>
            <h4>Tours</h4>
            <div class="grid2">
              <label class="chk"><input type="checkbox" [checked]="f().openHouse" (change)="svc.patch({ openHouse: !f().openHouse })">Must have open house</label>
              <label class="chk"><input type="checkbox" [checked]="f().tour3d" (change)="svc.patch({ tour3d: !f().tour3d })">Must have 3D tour</label>
            </div>
          </div>
          <div class="foot">
            <button class="btn ghost" (click)="resetMore()">Reset all filters</button>
            <button class="btn primary" (click)="open.set(null)">Apply</button>
          </div>
        </div>
      }
    </div>

    <button class="ai" [class.on]="aiOpen()" (click)="aiOpen.set(!aiOpen())" [attr.aria-expanded]="aiOpen()">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9zM19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9zM5 15l.7 1.8 1.8.7-1.8.7L5 20l-.7-1.8-1.8-.7 1.8-.7z"/></svg>
      AI search</button>
    <button class="btn primary save" (click)="svc.notify('Search saved. You’ll get alerts for new matches (demo).')">Save search</button>
  </div>
  @if (aiOpen()) { <kp-ai-panel (closed)="aiOpen.set(false)" [seed]="aiSeed()" /> }
  `,
  styles: `
  :host { display: block; background: #fff; border-bottom: 1px solid var(--line); position: sticky; top: var(--header); z-index: 30; }
  .bar { display: flex; gap: 8px; align-items: center; padding: 10px 20px; height: var(--filters); }
  .search { position: relative; flex: 0 1 380px; display: flex; }
  .search input { width: 100%; height: 44px; border: 1px solid var(--line-2); border-radius: 8px; padding: 0 46px 0 14px; font-size: 16px; background: #fff; }
  .search input:focus { outline: none; border-color: var(--blue); box-shadow: 0 0 0 3px rgb(24 73 214 / 18%); }
  .go { position: absolute; right: 4px; top: 4px; width: 36px; height: 36px; border: 0; background: none; color: var(--blue); border-radius: 6px; display: grid; place-items: center; }
  .sugg { position: absolute; top: 48px; left: 0; right: 0; list-style: none; margin: 0; padding: 6px; background: #fff; border-radius: 10px; box-shadow: var(--shadow-lg); z-index: 5; }
  .sugg li { display: flex; gap: 10px; align-items: center; padding: 10px; border-radius: 8px; cursor: pointer; color: var(--ink-2); }
  .sugg li:hover { background: var(--soft); } .sugg span { flex: 1; color: var(--ink); } .sugg small { color: var(--mute); }
  .pill-wrap { position: relative; flex: none; }
  .pill { height: 44px; border: 1px solid var(--line-2); border-radius: 8px; background: #fff; padding: 0 12px; font-weight: 600; display: flex; align-items: center; gap: 6px; white-space: nowrap; }
  .pill:hover { border-color: var(--ink-2); }
  .pill.set { border-color: var(--blue); color: var(--blue); background: var(--blue-lt); }
  .car { font-size: 11px; opacity: .7; }
  .dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; flex: none; }
  .dot.sale { background: var(--red); } .dot.rent { background: #6d3fd0; } .dot.sold { background: #e2a100; }
  .pop { position: absolute; top: 52px; left: 0; width: 360px; background: #fff; border-radius: 12px; box-shadow: var(--shadow-lg); padding: 18px; display: grid; gap: 14px; z-index: 10; border: 1px solid var(--line); }
  .pop.narrow { width: 240px; } .pop.wide { width: 440px; padding: 0; gap: 0; left: auto; right: 0; }
  .pop h4 { font-size: 15px; } .pop .row { display: flex; justify-content: space-between; align-items: center; }
  .scroll { max-height: min(62vh, 560px); overflow: auto; padding: 18px; display: grid; gap: 14px; }
  .foot { display: flex; justify-content: space-between; padding: 12px 18px; border-top: 1px solid var(--line); }
  .two { display: grid; grid-template-columns: 1fr auto 1fr; align-items: end; gap: 8px; } .dash { padding-bottom: 12px; color: var(--mute); }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 12px; }
  .seg { display: flex; border: 1px solid var(--line-2); border-radius: 8px; overflow: hidden; }
  .seg button { flex: 1; height: 42px; border: 0; border-right: 1px solid var(--line-2); background: #fff; font-weight: 600; }
  .seg button:last-child { border-right: 0; } .seg button.on { background: var(--blue-lt); color: var(--blue); box-shadow: inset 0 0 0 2px var(--blue); }
  .radio { display: flex; align-items: center; gap: 10px; min-height: 40px; cursor: pointer; font-weight: 500; } .radio input { accent-color: var(--blue); width: 18px; height: 18px; }
  .save { flex: none; }
  .ai { margin-left: auto; flex: none; height: 44px; border-radius: 8px; border: 0; padding: 0 16px; font-weight: 700; color: #fff; display: flex; gap: 8px; align-items: center;
    background: linear-gradient(120deg, #5b2be0, #1849d6 55%, #0aa3c2); box-shadow: 0 2px 10px rgb(91 43 224 / 30%); white-space: nowrap; }
  .ai:hover { filter: brightness(1.08); } .ai.on { box-shadow: 0 0 0 3px rgb(91 43 224 / 25%); }
  @media (max-width: 1180px) { .save { display: none; } }
  @media (max-width: 760px) {
    .bar { overflow-x: auto; padding: 10px 12px; scrollbar-width: none; } .search { flex: 0 0 74vw; }
    .pop, .pop.narrow, .pop.wide { position: fixed; left: 8px; right: 8px; top: 132px; width: auto; }
  }
  `,
})
export class FilterBar {
  svc = inject(ListingService);
  ai = inject(AiService);
  aiOpen = signal(false);
  aiSeed = signal('');
  private host = inject(ElementRef<HTMLElement>);
  f = this.svc.filters;
  open = signal<Panel>(null);
  term = signal('');
  sugg = computed(() => this.svc.suggest(this.term()));
  types = HOME_TYPES;
  sqft = [500, 750, 1000, 1250, 1500, 1750, 2000, 2500, 3000, 4000, 5000];
  lots = [2000, 4000, 5000, 7500, 10890, 21780, 43560];
  statuses: { v: ListingStatus; l: string }[] = [{ v: 'sale', l: 'For sale' }, { v: 'rent', l: 'For rent' }, { v: 'sold', l: 'Sold' }];
  prices = computed(() => (this.f().status === 'rent' ? RENT_PRICES : SALE_PRICES));

  statusLabel = computed(() => this.statuses.find(s => s.v === this.f().status)!.l);
  priceLabel = computed(() => {
    const { minPrice: a, maxPrice: b } = this.f();
    if (a == null && b == null) return 'Price';
    const s = (n: number) => (n >= 1e6 ? '$' + n / 1e6 + 'M' : n >= 1000 ? '$' + n / 1000 + 'K' : '$' + n);
    if (a != null && b != null) return `${s(a)}–${s(b)}`;
    return a != null ? `${s(a)}+` : `Up to ${s(b!)}`;
  });
  bedsLabel = computed(() => {
    const { beds, baths, bedsExact } = this.f();
    if (!beds && !baths) return 'Beds & baths';
    return [beds ? `${beds}${bedsExact ? '' : '+'} bd` : '', baths ? `${baths}+ ba` : ''].filter(Boolean).join(', ');
  });

  money = (n: number) => '$' + n.toLocaleString('en-US');
  typeLabel = (t: HomeType) => ({ House: 'Houses', Townhouse: 'Townhomes', 'Multi-family': 'Multi-family', Condo: 'Condos/co-ops', 'Lot/Land': 'Lots/land', Apartment: 'Apartments', Manufactured: 'Manufactured' })[t];

  toggle(p: Panel) { this.open.set(this.open() === p ? null : p); this.term.set(''); }
  setStatus(s: ListingStatus) {
    if (s !== this.f().status) this.svc.patch({ status: s, minPrice: null, maxPrice: null });
  }
  setNum(key: 'minPrice' | 'maxPrice' | 'maxHoa' | 'minSqft' | 'maxSqft' | 'minLot' | 'minYear' | 'maxYear' | 'maxDays', v: string) {
    this.svc.patch({ [key]: v === '' || v == null ? null : +v } as any);
  }
  toggleType(t: HomeType) {
    const cur = this.f().types;
    this.svc.patch({ types: cur.includes(t) ? cur.filter(x => x !== t) : [...cur, t] });
  }
  resetMore() {
    this.svc.patch({ maxHoa: null, minSqft: null, maxSqft: null, minLot: null, minYear: null, maxYear: null, maxDays: null, keywords: '', garage: false, basement: false, ac: false, openHouse: false, tour3d: false, singleStory: false });
  }
  commit(v: string) {
    this.term.set('');
    // a sentence ("3 bed house under 500k with garage") goes to AI search
    if (v.trim().split(/\s+/).length >= 4) { this.aiSeed.set(v.trim()); this.aiOpen.set(true); this.ai.run(v); return; }
    this.svc.patch({ query: v });
  }
  pick(s: { value: string; id?: string }) {
    this.term.set('');
    if (s.id) { this.svc.patch({ query: '' }); this.svc.openListing(s.id); return; }
    this.svc.patch({ query: s.value });
  }
  blurSoon() { setTimeout(() => this.term.set(''), 150); }

  @HostListener('document:click', ['$event'])
  outside(e: MouseEvent) { if (this.open() && !(e.target as HTMLElement).closest?.('.pill-wrap')) this.open.set(null); }
  @HostListener('document:keydown.escape') esc() { this.open.set(null); }
}
