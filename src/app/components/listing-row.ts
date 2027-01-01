import { Component, computed, inject, input, signal } from '@angular/core';
import { ListingService, fmtPrice } from '../core/listing.service';
import { PhotoService } from '../core/photo.service';
import { Listing } from '../core/models';
import { expectedRate } from '../core/forecast';
import { crimeFor, crimeLevel } from '../core/crime';

/** Layout D: a wide listing row — big photo on the left, details and badges on the right. */
@Component({
  selector: 'kp-row',
  template: `
  @let l = listing();
  <article [class.on]="svc.hoverId() === l.id" (mouseenter)="svc.hoverId.set(l.id); photos.want(l, 1)" (mouseleave)="svc.hoverId.set(null)"
    (click)="svc.openListing(l.id)" (keydown.enter)="svc.openListing(l.id)" tabindex="0" [attr.aria-label]="price() + ', ' + l.street">
    <div class="ph">
      @if (src()) { <img [src]="src()" [alt]="'Photo of ' + l.street" loading="lazy"> } @else { <div class="ph-load"></div> }
      <div class="tags">
        @if (l.status === 'sold') { <span class="tag dark">Sold {{ l.soldDate }}</span> }
        @else if (l.daysOnMarket <= 3) { <span class="tag">New · {{ l.daysOnMarket }}d</span> }
        @if (l.priceCut) { <span class="tag red">−\${{ l.priceCut / 1000 }}K</span> }
      </div>
      <button class="heart" [class.on]="svc.isSaved(l.id)" [attr.aria-pressed]="svc.isSaved(l.id)" aria-label="Save home" (click)="$event.stopPropagation(); svc.toggleSave(l.id)">
        <svg width="26" height="26" viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.5-9.2C1 8.4 3.2 5 6.6 5c2 0 3.4 1.1 4.4 2.5C12 6.1 13.4 5 15.4 5 18.8 5 21 8.4 19.5 11.8 17.5 16.4 12 21 12 21Z"/></svg>
      </button>
      <button class="nav p" aria-label="Previous photo" (click)="step($event, -1)">‹</button>
      <button class="nav n" aria-label="Next photo" (click)="step($event, 1)">›</button>
      <span class="count">{{ idx() + 1 }} / {{ total() }}</span>
    </div>

    <div class="body">
      <div class="top">
        <div>
          <div class="price">{{ price() }}</div>
          <div class="facts"><b>{{ l.beds }}</b> bd <i>·</i> <b>{{ l.baths }}</b> ba <i>·</i> <b>{{ l.sqft.toLocaleString() }}</b> sqft <i>·</i> {{ l.type }}</div>
        </div>
        <span class="status" [class]="'status ' + l.status">{{ l.status === 'sale' ? 'For sale' : l.status === 'rent' ? 'For rent' : 'Sold' }}</span>
      </div>
      <div class="addr">{{ l.street }}, {{ l.neighbourhood }}, {{ l.city }} {{ l.postal }}</div>
      <p class="head">{{ l.headline }}</p>

      <div class="badges">
        @if (l.tour3d) { <span class="b tour">◈ 3D tour</span> }
        @if (l.openHouse && l.status !== 'sold') { <span class="b oh">Open {{ l.openHouse }}</span> }
        <span class="b crime" [style.color]="crime().color" [style.borderColor]="crime().color + '55'"><i [style.background]="crime().color"></i>{{ crime().label }} crime</span>
        @if (l.status !== 'sold') { <span class="b fc">▲ {{ fc4() }} in 4 yrs</span> }
      </div>

      <div class="foot">
        <span class="agent">{{ l.agent.name }} · {{ l.agent.brokerage }}{{ l.sample ? ' · sample' : '' }}</span>
        <div class="acts">
          @if (l.tour3d) { <button class="btn sm" (click)="$event.stopPropagation(); svc.openListing(l.id, '3d')">Take 3D tour</button> }
          <button class="btn sm primary" (click)="$event.stopPropagation(); svc.openListing(l.id)">View home</button>
        </div>
      </div>
    </div>
  </article>
  `,
  styles: `
  article { display: grid; grid-template-columns: 1fr; grid-template-rows: auto 1fr; background: #fff; border-radius: 12px; overflow: hidden; cursor: pointer;
    box-shadow: 0 0 0 1px var(--line), 0 1px 3px rgb(16 24 40 / 5%); transition: box-shadow .15s, transform .15s; }
  article:hover { transform: translateY(-4px); }
  article:hover, article.on { box-shadow: 0 0 0 1px var(--line-2), 0 10px 26px rgb(16 24 40 / 13%); }
  article.on { box-shadow: 0 0 0 2px var(--blue), 0 10px 26px rgb(16 24 40 / 13%); }
  .ph { position: relative; aspect-ratio: 16 / 10; background: #e3e8ee; overflow: hidden; }
  .ph img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform .5s; }
  article:hover .ph img { transform: scale(1.03); }
  .ph-load { position: absolute; inset: 0; background: linear-gradient(100deg, #e3e8ee 30%, #f1f4f7 50%, #e3e8ee 70%); background-size: 300% 100%; animation: sh 1.3s infinite linear; }
  @keyframes sh { from { background-position: 100% 0 } to { background-position: 0 0 } }
  .tags { position: absolute; left: 10px; top: 10px; display: flex; gap: 6px; flex-wrap: wrap; }
  .tag { border-radius: 99px !important; background: #fff; color: var(--ink); font-size: 12px; font-weight: 700; padding: 4px 8px; border-radius: 5px; box-shadow: 0 1px 3px rgb(0 0 0 / 18%); }
  .tag.red { background: var(--red); color: #fff; } .tag.dark { background: rgb(17 24 39 / 86%); color: #fff; }
  .heart { position: absolute; right: 6px; top: 4px; width: 44px; height: 44px; border: 0; background: none; display: grid; place-items: center; }
  .heart path { fill: rgb(0 0 0 / 35%); stroke: #fff; stroke-width: 2; } .heart.on path { fill: var(--red); }
  .nav { position: absolute; top: 50%; translate: 0 -50%; width: 34px; height: 34px; border-radius: 50%; border: 0; background: rgb(255 255 255 / 92%); font-size: 22px; line-height: 1; opacity: 0; transition: opacity .15s; box-shadow: 0 1px 4px rgb(0 0 0 / 25%); }
  .nav.p { left: 10px; } .nav.n { right: 10px; } article:hover .nav, .nav:focus-visible { opacity: 1; }
  @media (hover: none) { .nav { opacity: .9; } }
  .count { position: absolute; right: 10px; bottom: 10px; background: rgb(0 0 0 / 55%); color: #fff; font-size: 12px; font-weight: 600; padding: 3px 8px; border-radius: 99px; }
  .body { padding: 18px 20px 18px; display: flex; flex-direction: column; gap: 6px; }
  .top { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; }
  .price { font-size: 24px; font-weight: 700; color: var(--ink); letter-spacing: -0.02em; letter-spacing: -0.02em; line-height: 1.1; }
  .facts { font-size: 14px; color: var(--ink-2); margin-top: 2px; } .facts i { color: var(--line-2); font-style: normal; margin: 0 2px; }
  .status { font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 99px; white-space: nowrap; }
  .status.sale { background: var(--blue-lt); color: var(--blue); } .status.rent { background: #f0eafc; color: #6d3fd0; } .status.sold { background: #f1f2f4; color: #5b6270; }
  .addr { font-size: 14px; color: var(--mute); }
  .head { margin: 2px 0 0; font-size: 15px; font-weight: 600; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .badges { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
  .b { font-size: 12px; font-weight: 700; border: 1px solid var(--line); border-radius: 99px; padding: 3px 10px; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
  .b.tour { color: var(--blue); border-color: rgb(22 58 99 / 30%); background: var(--blue-lt); }
  .b.oh { color: #0b5e45; border-color: #bfe5d6; background: #ecf8f3; }
  .b.crime i { width: 7px; height: 7px; border-radius: 50%; }
  .b.fc { color: var(--green); border-color: #bfe5d6; }
  .foot { margin-top: auto; padding-top: 10px; border-top: 1px solid var(--line); display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
  .agent { font-size: 12px; color: var(--mute); }
  .acts { display: flex; gap: 6px; }
  @media (max-width: 700px) {
    article { grid-template-columns: 1fr; } .ph { aspect-ratio: 3 / 2; }
    .body { padding: 12px 14px; } .price { font-size: 22px; } .foot .agent { display: none; } .acts { width: 100%; } .acts .btn { flex: 1; }
  }
  `,
})
export class ListingRow {
  listing = input.required<Listing>();
  svc = inject(ListingService);
  photos = inject(PhotoService);
  idx = signal(0);
  price = computed(() => fmtPrice(this.listing()));
  total = computed(() => this.photos.count(this.listing()));
  crime = computed(() => crimeLevel(crimeFor(this.listing().neighbourhood).index));
  fc4 = computed(() => {
    const l = this.listing(), v = l.price * Math.pow(1 + expectedRate(l) / 100, 4);
    return l.status === 'rent' ? '$' + Math.round(v).toLocaleString('en-US') + '/mo' : '$' + Math.round(v / 1000) + 'K';
  });
  src = computed(() => {
    const l = this.listing(), list = this.photos.photos(l);
    this.photos.want(l, this.idx());
    return list[this.idx()] || list[0] || '';
  });
  step(e: Event, d: number) {
    e.stopPropagation();
    const n = this.total();
    this.idx.set((this.idx() + d + n) % n);
  }
}
