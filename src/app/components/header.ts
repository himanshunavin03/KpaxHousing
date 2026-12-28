import { Component, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ListingService } from '../core/listing.service';
import { ListingStatus } from '../core/models';

@Component({
  selector: 'kp-header',
  template: `
  <header>
    <nav class="left" aria-label="Main">
      <button [class.on]="svc.filters().status === 'sale'" (click)="go('sale')">Buy</button>
      <button [class.on]="svc.filters().status === 'rent'" (click)="go('rent')">Rent</button>
      <button [class.on]="svc.filters().status === 'sold'" (click)="go('sold')">Sold</button>
      <button (click)="modal.set('estimate')">Sell</button>
      <button (click)="modal.set('loan')">Home loans</button>
    </nav>
    <a class="logo" href="#" (click)="svc.reset()" aria-label="Kpax home">
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#1849d6"/><path d="M16 6 5 15h3v11h6v-7h4v7h6V15h3z" fill="#fff"/></svg>
      <span>Kpax</span>
    </a>
    <nav class="right" aria-label="Account">
      <a class="lead" href="#find-a-lead" [class.on]="svc.page() === 'lead'" [attr.aria-current]="svc.page() === 'lead' ? 'page' : null">Find a lead</a>
      <button class="agentbtn" (click)="modal.set('agent')">Find an agent</button>
      <button class="saved" [class.on]="svc.filters().savedOnly" (click)="svc.patch({ savedOnly: !svc.filters().savedOnly })">
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.5-9.2C1 8.4 3.2 5 6.6 5c2 0 3.4 1.1 4.4 2.5C12 6.1 13.4 5 15.4 5 18.8 5 21 8.4 19.5 11.8 17.5 16.4 12 21 12 21Z" fill="none" stroke="currentColor" stroke-width="2"/></svg>
        Saved homes @if (svc.saved().length) {<span class="n">{{ svc.saved().length }}</span>}
      </button>
      <button class="signin" (click)="modal.set('signin')">Sign in</button>
    </nav>
  </header>

  @if (modal()) {
    <div class="scrim" (click)="modal.set(null)">
      <div class="dlg" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
        <button class="x" aria-label="Close" (click)="modal.set(null)">×</button>
        @switch (modal()) {
          @case ('signin') {
            <h2>Welcome to Kpax</h2>
            <form (submit)="$event.preventDefault(); done('Sign-in is a demo. Connect your auth provider in header.ts.')">
              <label class="field">Email<input type="email" required placeholder="you@example.com" autocomplete="email"></label>
              <label class="field">Password<input type="password" required autocomplete="current-password"></label>
              <button class="btn primary block">Sign in</button>
            </form>
            <p class="fine">New to Kpax? <a href="#" (click)="$event.preventDefault(); done('Account creation is a demo.')">Create account</a></p>
          }
          @case ('estimate') {
            <h2>What’s my home worth?</h2>
            <p class="fine">Get an instant Kpax Estimate, then list with a local agent.</p>
            <label class="field">Neighbourhood
              <select #h (change)="est.set(calc(+h.value, +s.value, +b.value))">
                <option value="245">River Heights</option><option value="320">Exchange District</option><option value="255">Charleswood</option>
                <option value="270">Osborne Village</option><option value="240">Bridgwater</option><option value="265">Wolseley</option><option value="290">St. Vital</option>
              </select></label>
            <label class="field">Square feet<input #s type="number" value="1800" min="300" (input)="est.set(calc(+h.value, +s.value, +b.value))"></label>
            <label class="field">Bedrooms<select #b (change)="est.set(calc(+h.value, +s.value, +b.value))"><option>1</option><option>2</option><option selected>3</option><option>4</option><option>5</option></select></label>
            <div class="est"><span>Kpax Estimate (sample formula)</span><b>\${{ (est() ?? calc(245, 1800, 3)) | number:'1.0-0' }}</b></div>
            <button class="btn primary block" (click)="done('An agent will reach out (demo).')">Talk to a listing agent</button>
          }
          @case ('loan') {
            <h2>Get pre-qualified</h2>
            <p class="fine">See how much home you can afford in about 3 minutes.</p>
            <label class="field">Annual household income<input type="number" value="110000" #inc></label>
            <label class="field">Monthly debts<input type="number" value="600" #debt></label>
            <div class="est"><span>You could afford about</span><b>\${{ afford(+inc.value, +debt.value) | number:'1.0-0' }}</b></div>
            <button class="btn primary block" (click)="done('Pre-qualification is a demo.')">Start pre-qualification</button>
          }
          @case ('agent') {
            <h2>Find a local agent</h2>
            <p class="fine">Sample agents. Replace them with your team in data/listings.ts.</p>
            @for (a of agents; track a.name) {
              <div class="agent"><i [style.background]="a.c">{{ a.i }}</i><div><b>{{ a.name }}</b><span>{{ a.area }}</span></div>
                <button class="btn sm" (click)="done('Message sent to ' + a.name + ' (demo).')">Contact</button></div>
            }
          }
        }
      </div>
    </div>
  }
  `,
  styles: `
  :host { display: block; position: sticky; top: 0; z-index: 40; background: #fff; border-bottom: 1px solid var(--line); }
  header { height: var(--header); display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 0 20px; gap: 16px; }
  nav { display: flex; gap: 2px; align-items: center; }
  nav.right { justify-content: flex-end; }
  nav button { border: 0; background: none; padding: 9px 12px; border-radius: 8px; font-weight: 600; color: var(--ink); white-space: nowrap; display: flex; gap: 6px; align-items: center; }
  nav button:hover { background: var(--soft); color: var(--blue); }
  nav button.on, nav a.on { color: var(--blue); box-shadow: inset 0 -3px 0 var(--blue); border-radius: 0; }
  nav a.lead { padding: 9px 12px; border-radius: 8px; font-weight: 600; color: var(--ink); text-decoration: none; white-space: nowrap; }
  nav a.lead:hover { background: var(--soft); color: var(--blue); }
  .signin { border: 1px solid var(--line-2) !important; border-radius: 8px !important; margin-left: 6px; }
  .n { background: var(--red); color: #fff; font-size: 11px; border-radius: 10px; padding: 1px 6px; }
  .logo { display: flex; align-items: center; gap: 8px; text-decoration: none; color: var(--blue); font-weight: 800; font-size: 24px; letter-spacing: -0.03em; }
  @media (max-width: 1100px) { nav.left button:nth-child(n+4), nav.right .agentbtn { display: none; } }
  @media (max-width: 760px) {
    header { grid-template-columns: auto 1fr auto; padding: 0 12px; }
    .logo { order: -1; } nav.left { overflow-x: auto; } nav.right .saved { display: none; }
    nav button, nav a.lead { padding: 9px 8px; }
  }
  .scrim { position: fixed; inset: 0; background: rgb(15 20 35 / 55%); display: grid; place-items: center; z-index: 100; padding: 16px; }
  .dlg { background: #fff; border-radius: 14px; width: min(440px, 100%); padding: 28px; display: grid; gap: 14px; position: relative; box-shadow: var(--shadow-lg); }
  .dlg h2 { font-size: 24px; } .dlg form { display: grid; gap: 14px; }
  .x { position: absolute; top: 10px; right: 10px; width: 40px; height: 40px; border-radius: 50%; border: 0; background: var(--soft); font-size: 22px; }
  .fine { color: var(--mute); margin: 0; font-size: 14px; }
  .est { background: var(--blue-lt); border-radius: 10px; padding: 14px; display: grid; }
  .est span { font-size: 13px; color: var(--ink-2); } .est b { font-size: 28px; color: var(--blue); }
  .agent { display: flex; align-items: center; gap: 12px; padding: 8px 0; border-top: 1px solid var(--line); }
  .agent i { width: 44px; height: 44px; border-radius: 50%; color: #fff; display: grid; place-items: center; font-style: normal; font-weight: 700; flex: none; }
  .agent div { flex: 1; display: grid; } .agent span { color: var(--mute); font-size: 13px; }
  `,
  imports: [DecimalPipe],
})
export class Header {
  svc = inject(ListingService);
  modal = signal<null | 'signin' | 'estimate' | 'loan' | 'agent'>(null);
  est = signal<number | null>(null);
  agents = [
    { name: 'Dana Price', area: 'River Heights, Bridgwater', i: 'DP', c: '#1849d6' },
    { name: 'Leo Martins', area: 'Downtown and condos', i: 'LM', c: '#0c8a66' },
    { name: 'Priya Shah', area: 'Charleswood, Wolseley', i: 'PS', c: '#c2410c' },
  ];
  go(s: ListingStatus) { this.svc.patch({ status: s, savedOnly: false }); if (this.svc.page() === 'lead') location.hash = ''; }
  calc(perSqft: number, sqft: number, beds: number) { return Math.round(perSqft * (sqft || 0) * (1 + (beds - 3) * 0.03) / 1000) * 1000; }
  afford(income: number, debts: number) {
    const monthly = Math.max(0, income / 12 * 0.32 - debts * 0.5); const r = 0.0525 / 12, n = 300;
    return Math.round(monthly * (1 - Math.pow(1 + r, -n)) / r / 0.8 / 1000) * 1000;
  }
  done(msg: string) { this.modal.set(null); this.svc.notify(msg); }
}
