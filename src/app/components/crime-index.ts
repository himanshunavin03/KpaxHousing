import { Component, computed, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { CITY, CITY_AVG, CRIME_IS_SAMPLE, crimeFor, crimeLevel } from '../core/crime';

@Component({
  selector: 'kp-crime',
  imports: [DecimalPipe],
  template: `
  @let c = stats();
  <div class="top">
    <div class="score" [style.--c]="level().color">
      <b>{{ c.index }}</b><span>/100</span>
    </div>
    <div class="txt">
      <div class="lvl" [style.color]="level().color">{{ level().label }} crime</div>
      <p>{{ neighbourhood() }} is <b>{{ diffText() }}</b> the Winnipeg average ({{ CITY_AVG }}).
        @if (c.trend[2] < c.trend[0]) { Reported crime is down over the last 3 years. } @else { Reported crime is up over the last 3 years. }</p>
    </div>
  </div>

  <div class="gauge" aria-hidden="true">
    <div class="track"></div>
    <i class="avg" [style.left.%]="CITY_AVG"><span>City avg</span></i>
    <i class="me" [style.left.%]="c.index" [style.background]="level().color"></i>
    <div class="ends"><span>Lower crime</span><span>Higher crime</span></div>
  </div>

  <div class="rows">
    <div class="h"><span>Per 1,000 residents / year</span><span>{{ neighbourhood() }}</span><span>City</span></div>
    @for (r of rows(); track r.k) {
      <div class="r">
        <span>{{ r.k }}</span>
        <span class="v"><i [style.width.%]="r.pct" [style.background]="r.v > r.city ? '#e0601b' : '#0c8a66'"></i><b>{{ r.v | number:'1.1-1' }}</b></span>
        <span class="city">{{ r.city | number:'1.1-1' }}</span>
      </div>
    }
  </div>

  <div class="trend">
    <span>3-year trend</span>
    <div class="bars">
      @for (t of c.trend; track $index) {
        <div><i [style.height.%]="t" [style.background]="$index === 2 ? level().color : '#d7dbe2'"></i><small>{{ year - 2 + $index }}</small></div>
      }
    </div>
  </div>
  @if (sample) {
    <p class="fine">Sample figures for the Kpax template, not real crime statistics. Connect Winnipeg Police Service CrimeStat or City of Winnipeg Open Data in <code>core/crime.ts</code> before launch.</p>
  }
  `,
  styles: `
  .top { display: flex; gap: 18px; align-items: center; }
  .score { width: 92px; height: 92px; border-radius: 50%; display: grid; place-content: center; text-align: center; flex: none;
    background: conic-gradient(var(--c) calc(var(--p, 0) * 1%), #eef0f4 0); border: 8px solid color-mix(in srgb, var(--c) 18%, white); }
  .score b { font-size: 30px; font-weight: 800; line-height: 1; } .score span { font-size: 12px; color: var(--mute); }
  .lvl { font-size: 20px; font-weight: 800; } .txt p { margin: 4px 0 0; color: var(--ink-2); }
  .gauge { position: relative; margin: 24px 0 30px; height: 12px; }
  .track { position: absolute; inset: 0; border-radius: 6px; background: linear-gradient(90deg, #0c8a66, #c98a00 45%, #e0601b 70%, #c8102e); }
  .gauge i { position: absolute; top: -6px; width: 4px; height: 24px; translate: -50% 0; border-radius: 2px; }
  .gauge .avg { background: var(--ink); } .gauge .avg span { position: absolute; top: -20px; left: 50%; translate: -50% 0; font-size: 11px; font-style: normal; white-space: nowrap; color: var(--ink-2); font-weight: 600; }
  .gauge .me { width: 18px; height: 18px; top: -3px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 1px 4px rgb(0 0 0 / 30%); }
  .ends { position: absolute; top: 18px; left: 0; right: 0; display: flex; justify-content: space-between; font-size: 12px; color: var(--mute); }
  .rows { display: grid; gap: 8px; }
  .h, .r { display: grid; grid-template-columns: 1.2fr 1.6fr 60px; gap: 12px; align-items: center; font-size: 14px; }
  .h { font-size: 12px; color: var(--mute); font-weight: 600; } .h span:last-child, .city { text-align: right; color: var(--mute); }
  .v { display: flex; align-items: center; gap: 8px; } .v i { height: 8px; border-radius: 4px; display: block; min-width: 4px; } .v b { font-size: 13px; }
  .trend { display: flex; align-items: flex-end; gap: 16px; margin-top: 18px; font-size: 13px; color: var(--mute); font-weight: 600; }
  .bars { display: flex; gap: 10px; align-items: flex-end; height: 70px; }
  .bars div { display: grid; justify-items: center; height: 100%; grid-template-rows: 1fr auto; width: 34px; }
  .bars i { align-self: end; width: 100%; border-radius: 4px 4px 0 0; display: block; }
  .bars small { font-size: 11px; }
  .fine { color: var(--mute); font-size: 12px; margin: 14px 0 0; } .fine code { font-size: 11px; }
  `,
  host: { '[style.--p]': 'stats().index' },
})
export class CrimeIndex {
  neighbourhood = input.required<string>();
  CITY_AVG = CITY_AVG;
  sample = CRIME_IS_SAMPLE;
  year = new Date().getFullYear();
  stats = computed(() => crimeFor(this.neighbourhood()));
  level = computed(() => crimeLevel(this.stats().index));
  diffText = computed(() => {
    const d = Math.round(((this.stats().index - CITY_AVG) / CITY_AVG) * 100);
    return d === 0 ? 'about the same as' : `${Math.abs(d)}% ${d < 0 ? 'below' : 'above'}`;
  });
  rows = computed(() => {
    const c = this.stats();
    const list = [
      { k: 'Violent crime', v: c.violent, city: CITY.violent },
      { k: 'Property crime', v: c.property, city: CITY.property },
      { k: 'Break and enter', v: c.breakIns, city: CITY.breakIns },
      { k: 'Vehicle theft', v: c.vehicle, city: CITY.vehicle },
    ];
    return list.map(r => ({ ...r, pct: Math.min(100, (r.v / (r.city * 2)) * 100) }));
  });
}
