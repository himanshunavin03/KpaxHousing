import { Component, computed, inject, input, signal } from '@angular/core';
import { ListingService, fmtPrice } from '../core/listing.service';
import { PhotoService } from '../core/photo.service';
import { Listing } from '../core/models';
import { expectedRate } from '../core/forecast';
import { crimeFor, crimeLevel } from '../core/crime';

@Component({
  selector: 'kp-card',
  template: `
  @let l = listing();
  <article [class.on]="svc.hoverId() === l.id" (mouseenter)="svc.hoverId.set(l.id); photos.want(l, 1)" (mouseleave)="svc.hoverId.set(null)"
    (click)="svc.openListing(l.id)" (keydown.enter)="svc.openListing(l.id)" tabindex="0" [attr.aria-label]="price() + ', ' + l.street">
    <div class="ph">
      @if (src()) { <img [src]="src()" [alt]="'Photo of ' + l.street" loading="lazy"> } @else { <div class="ph-load"></div> }
      <div class="tags">
        @if (l.status === 'sold') { <span class="tag dark">Sold {{ l.soldDate }}</span> }
        @else if (l.openHouse) { <span class="tag">Open: {{ l.openHouse }}</span> }
        @else if (l.daysOnMarket <= 3) { <span class="tag">{{ l.daysOnMarket }} day{{ l.daysOnMarket === 1 ? '' : 's' }} on Kpax</span> }
        @if (l.priceCut) { <span class="tag red">Price cut: \${{ (l.priceCut / 1000) }}K</span> }
        @if (l.tour3d) { <span class="tag dark">3D tour</span> }
      </div>
      <button class="heart" [class.on]="svc.isSaved(l.id)" [attr.aria-pressed]="svc.isSaved(l.id)" aria-label="Save home" (click)="$event.stopPropagation(); svc.toggleSave(l.id)">
        <svg width="26" height="26" viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.5-9.2C1 8.4 3.2 5 6.6 5c2 0 3.4 1.1 4.4 2.5C12 6.1 13.4 5 15.4 5 18.8 5 21 8.4 19.5 11.8 17.5 16.4 12 21 12 21Z"/></svg>
      </button>
      <button class="nav p" aria-label="Previous photo" (click)="step($event, -1)">‹</button>
      <button class="nav n" aria-label="Next photo" (click)="step($event, 1)">›</button>
      <div class="dots">@for (d of dots(); track $index) { <i [class.on]="$index === idx()"></i> }</div>
    </div>
    <div class="body">
      <div class="price">{{ price() }}</div>
      <div class="facts"><b>{{ l.beds }}</b> bds <span>|</span> <b>{{ l.baths }}</b> ba <span>|</span> <b>{{ l.sqft.toLocaleString() }}</b> sqft
        <span class="what">– {{ l.type }} {{ l.status === 'sale' ? 'for sale' : l.status === 'rent' ? 'for rent' : 'sold' }}</span></div>
      <div class="addr">{{ l.street }}, {{ l.neighbourhood }}, {{ l.city }}, {{ l.province }} {{ l.postal }}</div>
      <div class="mini">
        @if (l.status !== 'sold') { <span class="fc">▲ Forecast {{ fc4() }} in 4 yrs</span> }
        <span class="cr" [style.color]="crime().color"><i [style.background]="crime().color"></i>{{ crime().label }} crime</span>
      </div>
      <div class="brk">{{ l.agent.brokerage }}{{ l.sample ? ' · sample listing' : '' }}</div>
    </div>
  </article>
  `,
  styles: `
  article { background: #fff; border-radius: 10px; overflow: hidden; box-shadow: 0 0 0 1px var(--line), 0 1px 3px rgb(16 24 40 / 6%); cursor: pointer; transition: box-shadow .15s, transform .15s; }
  article:hover, article.on { box-shadow: 0 0 0 1px var(--line-2), 0 8px 22px rgb(16 24 40 / 14%); }
  .ph { position: relative; aspect-ratio: 3 / 2; background: #e3e8ee; overflow: hidden; }
  .ph img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .ph-load { position: absolute; inset: 0; background: linear-gradient(100deg, #e3e8ee 30%, #f1f4f7 50%, #e3e8ee 70%); background-size: 300% 100%; animation: sh 1.3s infinite linear; }
  @keyframes sh { from { background-position: 100% 0 } to { background-position: 0 0 } }
  .tags { position: absolute; left: 8px; top: 8px; right: 52px; display: flex; flex-wrap: wrap; gap: 6px; }
  .tag { background: #fff; color: var(--ink); font-size: 12px; font-weight: 700; padding: 4px 8px; border-radius: 4px; box-shadow: 0 1px 3px rgb(0 0 0 / 18%); }
  .tag.red { background: var(--red); color: #fff; } .tag.dark { background: rgb(17 24 39 / 86%); color: #fff; }
  .heart { position: absolute; right: 4px; top: 2px; width: 44px; height: 44px; border: 0; background: none; display: grid; place-items: center; }
  .heart path { fill: rgb(0 0 0 / 35%); stroke: #fff; stroke-width: 2; transition: fill .15s; }
  .heart.on path { fill: var(--red); }
  .nav { position: absolute; top: 50%; translate: 0 -50%; width: 34px; height: 34px; border-radius: 50%; border: 0; background: rgb(255 255 255 / 92%); font-size: 22px; line-height: 1; opacity: 0; transition: opacity .15s; box-shadow: 0 1px 4px rgb(0 0 0 / 25%); }
  .nav.p { left: 8px; } .nav.n { right: 8px; }
  article:hover .nav, .nav:focus-visible { opacity: 1; }
  @media (hover: none) { .nav { opacity: .9; } }
  .dots { position: absolute; bottom: 8px; left: 0; right: 0; display: flex; justify-content: center; gap: 5px; }
  .dots i { width: 6px; height: 6px; border-radius: 50%; background: rgb(255 255 255 / 60%); } .dots i.on { background: #fff; }
  .body { padding: 10px 12px 12px; }
  .price { font-size: 22px; font-weight: 800; letter-spacing: -0.02em; }
  .facts { font-size: 14px; } .facts span { color: var(--line-2); margin: 0 2px; } .facts .what { color: var(--ink-2); }
  .addr { font-size: 14px; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mini { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-top: 3px; font-size: 12px; font-weight: 700; }
  .fc { color: var(--green); } .cr { display: inline-flex; align-items: center; gap: 5px; } .cr i { width: 7px; height: 7px; border-radius: 50%; }
  .brk { font-size: 11px; color: var(--mute); text-transform: uppercase; letter-spacing: .03em; margin-top: 4px; }
  `,
})
export class ListingCard {
  listing = input.required<Listing>();
  svc = inject(ListingService);
  photos = inject(PhotoService);
  idx = signal(0);
  price = computed(() => fmtPrice(this.listing()));
  crime = computed(() => crimeLevel(crimeFor(this.listing().neighbourhood).index));
  fc4 = computed(() => {
    const l = this.listing(), v = l.price * Math.pow(1 + expectedRate(l) / 100, 4);
    return l.status === 'rent' ? '$' + Math.round(v).toLocaleString('en-US') + '/mo' : '$' + Math.round(v / 1000) + 'K';
  });
  dots = computed(() => new Array(this.photos.count(this.listing())));
  src = computed(() => {
    const l = this.listing(); const list = this.photos.photos(l);
    this.photos.want(l, this.idx());
    return list[this.idx()] || list[0] || '';
  });
  step(e: Event, d: number) {
    e.stopPropagation();
    const n = this.photos.count(this.listing());
    this.idx.set((this.idx() + d + n) % n);
  }
}
