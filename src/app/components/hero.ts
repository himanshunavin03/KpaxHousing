import { Component, inject } from '@angular/core';
import { ListingService } from '../core/listing.service';
import { ListingStatus } from '../core/models';

/** Banner above the search page: headline, Buy / Rent / Sold and a search box. */
@Component({
  selector: 'kp-hero',
  template: `
  <section>
    <div class="in">
      <h1>Homes for sale and rent in Winnipeg</h1>
      <p>Explore homes with 3D tours, price forecasts and neighbourhood insights.</p>
      <div class="tabs">
        @for (t of tabs; track t.k) { <button type="button" [class.on]="svc.filters().status === t.k" (click)="svc.patch({ status: t.k, savedOnly: false })">{{ t.label }}</button> }
      </div>
      <form (submit)="$event.preventDefault(); search(q.value)">
        <input #q [value]="svc.filters().query" placeholder="Neighbourhood, address or postal code" aria-label="Search homes">
        <button>Search homes</button>
      </form>
    </div>
  </section>
  `,
  styles: `
  section { color: #fff; padding: 40px 24px; background:
    linear-gradient(100deg, rgb(10 20 38 / 92%) 0%, rgb(10 20 38 / 72%) 50%, rgb(10 20 38 / 30%) 100%),
    url('/images/sample/pano-lythwood_lounge.jpg') center 0 / auto 135%; }
  .in { max-width: 1180px; margin: 0 auto; }
  h1 { font-size: clamp(28px, 3vw, 38px); font-weight: 700; margin: 0 0 8px; letter-spacing: -0.02em; }
  p { margin: 0 0 20px; font-size: 16px; color: rgb(255 255 255 / 85%); }
  .tabs { display: flex; gap: 6px; margin-bottom: 10px; }
  .tabs button { border: 1px solid rgb(255 255 255 / 35%); background: transparent; color: #fff; border-radius: 6px; padding: 7px 18px; font-weight: 700; }
  .tabs button.on { background: #fff; border-color: #fff; color: var(--blue); }
  form { display: flex; gap: 8px; background: #fff; border-radius: 10px; padding: 6px; max-width: 640px; box-shadow: 0 20px 50px rgb(0 0 0 / 35%); }
  input { flex: 1; border: 0; outline: 0; padding: 0 18px; font-size: 16px; color: var(--ink); background: none; }
  form button { border: 0; border-radius: 7px; background: var(--blue); color: #fff; font-weight: 600; padding: 0 26px; height: 48px; white-space: nowrap; }
  @media (min-width: 900px) { section { background-size: auto, cover; background-position: center, center 55%; } }
  @media (max-width: 760px) { section { padding: 28px 14px; } form button { padding: 0 16px; } input { padding: 0 10px; } }
  `,
})
export class Hero {
  svc = inject(ListingService);
  tabs: { k: ListingStatus; label: string }[] = [{ k: 'sale', label: 'Buy' }, { k: 'rent', label: 'Rent' }, { k: 'sold', label: 'Sold' }];
  search(q: string) {
    this.svc.patch({ query: q.trim() });
    document.querySelector('kp-filter-bar')?.scrollIntoView({ behavior: 'smooth' });
  }
}
