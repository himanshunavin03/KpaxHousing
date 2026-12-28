import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ListingService } from '../core/listing.service';
import { LeadCard, LeadFilter, LeadService, LeadStep } from '../core/lead.service';

/** The Find a lead page (#find-a-lead): postal/ZIP code in, nearby inventory out. */
@Component({
  selector: 'kp-find-lead',
  imports: [DecimalPipe, DatePipe],
  template: `
  <main class="page">
    <a class="back" href="#">‹ Back to search</a>
    <h1>Find a lead</h1>
    <p class="intro">
      Enter a postal or ZIP code to see the homes for sale and for rent near it.
      @if (lead.live) { Claude searches the web for live listings and links each one to the site it's on. }
      @else { Codes Claude has already searched show real listings. Other codes show Kpax's sample listings until the backend is connected (see README). }
    </p>

    <form class="ask" (submit)="$event.preventDefault(); lead.search(box.value)" role="search">
      <label class="sr-only" for="lead-code">Postal or ZIP code</label>
      <input id="lead-code" #box [value]="lead.code()" placeholder="Postal or ZIP code, e.g. R3N 0A1 or 55401"
        autocomplete="postal-code" maxlength="11" spellcheck="false">
      <button class="btn primary" [disabled]="lead.busy()">{{ lead.busy() ? 'Searching…' : 'Find inventory' }}</button>
    </form>
    @if (lead.error()) { <p class="err" role="alert">{{ lead.error() }}</p> }

    @if (lead.busy()) {
      @if (lead.live) {
        <section class="live" aria-label="Search progress">
          <div class="live-head">
            <span class="pulse" aria-hidden="true"></span>
            <div>
              <b>Kpax is searching for homes near {{ lead.code() }}</b>
              <small>{{ elapsed() }} · usually takes 1 to 3 minutes</small>
            </div>
          </div>

          <div class="sites">
            <span class="lbl">Sources</span>
            @for (s of lead.sites(); track s) {
              <span class="site"><i [style.background]="tint(s)" aria-hidden="true">{{ s[0] }}</i>{{ s }}</span>
            } @empty {
              <span class="site ghost">Looking for listing sites…</span>
            }
          </div>

          <ol class="steps">
            @for (st of recent(); track st.at + st.text; let first = $first) {
              <li [class.now]="first" [attr.data-kind]="st.kind">
                <span class="ic" aria-hidden="true">
                  @switch (st.kind) {
                    @case ('search') { <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg> }
                    @case ('read') { <svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z"/><path d="M9 12h6M9 16h6"/></svg> }
                    @case ('found') { <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg> }
                    @case ('check') { <svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg> }
                    @case ('write') { <svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg> }
                    @default { <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/></svg> }
                  }
                </span>
                <span class="txt">{{ st.text }}</span>
                <time>{{ ago(st) }}</time>
              </li>
            } @empty {
              <li class="now"><span class="ic"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/></svg></span><span class="txt">Starting the search…</span></li>
            }
          </ol>
          <p class="sr-only" aria-live="polite">{{ lead.steps().at(-1)?.text }}</p>
        </section>
      } @else {
        <div class="wait" aria-live="polite"><span class="spin"></span>Finding homes near {{ lead.code() }}…</div>
      }
    }

    @if (lead.result(); as r) {
      <section aria-live="polite">
        <div class="where">
          <div>
            <h2>{{ r.cards.length }} {{ r.cards.length === 1 ? 'home' : 'homes' }} near {{ r.place }}</h2>
            <small>{{ r.saved ? 'Real listings Claude found on the web, searched' : r.live ? 'Live listings found on the web' : 'Kpax sample listings, nearest first' }} · {{ r.searchedAt | date:'MMM d, y, h:mm a' }}</small>
          </div>
          <div class="seg" role="group" aria-label="Show">
            @for (f of filters; track f.key) {
              <button [class.on]="lead.filter() === f.key" [attr.aria-pressed]="lead.filter() === f.key" (click)="lead.filter.set(f.key)">
                {{ f.label }} <i>{{ lead.counts()[f.key] }}</i>
              </button>
            }
          </div>
        </div>
        @if (r.note) { <p class="note">{{ r.note }}</p> }
        @if (r.live) { <p class="note">Details come from the listing sites and can change or be out of date. Check each listing on its site before you share it.</p> }

        <div class="cards">
          @for (c of lead.cards(); track c.key) {
            <article class="card">
              <div class="top">
                <div>
                  <div class="price">{{ price(c) }}</div>
                  <div class="addr">{{ c.address }}@if (c.city) {, {{ c.city }}}</div>
                </div>
                <span class="status" [class.rent]="c.status === 'rent'">{{ c.status === 'rent' ? 'For rent' : 'For sale' }}</span>
              </div>

              <dl class="facts">
                <div><dt>Type</dt><dd>{{ c.type }}</dd></div>
                <div><dt>Beds</dt><dd>{{ c.beds ?? '—' }}</dd></div>
                <div><dt>Baths</dt><dd>{{ c.baths ?? '—' }}</dd></div>
                <div><dt>Area</dt><dd>{{ c.sqft ? (c.sqft | number:'1.0-0') + ' sq ft' : '—' }}</dd></div>
                @if (c.lotSqft) { <div><dt>Lot</dt><dd>{{ c.lotSqft | number:'1.0-0' }} sq ft</dd></div> }
                @if (c.yearBuilt) { <div><dt>Built</dt><dd>{{ c.yearBuilt }}</dd></div> }
              </dl>

              <p class="desc">{{ c.description || 'The listing does not give a description.' }}</p>

              <div class="foot">
                <span class="src">
                  {{ c.source }}@if (c.km != null) { · {{ c.km | number:'1.1-1' }} km away }
                </span>
                @if (c.url) {
                  <a class="btn sm primary" [href]="c.url" target="_blank" rel="noopener noreferrer">View on {{ c.source }} ↗</a>
                } @else if (c.listingId) {
                  <button class="btn sm primary" (click)="svc.openListing(c.listingId)">View details</button>
                }
              </div>
            </article>
          } @empty {
            <p class="empty">No {{ lead.filter() === 'rent' ? 'rentals' : lead.filter() === 'sale' ? 'homes for sale' : 'homes' }} found near {{ r.code }}.</p>
          }
        </div>
      </section>
    }
  </main>
  `,
  styles: `
  :host { display: block; background: var(--soft); min-height: calc(100dvh - var(--header)); }
  .page { max-width: 1100px; margin: 0 auto; padding: 24px 24px 60px; }
  .back { font-weight: 600; text-decoration: none; font-size: 14px; }
  h1 { font-size: 32px; margin: 14px 0 6px; }
  .intro { color: var(--ink-2); max-width: 720px; margin: 0 0 18px; }
  .ask { display: flex; gap: 10px; max-width: 620px; }
  .ask input { flex: 1; height: 48px; border: 1px solid var(--line-2); border-radius: 10px; padding: 0 16px; font-size: 16px; background: #fff; text-transform: uppercase; }
  .ask input::placeholder { text-transform: none; }
  .ask .btn { height: 48px; }
  .err { color: var(--red); font-weight: 600; margin: 10px 0 0; }
  .wait { display: flex; gap: 12px; align-items: center; margin: 24px 0; color: var(--ink-2); }
  .spin { width: 20px; height: 20px; border-radius: 50%; border: 3px solid var(--line); border-top-color: var(--blue); animation: spin .8s linear infinite; flex: none; }
  @keyframes spin { to { rotate: 360deg } }
  .live { margin: 24px 0; background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 18px 20px; box-shadow: var(--shadow); max-width: 820px; }
  .live-head { display: flex; gap: 14px; align-items: center; }
  .live-head b { display: block; font-size: 17px; }
  .live-head small { color: var(--mute); font-variant-numeric: tabular-nums; }
  .pulse { width: 14px; height: 14px; border-radius: 50%; background: var(--blue); flex: none; box-shadow: 0 0 0 0 color-mix(in srgb, var(--blue) 45%, transparent); animation: pulse 1.6s ease-out infinite; }
  @keyframes pulse { to { box-shadow: 0 0 0 12px transparent; } }
  .sites { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 16px 0 12px; }
  .sites .lbl { font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: var(--mute); margin-right: 4px; }
  .site { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px 3px 3px; border: 1px solid var(--line-2); border-radius: 99px; font-size: 13px; font-weight: 600; animation: pop .35s ease-out; }
  .site i { width: 20px; height: 20px; border-radius: 50%; color: #fff; font-style: normal; font-size: 11px; display: grid; place-items: center; text-transform: uppercase; }
  .site.ghost { padding: 3px 10px; color: var(--mute); font-weight: 500; border-style: dashed; }
  @keyframes pop { from { opacity: 0; transform: scale(.85); } }
  .steps { list-style: none; margin: 0; padding: 12px 0 0; border-top: 1px solid var(--line); display: grid; gap: 4px; }
  .steps li { display: grid; grid-template-columns: 24px 1fr auto; gap: 10px; align-items: center; padding: 6px 8px; border-radius: 8px; color: var(--mute); font-size: 14px; animation: slide .35s ease-out; }
  .steps li.now { color: var(--ink); background: var(--blue-lt); font-weight: 600; }
  .steps li.now .ic { color: var(--blue); }
  .steps .ic svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; display: block; }
  .steps li[data-kind=found] .ic { color: var(--green); }
  .steps .txt { overflow-wrap: anywhere; }
  .steps time { font-size: 12px; color: var(--mute); font-weight: 400; font-variant-numeric: tabular-nums; }
  @keyframes slide { from { opacity: 0; transform: translateY(-6px); } }
  @media (prefers-reduced-motion: reduce) { .pulse, .site, .steps li { animation: none; } }
  .where { display: flex; justify-content: space-between; align-items: end; gap: 16px; flex-wrap: wrap; margin: 28px 0 8px; }
  .where h2 { font-size: 22px; } .where small { color: var(--mute); }
  .seg { display: flex; background: #fff; border: 1px solid var(--line-2); border-radius: 10px; padding: 3px; }
  .seg button { border: 0; background: none; padding: 7px 12px; border-radius: 7px; font-weight: 600; }
  .seg button.on { background: var(--blue); color: #fff; }
  .seg i { font-style: normal; opacity: .7; margin-left: 4px; }
  .note { font-size: 13px; color: var(--mute); margin: 4px 0; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 330px), 1fr)); gap: 16px; margin-top: 14px; }
  .card { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 16px; display: flex; flex-direction: column; gap: 12px; box-shadow: var(--shadow); }
  .top { display: flex; justify-content: space-between; gap: 10px; align-items: start; }
  .price { font-size: 24px; font-weight: 800; letter-spacing: -0.02em; }
  .addr { color: var(--ink-2); font-size: 14px; }
  .status { flex: none; font-size: 12px; font-weight: 700; padding: 3px 9px; border-radius: 99px; background: #e6f5ef; color: var(--green); }
  .status.rent { background: var(--blue-lt); color: var(--blue); }
  .facts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 0; padding: 10px 0; border-block: 1px solid var(--line); }
  .facts div { display: grid; } .facts dt { font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: var(--mute); }
  .facts dd { margin: 0; font-weight: 700; }
  .desc { margin: 0; color: var(--ink-2); font-size: 14px; line-height: 1.55; }
  .foot { margin-top: auto; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
  .src { font-size: 13px; color: var(--mute); }
  .empty { color: var(--mute); }
  @media (max-width: 600px) { .page { padding: 16px 12px 40px; } h1 { font-size: 26px; } .ask { flex-direction: column; } }
  `,
})
export class FindLead {
  lead = inject(LeadService);
  svc = inject(ListingService);
  /** Ticks every second while a search runs, for the timer. */
  private now = signal(Date.now());
  constructor() {
    const t = setInterval(() => this.lead.busy() && this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(t));
  }
  /** Newest step first, the last 7. */
  recent = computed(() => this.lead.steps().slice(-7).reverse());
  elapsed = computed(() => {
    const s = Math.max(0, Math.round((this.now() - this.lead.startedAt()) / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} elapsed`;
  });
  ago(st: LeadStep) {
    const s = Math.max(0, Math.round((this.now() - st.at) / 1000));
    return s < 5 ? 'now' : s < 60 ? `${s}s ago` : `${Math.floor(s / 60)}m ago`;
  }
  /** A steady colour per site name, for its letter badge. */
  tint(name: string) {
    let h = 0;
    for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return `hsl(${h} 55% 42%)`;
  }
  filters: { key: LeadFilter; label: string }[] = [{ key: 'all', label: 'All' }, { key: 'sale', label: 'For sale' }, { key: 'rent', label: 'For rent' }];

  price(c: LeadCard) {
    if (c.price == null) return 'Price on request';
    const s = (c.currency === 'USD' ? 'US$' : '$') + c.price.toLocaleString('en-US');
    return c.status === 'rent' ? s + '/mo' : s;
  }
}
