import { Component, computed, inject, signal } from '@angular/core';
import { ListingService } from './core/listing.service';
import { Header } from './components/header';
import { FilterBar } from './components/filter-bar';
import { MapView } from './components/map-view';
import { ListingCard } from './components/listing-card';
import { ListingDetail } from './components/listing-detail';

@Component({
  selector: 'app-root',
  imports: [Header, FilterBar, MapView, ListingCard, ListingDetail],
  template: `
  <kp-header />
  <kp-filter-bar />
  <div class="split" [class.listview]="view() === 'list'" [class.mapview]="view() === 'map'">
    <div class="mapcol"><kp-map /></div>
    <div class="listcol">
      <div class="lhead">
        <h1>{{ title() }}</h1>
        <div class="meta">
          <span><b>{{ svc.results().length }}</b> {{ svc.results().length === 1 ? 'result' : 'results' }}</span>
          <label>Sort: <select [value]="svc.filters().sort" (change)="svc.patch({ sort: $any($event.target).value })">
            <option value="newest">Newest</option><option value="priceLow">Price (low to high)</option><option value="priceHigh">Price (high to low)</option>
            <option value="beds">Bedrooms</option><option value="sqft">Square feet</option><option value="lot">Lot size</option>
          </select></label>
        </div>
        <p class="note">Sample listings for the Kpax template. Connect your MLS/IDX feed in <code>core/listing-source.ts</code> for live homes.</p>
      </div>
      @if (svc.results().length) {
        <div class="grid">@for (l of svc.results(); track l.id) { <kp-card [listing]="l" /> }</div>
      } @else {
        <div class="empty">
          <h2>No matching results</h2>
          <p>Try changing your search, zooming out on the map, or removing some filters.</p>
          <button class="btn primary" (click)="svc.reset(); svc.searchAsMove.set(false)">Clear all filters</button>
        </div>
      }
      <footer>
        <b>Kpax</b>
        <span>About · Careers · Help · Advertise · Terms of use · Privacy</span>
        <small>Template built with Angular. All listings, agents and figures shown are sample data.</small>
      </footer>
    </div>
  </div>
  <div class="mtoggle"><button class="btn primary" (click)="view.set(view() === 'map' ? 'list' : 'map')">{{ view() === 'map' ? 'List' : 'Map' }}</button></div>

  @if (svc.open(); as l) { <kp-detail [listing]="l" /> }
  @if (svc.toast(); as t) { <div class="toast" role="status">{{ t }}</div> }
  `,
  styles: `
  .split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); height: calc(100dvh - var(--header) - var(--filters)); }
  .mapcol { position: relative; border-right: 1px solid var(--line); isolation: isolate; z-index: 0; }
  .listcol { overflow-y: auto; padding: 16px 20px 0; }
  .lhead h1 { font-size: 20px; font-weight: 700; }
  .meta { display: flex; justify-content: space-between; align-items: center; margin: 6px 0 4px; color: var(--ink-2); font-size: 14px; }
  .meta select { border: 0; background: none; font-weight: 700; color: var(--blue); font-size: 14px; cursor: pointer; }
  .note { margin: 0 0 14px; font-size: 12px; color: var(--mute); } .note code { font-size: 11px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 290px), 1fr)); gap: 16px; }
  .empty { text-align: center; padding: 60px 20px; display: grid; gap: 12px; justify-items: center; } .empty p { color: var(--mute); margin: 0; }
  footer { margin: 40px -20px 0; padding: 24px 20px; border-top: 1px solid var(--line); display: grid; gap: 6px; color: var(--mute); font-size: 13px; }
  footer b { color: var(--blue); font-size: 18px; }
  .mtoggle { display: none; }
  .toast { position: fixed; left: 50%; bottom: 28px; translate: -50% 0; background: var(--ink); color: #fff; padding: 12px 18px; border-radius: 10px; font-weight: 600; z-index: 300; box-shadow: var(--shadow-lg); max-width: calc(100% - 32px); animation: up .2s ease-out; }
  @keyframes up { from { opacity: 0; translate: -50% 10px } }
  @media (min-width: 1500px) { .split { grid-template-columns: minmax(0, 1fr) 920px; } }
  @media (max-width: 760px) {
    .split { grid-template-columns: 1fr; height: auto; }
    .split .mapcol { display: none; } .split.mapview .mapcol { display: block; height: calc(100dvh - var(--header) - var(--filters)); } .split.mapview .listcol { display: none; }
    .listcol { overflow: visible; padding: 14px 12px 0; }
    .mtoggle { display: block; position: fixed; left: 50%; bottom: 18px; translate: -50% 0; z-index: 60; } .mtoggle .btn { border-radius: 99px; box-shadow: var(--shadow-lg); padding: 0 26px; }
  }
  `,
})
export class App {
  svc = inject(ListingService);
  view = signal<'list' | 'map'>('list');
  title = computed(() => {
    const s = this.svc.filters().status, q = this.svc.filters().query.trim();
    const place = q ? q : 'Winnipeg MB';
    return s === 'rent' ? `${place} rental listings` : s === 'sold' ? `${place} recently sold homes` : `${place} real estate and homes for sale`;
  });
}
