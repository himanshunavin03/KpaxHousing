import { Component, computed, inject, signal } from '@angular/core';
import { ListingService } from './core/listing.service';
import { Header } from './components/header';
import { Hero } from './components/hero';
import { FilterBar } from './components/filter-bar';
import { MapView } from './components/map-view';
import { ListingRow } from './components/listing-row';
import { ListingDetail } from './components/listing-detail';
import { FindLead } from './components/find-lead';
import { Login } from './components/login';
import { AuthService } from './core/auth.service';

@Component({
  selector: 'app-root',
  imports: [Hero, Header, FilterBar, MapView, ListingRow, ListingDetail, FindLead, Login],
  template: `
  <kp-header />
  @if (svc.page() === 'lead') { <kp-find-lead /> } @else {
  <kp-hero />
  <kp-filter-bar />
  <div class="split" [class.listview]="view() === 'list'" [class.mapview]="view() === 'map'" [class.bigmap]="bigMap()">
    <div class="mapcol">
      <kp-map />
      <button class="expand" (click)="bigMap.set(!bigMap())">
        @if (bigMap()) { ‹ Show list } @else { Expand map › }
      </button>
    </div>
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
        <p class="note">Sample listings shown for demonstration.</p>
      </div>
      @if (svc.results().length) {
        <div class="rows">@for (l of svc.results(); track l.id) { <kp-row [listing]="l" /> }</div>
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
  }

  @if (svc.open(); as l) {
    @if (auth.user()) { <kp-detail [listing]="l" /> }
    @else { <kp-login (closed)="closeLogin()" /> }
  } @else if (auth.asking()) { <kp-login (closed)="closeLogin()" /> }
  @if (svc.toast(); as t) { <div class="toast" role="status">{{ t }}</div> }
  `,
  styles: `
  .split { display: grid; grid-template-columns: minmax(0, 65fr) minmax(0, 35fr); grid-template-areas: "list map"; height: calc(100dvh - var(--header) - var(--filters)); background: var(--soft); }
  .split.bigmap { grid-template-columns: 0 1fr; }
  .split.bigmap .listcol { visibility: hidden; padding: 0; }
  .mapcol { grid-area: map; position: relative; border-left: 1px solid var(--line); isolation: isolate; z-index: 0; }
  .listcol { grid-area: list; overflow-y: auto; padding: 24px 28px 0; }
  .expand { position: absolute; left: 50%; bottom: 22px; translate: -50% 0; z-index: 600; border: 0; border-radius: 99px; background: var(--ink); color: #fff; font-weight: 700; padding: 0 18px; height: 40px; box-shadow: var(--shadow-lg); white-space: nowrap; }
  .rows { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 22px; padding-bottom: 8px; }
  .lhead h1 { font-size: 27px; font-weight: 600; }
  .meta { display: flex; justify-content: space-between; align-items: center; margin: 6px 0 4px; color: var(--ink-2); font-size: 14px; }
  .meta select { border: 0; background: none; font-weight: 700; color: var(--blue); font-size: 14px; cursor: pointer; }
  .note { margin: 0 0 14px; font-size: 12px; color: var(--mute); } .note code { font-size: 11px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 290px), 1fr)); gap: 16px; }
  .empty { text-align: center; padding: 60px 20px; display: grid; gap: 12px; justify-items: center; } .empty p { color: var(--mute); margin: 0; }
  footer { margin: 44px -28px 0; padding: 32px 28px; background: #111827; display: grid; gap: 8px; color: rgb(255 255 255 / 70%); font-size: 13px; }
  footer b { color: #ffffff; font: 600 22px var(--serif); }
  .mtoggle { display: none; }
  .toast { position: fixed; left: 50%; bottom: 28px; translate: -50% 0; background: var(--ink); color: #fff; padding: 12px 18px; border-radius: 10px; font-weight: 600; z-index: 300; box-shadow: var(--shadow-lg); max-width: calc(100% - 32px); animation: up .2s ease-out; }
  @keyframes up { from { opacity: 0; translate: -50% 10px } }
  @media (max-width: 1100px) { .split { grid-template-columns: minmax(0, 58fr) minmax(0, 42fr); } }
  @media (max-width: 760px) {
    .split, .split.bigmap { grid-template-columns: 1fr; grid-template-areas: "list" "map"; height: auto; } .expand { display: none; }
    .split .mapcol { display: none; } .split.mapview .mapcol { display: block; height: calc(100dvh - var(--header) - var(--filters)); } .split.mapview .listcol { display: none; }
    .listcol { overflow: visible; padding: 14px 12px 0; }
    .mtoggle { display: block; position: fixed; left: 50%; bottom: 18px; translate: -50% 0; z-index: 60; } .mtoggle .btn { border-radius: 99px; box-shadow: var(--shadow-lg); padding: 0 26px; }
  }
  `,
})
export class App {
  svc = inject(ListingService);
  auth = inject(AuthService);
  closeLogin() { this.auth.asking.set(false); if (this.svc.open()) this.svc.close(); }
  view = signal<'list' | 'map'>('list');
  /** Layout D: "Expand map" switches the slim side map to full width. */
  bigMap = signal(false);
  title = computed(() => {
    const s = this.svc.filters().status, q = this.svc.filters().query.trim();
    const place = q ? q : 'Winnipeg MB';
    return s === 'rent' ? `${place} rental listings` : s === 'sold' ? `${place} recently sold homes` : `${place} real estate and homes for sale`;
  });
}
