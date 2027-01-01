import { Component, HostListener, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ListingService, fmtPrice } from '../core/listing.service';
import { PhotoService } from '../core/photo.service';
import { Listing } from '../core/models';
import { ListingCard } from './listing-card';
import { TourTab, TourViewer } from './tour-viewer';
import { PriceForecast } from './price-forecast';
import { CrimeIndex } from './crime-index';
import { crimeFor, crimeLevel } from '../core/crime';
import { expectedRate } from '../core/forecast';

@Component({
  selector: 'kp-detail',
  imports: [DecimalPipe, ListingCard, TourViewer, PriceForecast, CrimeIndex],
  template: `
  @let l = listing();
  <div class="scrim" (click)="svc.close()"></div>
  <section class="sheet" role="dialog" aria-modal="true" [attr.aria-label]="l.street">
    <div class="topbar">
      <button class="back" (click)="svc.close()">‹ Back to search</button>
      <div class="acts">
        <button class="btn sm" [class.saved]="svc.isSaved(l.id)" (click)="svc.toggleSave(l.id)">
          <svg width="18" height="18" viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.5-9.2C1 8.4 3.2 5 6.6 5c2 0 3.4 1.1 4.4 2.5C12 6.1 13.4 5 15.4 5 18.8 5 21 8.4 19.5 11.8 17.5 16.4 12 21 12 21Z"/></svg>
          {{ svc.isSaved(l.id) ? 'Saved' : 'Save' }}</button>
        <button class="btn sm" (click)="share()">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13"/></svg>Share</button>
        <button class="x" aria-label="Close" (click)="svc.close()">×</button>
      </div>
    </div>

    <div class="scroll" #sc>
      <!-- gallery -->
      <div class="gallery">
        @for (i of [0,1,2,3,4]; track i) {
          <button class="g g{{i}}" (click)="openTour('photos', i)" [attr.aria-label]="'Open photo ' + (i + 1)">
            @if (photoList()[i]) { <img [src]="photoList()[i]" alt=""> } @else { <span class="sk"></span> }
          </button>
        }
        <div class="gbtns">
          @if (l.tour3d) { <button class="chip" (click)="openTour('3d')"><b>◈</b> 3D tour</button> }
          <button class="chip" (click)="openTour('street')"><b>⌖</b> Street view</button>
          <button class="chip" (click)="openTour('photos')">See all {{ photos.count(l) }} photos</button>
        </div>
      </div>

      <div class="cols">
        <main>
          <div class="status"><i [class]="l.status"></i>{{ l.status === 'sale' ? 'For sale' : l.status === 'rent' ? 'For rent' : 'Sold' }}
            @if (l.sample) { <span class="sample">Sample listing</span> }</div>
          <div class="head">
            <div>
              <h1>{{ price() }}</h1>
              <p class="addr">{{ l.street }}, {{ l.neighbourhood }}, {{ l.city }}, {{ l.province }} {{ l.postal }}</p>
            </div>
            <div class="bbs">
              <div><b>{{ l.beds }}</b><span>beds</span></div>
              <div><b>{{ l.baths }}</b><span>baths</span></div>
              <div><b>{{ l.sqft | number }}</b><span>sqft</span></div>
            </div>
          </div>
          @if (l.status === 'sale') {
            <p class="est">Est. payment: <b>\${{ pay().total | number:'1.0-0' }}/mo</b> <a href="#cost" (click)="jump($event, 'cost')">Get pre-qualified</a></p>
            <p class="est fc">Kpax forecast: <b>\${{ l.price * f4() | number:'1.0-0' }}</b> in 4 years <span>(▲ {{ (f4() - 1) * 100 | number:'1.0-1' }}%)</span> <a href="#forecast" (click)="jump($event, 'forecast')">See forecast</a></p>
          }
          @if (l.status === 'sold') { <p class="est">Sold for <b>{{ price() }}</b> on {{ l.soldDate }} · Kpax Estimate: <b>\${{ l.price * 1.03 | number:'1.0-0' }}</b></p> }
          @if (l.openHouse && l.status !== 'sold') { <p class="oh">Open house: <b>{{ l.openHouse }}</b></p> }

          <div class="quick">
            <div><span>Type</span>{{ l.type }}</div>
            <div><span>Built</span>{{ l.yearBuilt }}</div>
            <div><span>Heating</span>{{ l.heating }}</div>
            <div><span>Cooling</span>{{ l.cooling }}</div>
            <div><span>Parking</span>{{ l.parking }}</div>
            <div><span>Lot</span>{{ l.lot }}</div>
            <div><span>{{ l.status === 'rent' ? 'Rent/sqft' : 'Price/sqft' }}</span>\${{ l.price / l.sqft | number:'1.0-2' }}</div>
            <div><span>HOA</span>{{ l.hoa ? '$' + l.hoa + '/mo' : 'None' }}</div>
            <div><span>Crime index</span><b [style.color]="crime().color">{{ crime().label }}</b> · {{ crime().index }}/100</div>
          </div>

          <nav class="secnav">
            @for (s of sections; track s.id) { <a [href]="'#' + s.id" (click)="jump($event, s.id)">{{ s.label }}</a> }
          </nav>

          <section id="overview">
            <h2>{{ l.headline }}</h2>
            <div class="stats"><span><b>{{ l.daysOnMarket }} days</b> on Kpax</span><span><b>{{ l.views | number }}</b> views</span><span><b>{{ l.saves }}</b> saves</span></div>
            <p class="desc">{{ l.description }}</p>
          </section>

          <section id="facts">
            <h2>Facts and features</h2>
            <div class="ff">
              <div><h4>Interior</h4><ul><li>Bedrooms: {{ l.beds }}</li><li>Bathrooms: {{ l.baths }}</li><li>Basement: {{ l.basement ? 'Yes' : 'No' }}</li><li>Heating: {{ l.heating }}</li><li>Cooling: {{ l.cooling }}</li></ul></div>
              <div><h4>Property</h4><ul><li>Parking: {{ l.parking }}</li><li>Garage: {{ l.garage ? 'Yes' : 'No' }}</li><li>Lot: {{ l.lot }}</li><li>Storeys: {{ l.stories }}</li></ul></div>
              <div><h4>Construction</h4><ul><li>Home type: {{ l.type }}</li><li>Year built: {{ l.yearBuilt }}</li>@if (l.taxesYear) { <li>Annual tax: \${{ l.taxesYear | number }}</li> }</ul></div>
              <div><h4>Highlights</h4><ul>@for (f of l.features; track f) { <li>{{ f }}</li> }</ul></div>
            </div>
          </section>

          <section id="cost">
            @if (l.status === 'sale') {
              <h2>Monthly payment calculator</h2>
              <div class="calc">
                <div class="inputs">
                  <label class="field">Home price<input type="number" [value]="homePrice()" (input)="homePrice.set(+$any($event.target).value || 0)"></label>
                  <label class="field">Down payment ({{ down() }}%)<input type="range" min="5" max="50" [value]="down()" (input)="down.set(+$any($event.target).value)"></label>
                  <label class="field">Interest rate (%)<input type="number" step="0.05" [value]="rate()" (input)="rate.set(+$any($event.target).value || 0)"></label>
                  <label class="field">Amortization<select (change)="years.set(+$any($event.target).value)"><option value="25" selected>25 years</option><option value="30">30 years</option><option value="20">20 years</option><option value="15">15 years</option></select></label>
                </div>
                <div class="out">
                  <div class="total">\${{ pay().total | number:'1.0-0' }}<small>/mo</small></div>
                  <div class="stack">@for (p of pay().parts; track p.k) { <i [style.flex]="p.v" [style.background]="p.c"></i> }</div>
                  @for (p of pay().parts; track p.k) { <div class="row"><i [style.background]="p.c"></i>{{ p.k }}<b>\${{ p.v | number:'1.0-0' }}</b></div> }
                  <p class="fine">Down payment \${{ homePrice() * down() / 100 | number:'1.0-0' }}. Estimates only, not a loan offer.</p>
                </div>
              </div>
            } @else if (l.status === 'rent') {
              <h2>Monthly cost</h2>
              <div class="out solo">
                <div class="row"><i style="background:#1849d6"></i>Rent<b>\${{ l.price | number }}</b></div>
                <div class="row"><i style="background:#0c8a66"></i>Utilities (est.)<b>\$180</b></div>
                <div class="row"><i style="background:#e2a100"></i>Renter’s insurance (est.)<b>\$25</b></div>
                <div class="row tot">Total<b>\${{ l.price + 205 | number }}/mo</b></div>
                <p class="fine">Security deposit: \${{ l.price | number }}. Estimates only.</p>
              </div>
            } @else {
              <h2>Sale details</h2>
              <p class="desc">This home sold on {{ l.soldDate }} for {{ price() }} after {{ l.daysOnMarket }} days on market.</p>
            }
          </section>

          <section id="forecast">
            <h2>{{ l.status === 'rent' ? 'Rent forecast' : 'Price forecast' }}</h2>
            <p class="lead">What this {{ l.status === 'rent' ? 'rent' : 'home' }} could be worth over the next 2, 4, 6, 8 and 10 years.</p>
            <kp-forecast [listing]="l" />
          </section>

          <section id="history">
            <h2>Price history</h2>
            <table>
              <thead><tr><th>Date</th><th>Event</th><th>Price</th></tr></thead>
              <tbody>@for (h of l.priceHistory; track $index) { <tr><td>{{ h.date }}</td><td>{{ h.event }}</td><td>\${{ h.price | number }}{{ l.status === 'rent' && h.event !== 'Sold' ? '/mo' : '' }}</td></tr> }</tbody>
            </table>
          </section>

          <section id="schools">
            <h2>Nearby schools</h2>
            @for (s of l.schools; track s.name) {
              <div class="school"><span class="rate" [class.hi]="s.rating >= 8">{{ s.rating }}<small>/10</small></span>
                <div><b>{{ s.name }}</b><span>Grades {{ s.grades }} · {{ s.distance }}</span></div></div>
            }
            <p class="fine">Sample ratings. Check with the school division for boundaries.</p>
          </section>

          <section id="crime">
            <h2>Crime and safety in {{ l.neighbourhood }}</h2>
            <kp-crime [neighbourhood]="l.neighbourhood" />
          </section>

          <section id="area">
            <h2>Getting around {{ l.neighbourhood }}</h2>
            <div class="scores">
              @for (s of scores(); track s.k) { <div><span>{{ s.k }}</span><div class="bar"><i [style.width.%]="s.v"></i></div><b>{{ s.v }}</b></div> }
            </div>
            <p class="fine">Sample scores.</p>
          </section>

          @if (similar().length) {
            <section>
              <h2>Similar homes</h2>
              <div class="similar">@for (s of similar(); track s.id) { <kp-card [listing]="s" /> }</div>
            </section>
          }
        </main>

        <aside>
          <div class="card">
            @if (l.status !== 'sold') {
              <h3>Request a tour</h3>
              <div class="seg"><button [class.on]="tourType() === 'person'" (click)="tourType.set('person')">In person</button><button [class.on]="tourType() === 'video'" (click)="tourType.set('video')">Video chat</button></div>
              <div class="days">
                @for (d of days; track d.key) {
                  <button [class.on]="day() === d.key" (click)="day.set(d.key)"><small>{{ d.dow }}</small><b>{{ d.dom }}</b><small>{{ d.mon }}</small></button>
                }
              </div>
              @if (sent()) {
                <div class="ok">Tour request saved for {{ day() }}. {{ l.agent.name }} will confirm the time. <small>(Demo: nothing was sent.)</small></div>
              } @else {
                <form (submit)="$event.preventDefault(); sent.set(true)">
                  <label class="field">Time<select><option>9:00 AM</option><option>11:00 AM</option><option selected>1:00 PM</option><option>3:00 PM</option><option>5:30 PM</option></select></label>
                  <label class="field">Name<input required autocomplete="name"></label>
                  <label class="field">Phone<input type="tel" required autocomplete="tel"></label>
                  <label class="field">Email<input type="email" required autocomplete="email"></label>
                  <button class="btn primary block">Request this time</button>
                </form>
              }
            } @else {
              <h3>Interested in homes like this?</h3>
              <p class="fine">Get a free Kpax Estimate or talk to an agent about the market.</p>
              <button class="btn primary block" (click)="svc.notify('An agent will reach out (demo).')">Contact an agent</button>
            }
            <div class="agent"><i [style.background]="l.agent.color">{{ initials() }}</i><div><b>{{ l.agent.name }}</b><span>{{ l.agent.brokerage }}</span><span>{{ l.agent.phone }}</span></div></div>
            <button class="btn block" (click)="svc.notify('Message sent to ' + l.agent.name + ' (demo).')">Contact agent</button>
          </div>
        </aside>
      </div>
      <footer>Listing data is sample content for the Kpax template. © Kpax</footer>
    </div>
  </section>

  @if (tour()) { <kp-tour [listing]="l" [start]="tour()!" [startPhoto]="tourPhoto()" (closed)="tour.set(null)" /> }
  `,
  styles: `
  :host { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; }
  .scrim { position: absolute; inset: 0; background: rgb(15 20 35 / 60%); }
  .sheet { position: relative; width: min(1180px, 100%); height: calc(100% - 32px); background: #fff; border-radius: 14px; overflow: hidden; display: grid; grid-template-rows: auto 1fr; box-shadow: var(--shadow-lg); }
  .topbar { display: flex; align-items: center; justify-content: space-between; padding: 10px 16px; border-bottom: 1px solid var(--line); }
  .back { border: 0; background: none; font-weight: 700; color: var(--blue); height: 40px; }
  .acts { display: flex; gap: 8px; align-items: center; }
  .acts .btn svg path { fill: none; stroke: currentColor; stroke-width: 2; } .acts .btn.saved { color: var(--red); } .acts .btn.saved svg path { fill: var(--red); stroke: var(--red); }
  .x { width: 40px; height: 40px; border-radius: 50%; border: 0; background: var(--soft); font-size: 22px; }
  .scroll { overflow-y: auto; scroll-behavior: smooth; }
  .gallery { position: relative; display: grid; grid-template-columns: 2fr 1fr 1fr; grid-template-rows: 200px 200px; gap: 6px; padding: 6px; }
  .g { border: 0; padding: 0; overflow: hidden; background: #e3e8ee; cursor: zoom-in; position: relative; }
  .g img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform .4s; } .g:hover img { transform: scale(1.03); }
  .g0 { grid-row: span 2; border-radius: 8px 0 0 8px; } .g2 { border-radius: 0 8px 0 0; } .g4 { border-radius: 0 0 8px 0; }
  .sk { position: absolute; inset: 0; background: linear-gradient(100deg, #e3e8ee 30%, #f1f4f7 50%, #e3e8ee 70%); background-size: 300% 100%; animation: sh 1.3s infinite linear; }
  @keyframes sh { from { background-position: 100% 0 } to { background-position: 0 0 } }
  .gbtns { position: absolute; right: 18px; bottom: 18px; display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
  .chip { border: 0; background: #fff; border-radius: 8px; height: 40px; padding: 0 14px; font-weight: 700; box-shadow: 0 2px 8px rgb(0 0 0 / 25%); display: flex; gap: 6px; align-items: center; }
  .chip b { color: var(--blue); }
  .cols { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 40px; padding: 22px 32px 40px; }
  .status { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 14px; }
  .status i { width: 10px; height: 10px; border-radius: 50%; } .status i.sale { background: var(--red); } .status i.rent { background: #6d3fd0; } .status i.sold { background: #e2a100; }
  .sample { margin-left: 8px; background: var(--soft); color: var(--mute); font-size: 12px; padding: 2px 8px; border-radius: 99px; }
  .head { display: flex; justify-content: space-between; gap: 20px; align-items: flex-end; flex-wrap: wrap; margin-top: 6px; }
  h1 { font-size: 40px; font-weight: 800; letter-spacing: -0.03em; } .addr { margin: 6px 0 0; font-size: 17px; color: var(--ink-2); }
  .bbs { display: flex; gap: 26px; } .bbs div { display: grid; } .bbs b { font-size: 24px; font-weight: 800; } .bbs span { color: var(--mute); font-size: 14px; }
  .est { margin: 14px 0 0; } .est.fc { margin-top: 4px; } .est.fc span { color: var(--green); font-weight: 700; } .lead { color: var(--ink-2); margin: -6px 0 14px; } .est a { margin-left: 8px; font-weight: 600; } .oh { margin: 6px 0 0; color: var(--green); }
  .quick { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; margin: 22px 0 8px; }
  .quick div { background: var(--soft); border-radius: 10px; padding: 10px 12px; font-weight: 600; font-size: 14px; } .quick span { display: block; color: var(--mute); font-weight: 500; font-size: 12px; }
  .secnav { position: sticky; top: 0; background: #fff; z-index: 2; display: flex; gap: 4px; border-bottom: 1px solid var(--line); margin: 18px 0 0; overflow-x: auto; scrollbar-width: none; }
  .secnav a { flex: none; padding: 12px 10px; font-weight: 600; color: var(--ink-2); text-decoration: none; white-space: nowrap; border-bottom: 3px solid transparent; }
  .secnav a:hover { color: var(--blue); border-color: var(--blue); }
  section { padding: 28px 0 8px; border-bottom: 1px solid var(--line); scroll-margin-top: 50px; } section:last-child { border: 0; }
  section h2 { font-size: 22px; margin-bottom: 14px; }
  .stats { display: flex; gap: 20px; color: var(--mute); font-size: 14px; flex-wrap: wrap; } .stats b { color: var(--ink); }
  .desc { font-size: 16px; line-height: 1.65; color: var(--ink-2); }
  .ff { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 24px; }
  .ff h4 { font-size: 15px; margin: 8px 0 4px; } .ff ul { margin: 0; padding-left: 18px; color: var(--ink-2); line-height: 1.8; }
  .calc { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; } .inputs { display: grid; gap: 12px; } .inputs input[type=range] { padding: 0; accent-color: var(--blue); }
  .out { background: var(--soft); border-radius: 12px; padding: 18px; display: grid; gap: 10px; align-content: start; } .out.solo { max-width: 420px; }
  .total { font-size: 34px; font-weight: 800; } .total small { font-size: 16px; color: var(--mute); font-weight: 600; }
  .stack { display: flex; height: 12px; border-radius: 6px; overflow: hidden; gap: 2px; }
  .row { display: flex; align-items: center; gap: 10px; font-size: 14px; } .row i { width: 10px; height: 10px; border-radius: 3px; } .row b { margin-left: auto; } .row.tot { border-top: 1px solid var(--line); padding-top: 10px; font-weight: 700; }
  .fine { color: var(--mute); font-size: 13px; margin: 6px 0 0; }
  table { width: 100%; border-collapse: collapse; font-size: 15px; } th { text-align: left; color: var(--mute); font-weight: 600; font-size: 13px; border-bottom: 1px solid var(--line); padding: 8px 0; } td { padding: 12px 0; border-bottom: 1px solid var(--line); }
  .school { display: flex; gap: 14px; align-items: center; padding: 10px 0; } .school div { display: grid; } .school span { color: var(--mute); font-size: 14px; }
  .rate { width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; background: #fff3d6; color: var(--amber); font-weight: 800; font-size: 18px; flex: none; line-height: 1; }
  .rate.hi { background: #dff5ec; color: var(--green); } .rate small { font-size: 10px; }
  .scores { display: grid; gap: 12px; max-width: 520px; } .scores > div { display: grid; grid-template-columns: 100px 1fr 34px; gap: 12px; align-items: center; font-weight: 600; font-size: 14px; }
  .bar { height: 8px; background: var(--line); border-radius: 4px; overflow: hidden; } .bar i { display: block; height: 100%; background: var(--blue); border-radius: 4px; }
  .similar { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; }
  aside .card { position: sticky; top: 16px; border: 1px solid var(--line); border-radius: 14px; padding: 20px; display: grid; gap: 14px; box-shadow: var(--shadow); }
  aside h3 { font-size: 20px; } aside form { display: grid; gap: 12px; }
  .seg { display: flex; background: var(--soft); border-radius: 10px; padding: 4px; } .seg button { flex: 1; border: 0; background: none; height: 38px; border-radius: 8px; font-weight: 600; } .seg button.on { background: #fff; box-shadow: var(--shadow); color: var(--blue); }
  .days { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
  .days button { border: 1px solid var(--line-2); background: #fff; border-radius: 10px; padding: 6px 0; display: grid; line-height: 1.2; }
  .days button small { color: var(--mute); font-size: 11px; } .days button b { font-size: 18px; }
  .days button.on { border-color: var(--blue); background: var(--blue-lt); box-shadow: inset 0 0 0 1px var(--blue); }
  .ok { background: #e6f6ef; color: #0b5e45; border-radius: 10px; padding: 12px; font-size: 14px; } .ok small { display: block; color: #3d7a66; }
  .agent { display: flex; gap: 12px; align-items: center; border-top: 1px solid var(--line); padding-top: 14px; }
  .agent i { width: 48px; height: 48px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-weight: 700; font-style: normal; flex: none; }
  .agent div { display: grid; font-size: 14px; } .agent span { color: var(--mute); font-size: 13px; }
  footer { padding: 20px 32px 30px; color: var(--mute); font-size: 13px; border-top: 1px solid var(--line); }
  @media (max-width: 960px) { .cols { grid-template-columns: 1fr; padding: 18px; } aside .card { position: static; } .quick { grid-template-columns: repeat(2, minmax(0, 1fr)); } .calc { grid-template-columns: 1fr; } }
  @media (max-width: 760px) {
    .sheet { width: 100%; height: 100%; border-radius: 0; }
    .gallery { grid-template-columns: 1fr; grid-template-rows: 260px; } .g:not(.g0) { display: none; } .g0 { border-radius: 8px; grid-row: auto; }
    h1 { font-size: 32px; } .ff { grid-template-columns: 1fr; } .gbtns { right: 12px; bottom: 12px; } .chip { height: 36px; padding: 0 10px; font-size: 13px; }
  }
  `,
})
export class ListingDetail {
  listing = input.required<Listing>();
  svc = inject(ListingService);
  photos = inject(PhotoService);

  tour = signal<TourTab | null>(null);
  tourPhoto = signal(0);
  tourType = signal<'person' | 'video'>('person');
  sent = signal(false);
  homePrice = signal(0);
  down = signal(20);
  rate = signal(4.89);
  years = signal(25);

  sections = [
    { id: 'overview', label: 'Overview' }, { id: 'facts', label: 'Facts and features' }, { id: 'cost', label: 'Monthly cost' }, { id: 'forecast', label: 'Price forecast' },
    { id: 'history', label: 'Price history' }, { id: 'schools', label: 'Schools' }, { id: 'crime', label: 'Crime index' }, { id: 'area', label: 'Neighbourhood' },
  ];
  days = Array.from({ length: 5 }, (_, i) => {
    const t = new Date(); t.setDate(t.getDate() + i + 1);
    return { key: t.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' }), dow: t.toLocaleDateString('en-CA', { weekday: 'short' }), dom: t.getDate(), mon: t.toLocaleDateString('en-CA', { month: 'short' }) };
  });
  day = signal(this.days[0].key);

  price = computed(() => fmtPrice(this.listing()));
  crime = computed(() => { const c = crimeFor(this.listing().neighbourhood); return { index: c.index, ...crimeLevel(c.index) }; });
  f4 = computed(() => Math.pow(1 + expectedRate(this.listing()) / 100, 4));
  photoList = computed(() => this.photos.photos(this.listing()));
  initials = computed(() => this.listing().agent.name.split(' ').map(w => w[0]).join(''));
  pay = computed(() => {
    const l = this.listing(), price = this.homePrice() || l.price;
    const P = price * (1 - this.down() / 100), r = this.rate() / 1200, n = this.years() * 12;
    const pi = r ? (P * r) / (1 - Math.pow(1 + r, -n)) : P / n;
    const tax = (l.taxesYear || price * 0.011) / 12, ins = 115, hoa = l.hoa ?? 0;
    const parts = [
      { k: 'Principal and interest', v: pi, c: '#1849d6' },
      { k: 'Property tax', v: tax, c: '#0c8a66' },
      { k: 'Home insurance', v: ins, c: '#e2a100' },
      ...(hoa ? [{ k: 'HOA / condo fee', v: hoa, c: '#6d3fd0' }] : []),
    ];
    return { parts, total: parts.reduce((a, p) => a + p.v, 0) };
  });
  scores = computed(() => {
    const s = this.listing().id.charCodeAt(6);
    return [{ k: 'Walk score', v: 55 + (s * 7) % 40 }, { k: 'Transit score', v: 45 + (s * 11) % 40 }, { k: 'Bike score', v: 60 + (s * 5) % 35 }];
  });
  similar = computed(() => {
    const l = this.listing();
    return this.svc.all().filter(x => x.id !== l.id && x.status === l.status).sort((a, b) => Math.abs(a.price - l.price) - Math.abs(b.price - l.price)).slice(0, 3);
  });

  constructor() {
    effect(() => {
      const l = this.listing();
      this.homePrice.set(l.price); this.sent.set(false); this.tour.set(null);
      this.photos.wantAll(l);
      document.querySelector('kp-detail .scroll')?.scrollTo(0, 0);
      const t = untracked(() => this.svc.startTour());
      if (t) { this.tour.set(t as TourTab); untracked(() => this.svc.startTour.set(null)); }
    });
  }

  openTour(t: TourTab, i = 0) { this.tourPhoto.set(i); this.tour.set(t); }
  jump(e: Event, id: string) {
    e.preventDefault();
    (e.target as HTMLElement).closest('.scroll')?.querySelector('#' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  async share() {
    try { await navigator.clipboard.writeText(location.href); this.svc.notify('Link copied'); }
    catch { this.svc.notify('Copy this page’s address to share it'); }
  }
  @HostListener('document:keydown.escape') esc() { if (!this.tour()) this.svc.close(); }
}
