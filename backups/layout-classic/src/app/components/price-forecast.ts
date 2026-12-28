import { Component, computed, effect, input, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Listing } from '../core/models';
import { SPREAD, expectedRate, forecast } from '../core/forecast';

const W = 640, H = 260, PAD = { l: 64, r: 20, t: 18, b: 34 };

@Component({
  selector: 'kp-forecast',
  imports: [DecimalPipe],
  template: `
  @let l = listing();
  <div class="tiles">
    @for (y of milestones(); track y.year) {
      <div class="tile" [class.on]="y.year === pick()" (click)="pick.set(y.year)" (keydown.enter)="pick.set(y.year)" tabindex="0">
        <span>In {{ y.year }} years</span>
        <b>{{ fmt(y.mid) }}</b>
        <em [class.down]="y.mid < start()">{{ y.mid >= start() ? '▲' : '▼' }} {{ pct(y.mid) }}</em>
        <small>{{ fmt(y.low) }} – {{ fmt(y.high) }}</small>
      </div>
    }
  </div>

  <div class="chart">
    <svg [attr.viewBox]="'0 0 ' + W + ' ' + H" role="img" [attr.aria-label]="'Projected ' + (rent() ? 'rent' : 'value') + ' over ' + years() + ' years'">
      @for (g of grid(); track g.v) {
        <line [attr.x1]="PAD.l" [attr.x2]="W - PAD.r" [attr.y1]="g.y" [attr.y2]="g.y" class="grid" />
        <text [attr.x]="PAD.l - 8" [attr.y]="g.y + 4" class="ylab">{{ fmt(g.v) }}</text>
      }
      <path [attr.d]="band()" class="band" />
      <path [attr.d]="line('low')" class="edge" />
      <path [attr.d]="line('high')" class="edge" />
      <path [attr.d]="line('mid')" class="mid" />
      @for (p of pts(); track p.year) {
        @if (years() <= 10 || p.year % 3 === 0) { <text [attr.x]="x(p.year)" [attr.y]="H - 10" class="xlab">{{ p.year === 0 ? 'Today' : yearLabel(p.year) }}</text> }
        @if (p.year === 0 || p.year % 2 === 0) {
          <circle [attr.cx]="x(p.year)" [attr.cy]="y(p.mid)" [attr.r]="p.year === pick() ? 7 : 4.5" [class.sel]="p.year === pick()" class="dot" (click)="pick.set(p.year)" />
        }
      }
      @if (sel(); as s) {
        <g [attr.transform]="'translate(' + tipX(s.year) + ',' + (y(s.mid) - 46) + ')'">
          <rect width="150" height="36" rx="8" class="tip" />
          <text x="10" y="15" class="tip-t">{{ s.year === 0 ? 'Today' : 'In ' + s.year + ' years' }}</text>
          <text x="10" y="30" class="tip-v">{{ fmt(s.mid) }}{{ rent() ? '/mo' : '' }}</text>
        </g>
      }
    </svg>
    <div class="legend"><span><i class="m"></i>Expected</span><span><i class="b"></i>Likely range (low to high)</span></div>
  </div>

  <div class="ctl">
    <label class="field">Yearly growth: {{ rate() | number:'1.1-1' }}%
      <input type="range" min="-3" max="9" step="0.1" [value]="rate()" (input)="rate.set(+$any($event.target).value)">
    </label>
    <label class="field">Time span
      <select (change)="years.set(+$any($event.target).value)"><option value="6">6 years</option><option value="10" selected>10 years</option><option value="15">15 years</option></select>
    </label>
    <button class="btn sm" (click)="rate.set(base())">Reset to Kpax estimate ({{ base() | number:'1.1-1' }}%)</button>
  </div>
  <p class="fine">
    Projection only. It assumes {{ base() | number:'1.1-1' }}% yearly {{ rent() ? 'rent' : 'price' }} growth for {{ l.neighbourhood }} {{ l.type.toLowerCase() }}s
    (sample rate), with a range of {{ SPREAD.low }}% to +{{ SPREAD.high }}% around it. Markets can fall. This is not an appraisal or financial advice.
  </p>
  `,
  styles: `
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; margin-bottom: 14px; }
  .tile { border: 1px solid var(--line); border-radius: 12px; padding: 12px; display: grid; gap: 2px; cursor: pointer; transition: border-color .15s, box-shadow .15s; }
  .tile.on { border-color: var(--blue); box-shadow: inset 0 0 0 1px var(--blue); background: var(--blue-lt); }
  .tile span { font-size: 13px; color: var(--mute); font-weight: 600; } .tile b { font-size: 22px; font-weight: 800; letter-spacing: -0.02em; }
  .tile em { font-style: normal; font-weight: 700; font-size: 13px; color: var(--green); } .tile em.down { color: var(--red); }
  .tile small { color: var(--mute); font-size: 12px; }
  .chart { border: 1px solid var(--line); border-radius: 12px; padding: 10px 10px 6px; }
  svg { width: 100%; height: auto; display: block; font-family: Inter, sans-serif; }
  .grid { stroke: #e8ebf1; } .ylab { font-size: 11px; fill: var(--mute); text-anchor: end; } .xlab { font-size: 11px; fill: var(--mute); text-anchor: middle; }
  .band { fill: rgb(24 73 214 / 12%); } .edge { fill: none; stroke: rgb(24 73 214 / 35%); stroke-width: 1.5; stroke-dasharray: 4 4; }
  .mid { fill: none; stroke: var(--blue); stroke-width: 3; stroke-linejoin: round; }
  .dot { fill: #fff; stroke: var(--blue); stroke-width: 2.5; cursor: pointer; } .dot.sel { fill: var(--blue); }
  .tip { fill: var(--ink); } .tip-t { font-size: 11px; fill: #b9c0cc; } .tip-v { font-size: 14px; font-weight: 700; fill: #fff; }
  .legend { display: flex; gap: 18px; font-size: 13px; color: var(--ink-2); padding: 4px 6px 4px; }
  .legend i { display: inline-block; width: 14px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; }
  .legend .m { background: var(--blue); height: 3px; vertical-align: 3px; } .legend .b { background: rgb(24 73 214 / 18%); }
  .ctl { display: grid; grid-template-columns: 1fr 160px auto; gap: 14px; align-items: end; margin-top: 14px; }
  .ctl input[type=range] { padding: 0; accent-color: var(--blue); }
  .fine { color: var(--mute); font-size: 13px; margin: 10px 0 0; }
  @media (max-width: 700px) { .ctl { grid-template-columns: 1fr; } }
  `,
})
export class PriceForecast {
  listing = input.required<Listing>();
  W = W; H = H; PAD = PAD; SPREAD = SPREAD;
  base = computed(() => expectedRate(this.listing()));
  rate = signal(3);
  years = signal(10);
  pick = signal(4);
  rent = computed(() => this.listing().status === 'rent');
  start = computed(() => this.listing().price);
  pts = computed(() => forecast(this.start(), this.rate(), this.years()));
  milestones = computed(() => this.pts().filter(p => p.year > 0 && p.year % 2 === 0).slice(0, 5));
  sel = computed(() => this.pts().find(p => p.year === this.pick()) ?? null);

  private yMin = computed(() => Math.min(...this.pts().map(p => p.low)) * 0.97);
  private yMax = computed(() => Math.max(...this.pts().map(p => p.high)) * 1.02);
  x = (yr: number) => PAD.l + (yr / this.years()) * (W - PAD.l - PAD.r);
  y = (v: number) => PAD.t + (1 - (v - this.yMin()) / (this.yMax() - this.yMin())) * (H - PAD.t - PAD.b);
  tipX = (yr: number) => Math.min(W - PAD.r - 150, Math.max(PAD.l, this.x(yr) - 75));

  grid = computed(() => {
    const lo = this.yMin(), hi = this.yMax(), step = niceStep((hi - lo) / 4);
    const out: { v: number; y: number }[] = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push({ v, y: this.y(v) });
    return out;
  });
  line(k: 'low' | 'mid' | 'high') { return this.pts().map((p, i) => `${i ? 'L' : 'M'}${this.x(p.year).toFixed(1)},${this.y(p[k]).toFixed(1)}`).join(''); }
  band = computed(() => {
    const p = this.pts();
    const top = p.map((q, i) => `${i ? 'L' : 'M'}${this.x(q.year).toFixed(1)},${this.y(q.high).toFixed(1)}`).join('');
    const bot = [...p].reverse().map(q => `L${this.x(q.year).toFixed(1)},${this.y(q.low).toFixed(1)}`).join('');
    return top + bot + 'Z';
  });

  constructor() {
    effect(() => { this.rate.set(this.base()); });
  }

  fmt(v: number) {
    if (this.rent()) return '$' + Math.round(v).toLocaleString('en-US');
    return v >= 1e6 ? '$' + (v / 1e6).toFixed(2) + 'M' : '$' + Math.round(v / 1000).toLocaleString('en-US') + 'K';
  }
  pct(v: number) { const d = (v / this.start() - 1) * 100; return (d >= 0 ? '+' : '') + d.toFixed(1) + '%'; }
  yearLabel(y: number) { return String(new Date().getFullYear() + y); }
}

function niceStep(raw: number) {
  const p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * p;
}
