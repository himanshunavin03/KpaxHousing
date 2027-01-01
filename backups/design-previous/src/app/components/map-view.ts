import { Component, ElementRef, OnDestroy, afterNextRender, effect, inject, signal, untracked, viewChild } from '@angular/core';
import * as L from 'leaflet';
import { ListingService, fmtPrice, shortPrice } from '../core/listing.service';
import { PhotoService } from '../core/photo.service';
import { Listing } from '../core/models';
import { googleKeyFailed, hasGoogleKey, loadGoogleMaps } from '../core/google-maps';

const TILES = {
  // Free, no API key. For a busy public site use a paid tile provider (Mapbox, MapTiler, Stadia or Google).
  map: { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attr: '&copy; OpenStreetMap contributors', sub: '' },
  sat: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attr: 'Imagery &copy; Esri', sub: '' },
};

@Component({
  selector: 'kp-map',
  template: `
  <div #el class="map"></div>
  <label class="move"><input type="checkbox" [checked]="svc.searchAsMove()" (change)="svc.searchAsMove.set(!svc.searchAsMove())"> Search as I move the map</label>
  <div class="style" role="group" aria-label="Map style">
    <button [class.on]="mode() === 'map'" (click)="setMode('map')">Map</button>
    <button [class.on]="mode() === 'sat'" (click)="setMode('sat')">Satellite</button>
  </div>
  <button class="fit" (click)="fitAll()" title="Show all homes">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>
  </button>
  @if (offline() && engine() === 'leaflet') { <div class="off">Live map tiles load when the site is hosted on your domain. Showing a basic map.</div> }
  `,
  styles: `
  :host { display: block; position: relative; height: 100%; }
  .map { position: absolute; inset: 0; }
  .move { position: absolute; top: 12px; left: 50%; translate: -50% 0; z-index: 500; background: #fff; border-radius: 8px; padding: 8px 12px; box-shadow: var(--shadow); font-weight: 600; font-size: 14px; display: flex; gap: 8px; align-items: center; white-space: nowrap; cursor: pointer; }
  .move input { accent-color: var(--blue); width: 16px; height: 16px; }
  .style { position: absolute; left: 12px; top: 12px; z-index: 500; display: flex; background: #fff; border-radius: 8px; box-shadow: var(--shadow); overflow: hidden; }
  .style button { border: 0; background: #fff; padding: 0 12px; height: 36px; font-weight: 600; font-size: 13px; }
  .style button.on { background: var(--ink); color: #fff; }
  .fit { position: absolute; right: 10px; top: 92px; z-index: 500; width: 34px; height: 34px; border-radius: 4px; border: 2px solid rgb(0 0 0 / 20%); background: #fff; display: grid; place-items: center; }
  .off { position: absolute; left: 12px; bottom: 26px; z-index: 500; background: rgb(17 24 39 / 82%); color: #fff; font-size: 12px; padding: 6px 10px; border-radius: 6px; max-width: 70%; }
  @media (max-width: 760px) { .move { top: auto; bottom: 12px; } .style { top: 12px; } }
  `,
})
export class MapView implements OnDestroy {
  svc = inject(ListingService);
  photos = inject(PhotoService);
  el = viewChild.required<ElementRef<HTMLDivElement>>('el');
  mode = signal<'map' | 'sat'>('map');
  offline = signal(false);
  private map?: L.Map;
  private tiles?: L.TileLayer;
  private markers = new Map<string, L.Marker>();
  private extras?: L.LayerGroup;
  private lastQuery = '';
  /** Which map engine is drawing: Google Maps (when a key is set) or Leaflet + OpenStreetMap. */
  engine = signal<'leaflet' | 'google'>('leaflet');
  private ready = false;
  private g: any; private gmap: any; private info: any; private AME: any;
  private gmarkers = new Map<string, { m: any; el: HTMLElement }>();

  constructor() {
    afterNextRender(() => this.init());

    // pins follow the filtered set
    effect(() => {
      const list = this.svc.matching();
      if (!this.ready) return;
      untracked(() => this.syncPins(list));
    });
    // highlight hovered card's pin
    effect(() => {
      const id = this.svc.hoverId();
      for (const [k, m] of this.markers) m.getElement()?.classList.toggle('on', k === id);
      for (const [k, m] of this.gmarkers) { m.el.classList.toggle('on', k === id); m.m.zIndex = k === id ? 1000 : null; }
    });
    // AI search (and others) can ask the map to show every match
    effect(() => {
      if (!this.svc.fitTick() || !this.ready) return;
      untracked(() => this.fitAll());
    });
    // a new search query recentres the map
    effect(() => {
      const q = this.svc.filters().query;
      if (!this.ready || q === this.lastQuery) return;
      this.lastQuery = q;
      untracked(() => this.fitAll());
    });
    // a rejected Google key falls back to the free map
    effect(() => {
      if (googleKeyFailed() && this.engine() === 'google') untracked(() => {
        this.gmarkers.clear(); this.gmap = null; this.ready = false;
        const el = this.el().nativeElement; el.innerHTML = ''; el.removeAttribute('style');
        this.initLeaflet();
        this.svc.notify('Google Maps rejected the API key. Showing the free map. Check billing and key restrictions.');
      });
    });
  }

  private init() {
    if (!hasGoogleKey()) { this.initLeaflet(); return; }
    loadGoogleMaps().then(g => (g ? this.initGoogle(g) : this.initLeaflet())).catch(() => this.initLeaflet());
  }

  private report = () => {
    const el = this.el().nativeElement;
    if (!el.clientWidth || !el.clientHeight) { this.svc.bounds.set(null); return; }
    if (this.engine() === 'google') {
      const b = this.gmap?.getBounds(); if (!b) return;
      const ne = b.getNorthEast(), sw = b.getSouthWest();
      this.svc.bounds.set({ north: ne.lat(), south: sw.lat(), east: ne.lng(), west: sw.lng() });
    } else if (this.map) {
      const b = this.map.getBounds();
      this.svc.bounds.set({ north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() });
    }
  };

  private watchSize() {
    const el = this.el().nativeElement;
    let wasHidden = !el.clientWidth;
    new ResizeObserver(() => {
      this.map?.invalidateSize();
      const hidden = !el.clientWidth;
      if (wasHidden && !hidden) this.fitAll(false);
      wasHidden = hidden;
      this.report();
    }).observe(el);
  }

  private async initGoogle(g: any) {
    this.g = g;
    const { AdvancedMarkerElement } = await g.maps.importLibrary('marker');
    this.AME = AdvancedMarkerElement;
    this.gmap = new g.maps.Map(this.el().nativeElement, {
      center: { lat: 49.87, lng: -97.17 }, zoom: 11, mapId: 'DEMO_MAP_ID', clickableIcons: false, gestureHandling: 'greedy',
      mapTypeControl: false, fullscreenControl: false, streetViewControl: true,
      zoomControlOptions: { position: g.maps.ControlPosition.RIGHT_TOP },
      streetViewControlOptions: { position: g.maps.ControlPosition.RIGHT_TOP },
    });
    this.info = new g.maps.InfoWindow({ headerDisabled: true });
    this.engine.set('google');
    this.ready = true;
    this.setMode(this.mode());
    this.syncPins(this.svc.matching());
    this.fitAll(false);
    this.gmap.addListener('idle', this.report);
    this.watchSize();
  }

  private initLeaflet() {
    this.engine.set('leaflet');
    const map = (this.map = L.map(this.el().nativeElement, { zoomControl: true, attributionControl: true, zoomSnap: 0.5 }));
    map.zoomControl.setPosition('topright');
    this.ready = true;
    this.setMode(this.mode());
    this.syncPins(this.svc.matching());
    this.fitAll(false);
    map.on('moveend', this.report);
    this.report();
    this.watchSize();
  }

  setMode(m: 'map' | 'sat') {
    this.mode.set(m);
    if (this.engine() === 'google') { this.gmap?.setMapTypeId(m === 'sat' ? 'hybrid' : 'roadmap'); return; }
    if (!this.map) return;
    this.tiles?.remove();
    const t = TILES[m];
    let errors = 0;
    this.tiles = L.tileLayer(t.url, { attribution: t.attr, subdomains: t.sub || 'abc', maxZoom: 19, detectRetina: false })
      .on('tileerror', () => { if (++errors === 3) this.goOffline(); })
      .addTo(this.map);
  }

  /** When tiles are blocked (e.g. inside a sandboxed preview), draw a simple base map instead. */
  private goOffline() {
    if (this.offline() || !this.map) return;
    this.offline.set(true);
    this.map.getContainer().classList.add('no-tiles');
    const g = (this.extras = L.layerGroup().addTo(this.map));
    const water = { color: '#9cc9ea', weight: 16, opacity: 1, lineCap: 'round' as const };
    L.polyline([[49.99, -97.07], [49.95, -97.1], [49.92, -97.115], [49.9, -97.124], [49.887, -97.131], [49.875, -97.124], [49.86, -97.128], [49.845, -97.117], [49.83, -97.122], [49.81, -97.135], [49.78, -97.13]], water).addTo(g);
    L.polyline([[49.887, -97.131], [49.883, -97.145], [49.877, -97.16], [49.873, -97.18], [49.872, -97.2], [49.867, -97.22], [49.862, -97.25], [49.865, -97.29]], { ...water, weight: 11 }).addTo(g);
    const road = { color: '#fff', weight: 6, opacity: 1 };
    for (const lat of [49.80, 49.83, 49.857, 49.88, 49.905]) L.polyline([[lat, -97.32], [lat, -97.05]], road).addTo(g);
    for (const lng of [-97.27, -97.22, -97.18, -97.14, -97.1]) L.polyline([[49.76, lng], [49.95, lng]], road).addTo(g);
    L.polygon([[49.86, -97.245], [49.86, -97.215], [49.845, -97.215], [49.845, -97.245]], { color: '#b9dca4', fillColor: '#c6e3b3', fillOpacity: 1, weight: 0 }).addTo(g);
    for (const l of this.svc.all()) {
      L.marker([l.lat + 0.006, l.lng], { icon: L.divIcon({ className: 'kp-hood', html: l.neighbourhood, iconSize: undefined }), interactive: false }).addTo(g);
    }
    for (const m of this.markers.values()) m.setZIndexOffset(1000);
  }

  private syncPins(list: Listing[]) {
    if (this.engine() === 'google') { this.syncGooglePins(list); return; }
    const map = this.map!;
    const keep = new Set(list.map(l => l.id));
    for (const [id, m] of this.markers) if (!keep.has(id)) { m.remove(); this.markers.delete(id); }
    for (const l of list) {
      if (this.markers.has(l.id)) continue;
      const icon = L.divIcon({ className: `kp-pin ${l.status}`, html: `<div class="kp-pin__b">${shortPrice(l)}</div>`, iconSize: undefined });
      const m = L.marker([l.lat, l.lng], { icon, riseOnHover: true, keyboard: true, title: l.street }).addTo(map);
      m.bindPopup(() => this.popup(l), { closeButton: false, offset: [0, -30], autoPanPadding: [40, 80] });
      m.on('mouseover', () => this.svc.hoverId.set(l.id));
      m.on('mouseout', () => this.svc.hoverId.set(null));
      m.on('popupopen', () => this.photos.want(l, 0));
      this.markers.set(l.id, m);
    }
  }

  private syncGooglePins(list: Listing[]) {
    const keep = new Set(list.map(l => l.id));
    for (const [id, m] of this.gmarkers) if (!keep.has(id)) { m.m.map = null; this.gmarkers.delete(id); }
    for (const l of list) {
      if (this.gmarkers.has(l.id)) continue;
      const el = document.createElement('div');
      el.className = `kp-pin g ${l.status}`;
      const b = document.createElement('div'); b.className = 'kp-pin__b'; b.textContent = shortPrice(l); el.append(b);
      const m = new this.AME({ map: this.gmap, position: { lat: l.lat, lng: l.lng }, content: el, title: l.street });
      m.addListener('click', () => {
        this.photos.want(l, 0);
        this.info.setContent(this.popup(l));
        this.info.open({ anchor: m, map: this.gmap });
      });
      el.addEventListener('mouseenter', () => this.svc.hoverId.set(l.id));
      el.addEventListener('mouseleave', () => this.svc.hoverId.set(null));
      this.gmarkers.set(l.id, { m, el });
    }
  }

  private popup(l: Listing) {
    const el = document.createElement('div');
    el.className = 'kp-pop';
    const src = this.photos.photos(l)[0];
    const img = src ? document.createElement('img') : document.createElement('div');
    if (src) { (img as HTMLImageElement).src = src; (img as HTMLImageElement).alt = l.street; } else img.className = 'ph';
    const b = document.createElement('div'); b.className = 'b';
    const price = document.createElement('b'); price.textContent = fmtPrice(l);
    const facts = document.createElement('span'); facts.textContent = `${l.beds} bds · ${l.baths} ba · ${l.sqft.toLocaleString()} sqft`;
    const addr = document.createElement('span'); addr.textContent = `${l.street}, ${l.neighbourhood}`;
    b.append(price, facts, addr); el.append(img, b);
    el.addEventListener('click', () => this.svc.openListing(l.id));
    return el;
  }

  fitAll(animate = true) {
    const list = this.svc.matching();
    if (!list.length) return;
    if (this.engine() === 'google') {
      if (!this.gmap) return;
      const b = new this.g.maps.LatLngBounds();
      for (const l of list) b.extend({ lat: l.lat, lng: l.lng });
      this.gmap.fitBounds(b, 60);
      this.g.maps.event.addListenerOnce(this.gmap, 'idle', () => { if (this.gmap.getZoom() > 15) this.gmap.setZoom(15); });
      return;
    }
    if (!this.map) return;
    this.map.fitBounds(L.latLngBounds(list.map(l => [l.lat, l.lng] as [number, number])), { padding: [60, 60], maxZoom: 15, animate });
  }

  ngOnDestroy() { this.map?.remove(); }
}
