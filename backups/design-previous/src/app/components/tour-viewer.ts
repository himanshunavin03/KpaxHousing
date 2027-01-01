import { Component, ElementRef, OnDestroy, afterNextRender, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import * as THREE from 'three';
import { Listing } from '../core/models';
import { PhotoService, SHOT_LABELS } from '../core/photo.service';
import { ROOMS, RoomKey, buildShot, disposeScene, makeRenderer } from '../core/scenes';
import { bearing, hasGoogleKey, loadGoogleMaps } from '../core/google-maps';

export type TourTab = 'photos' | '3d' | 'street' | '360' | 'matterport';

/** Walkable area per room (half-width x, half-depth z) and street limits. */
const LIMITS: Record<RoomKey, { x: [number, number]; z: [number, number] }> = {
  living: { x: [-2.6, 2.6], z: [-0.4, 2.3] },
  kitchen: { x: [-2.3, 2.6], z: [1.3, 2.2] },
  bedroom: { x: [-2.0, 2.1], z: [0.4, 2.0] },
  street: { x: [-45, 45], z: [9.6, 18.6] },
};

@Component({
  selector: 'kp-tour',
  template: `
  <div class="lb" role="dialog" aria-modal="true" aria-label="Photos and tours">
    <div class="top">
      <div class="tabs" role="tablist">
        <button role="tab" [attr.aria-selected]="tab() === 'photos'" (click)="tab.set('photos')">Photos</button>
        @if (listing().tour3d) { <button role="tab" [attr.aria-selected]="tab() === '3d'" (click)="tab.set('3d')">3D tour</button> }
        <button role="tab" [attr.aria-selected]="tab() === 'street'" (click)="tab.set('street')">Street view</button>
        <button role="tab" [attr.aria-selected]="tab() === '360'" (click)="tab.set('360')">360° photos</button>
        <button role="tab" [attr.aria-selected]="tab() === 'matterport'" (click)="tab.set('matterport')">Matterport</button>
      </div>
      <span class="addr">{{ listing().street }}</span>
      <button class="x" aria-label="Close" (click)="closed.emit()">×</button>
    </div>

    @switch (tab()) {
      @case ('photos') {
        <div class="stage photo">
          @if (photoList()[pi()]) { <img [src]="photoList()[pi()]" [alt]="labels[pi()] || 'Photo'"> } @else { <div class="wait">Preparing photo…</div> }
          <button class="arrow l" aria-label="Previous" (click)="stepPhoto(-1)">‹</button>
          <button class="arrow r" aria-label="Next" (click)="stepPhoto(1)">›</button>
          <div class="cap">{{ pi() + 1 }} of {{ count() }} · {{ labels[pi()] || '' }}</div>
        </div>
        <div class="thumbs">
          @for (n of thumbs(); track $index) {
            <button [class.on]="$index === pi()" (click)="pi.set($index)" [attr.aria-label]="'Photo ' + ($index + 1)">
              @if (photoList()[$index]) { <img [src]="photoList()[$index]" alt=""> }
            </button>
          }
        </div>
      }
      @case ('360') {
        <div class="stage">
          @if (pano()) { <div #cv class="cv"></div> <div class="hint">Drag to look around · scroll to zoom</div> }
          @else {
            <div class="empty">
              <h3>360° photos</h3>
              <p>This listing doesn’t have 360° photos yet. Add equirectangular (2:1) photo links to <code>panoramas</code> in the listing data, or try one from your device.</p>
              <label class="btn primary">Open a 360° photo<input type="file" accept="image/jpeg,image/png,image/webp" (change)="loadFile($event)" hidden></label>
            </div>
          }
          @if (listing().panoramas.length > 1) {
            <div class="rooms">@for (p of listing().panoramas; track p.url) { <button [class.on]="pano() === p.url" (click)="pano.set(p.url)">{{ p.room }}</button> }</div>
          }
        </div>
      }
      @case ('matterport') {
        <div class="stage">
          @if (mpUrl()) { <iframe [src]="mpUrl()" allow="xr-spatial-tracking; fullscreen" allowfullscreen title="Matterport 3D tour"></iframe> }
          @else {
            <div class="empty">
              <h3>Matterport 3D tour</h3>
              <p>Paste a Matterport share link (my.matterport.com/show/?m=…) to preview it here. Save the model id in the listing’s <code>matterportId</code> to show it for everyone.</p>
              <form class="mp" (submit)="$event.preventDefault(); setMp(mp.value)"><input #mp placeholder="https://my.matterport.com/show/?m=…" aria-label="Matterport link"><button class="btn primary">Preview</button></form>
              @if (mpErr()) { <p class="err">{{ mpErr() }}</p> }
            </div>
          }
        </div>
      }
      @default {
        <div class="stage">
          <div #cv class="cv" tabindex="0" aria-label="3D view. Drag or use arrow keys to look, W and S to walk."></div>
          @if (googleStreet()) {
            <div #sv class="sv"></div>
            @if (gsv() === 'loading') { <div class="hint">Loading Google Street View…</div> }
            @else { <div class="hint gs">Google Street View near this address{{ listing().sample ? ' (sample address)' : '' }}</div> }
          }
          @if (!googleStreet()) {
          <div class="hint">{{ tab() === 'street' ? 'Hold the arrows (or arrow keys) to walk along the street · drag to look' : panoMode() ? 'Live 360° view · hold the arrows (or arrow keys) to look around · drag works too' : 'Hold ▲▼ to walk, ◀▶ to turn (or arrow keys / WASD) · drag to look' }}</div>
          <div class="pad" role="group" aria-label="Move">
            @for (b of padButtons(); track b.k) {
              <button [class]="'pb ' + b.k" [attr.aria-label]="b.label"
                (pointerdown)="hold(b.k, $event)" (pointerup)="release(b.k)" (pointerleave)="release(b.k)" (pointercancel)="release(b.k)"
                (keydown.enter)="nudge(b.k)" (keydown.space)="nudge(b.k)" (contextmenu)="$event.preventDefault()">{{ b.icon }}</button>
            }
          </div>
          }
          <div class="zoom" [hidden]="googleStreet()"><button aria-label="Zoom in" (click)="zoom(-8)">+</button><button aria-label="Zoom out" (click)="zoom(8)">−</button></div>
          @if (tab() === '3d' && hasPanos()) {
            <div class="rooms">
              @for (p of listing().panoramas; track p.url) {
                <button [class.on]="pano() === p.url" (click)="pano.set(p.url)"><span>◉ {{ p.room }}</span></button>
              }
            </div>
          } @else if (tab() === '3d') {
            <div class="rooms">
              @for (r of rooms3d; track r.key; let i = $index) {
                <button [class.on]="room() === r.key" (click)="go(r.key)">
                  @if (photoList()[i + 1]) { <img [src]="photoList()[i + 1]" alt=""> }<span>{{ r.label }}</span>
                </button>
              }
            </div>
          }
          @if (glErr()) { <div class="empty over"><p>3D needs WebGL, which this browser has turned off.</p></div> }
        </div>
      }
    }
  </div>
  `,
  styles: `
  .lb { position: fixed; inset: 0; z-index: 200; background: #0d1117; color: #fff; display: grid; grid-template-rows: auto 1fr auto; }
  .top { display: flex; align-items: center; gap: 12px; padding: 10px 12px 10px 16px; border-bottom: 1px solid #222a35; }
  .tabs { display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; }
  .tabs button { border: 0; background: none; color: #b8c0cc; font-weight: 600; padding: 0 14px; height: 40px; border-radius: 8px; white-space: nowrap; }
  .tabs button[aria-selected=true] { background: #fff; color: #0d1117; }
  .addr { margin-left: auto; color: #9aa3b0; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .x { width: 44px; height: 44px; border-radius: 50%; border: 0; background: #222a35; color: #fff; font-size: 24px; flex: none; }
  .stage { position: relative; overflow: hidden; min-height: 0; }
  .stage.photo { display: grid; place-items: center; }
  .stage.photo img { max-width: 100%; max-height: 100%; object-fit: contain; }
  .wait { color: #9aa3b0; }
  .arrow { position: absolute; top: 50%; translate: 0 -50%; width: 52px; height: 52px; border-radius: 50%; border: 0; background: rgb(255 255 255 / 92%); color: #111; font-size: 30px; }
  .arrow.l { left: 16px; } .arrow.r { right: 16px; }
  .cap { position: absolute; bottom: 12px; left: 50%; translate: -50% 0; background: rgb(0 0 0 / 60%); padding: 6px 12px; border-radius: 99px; font-size: 13px; }
  .thumbs { display: flex; gap: 8px; padding: 10px 16px 14px; overflow-x: auto; justify-content: center; }
  .thumbs button { flex: none; width: 96px; height: 64px; border-radius: 6px; overflow: hidden; border: 2px solid transparent; padding: 0; background: #222a35; opacity: .65; }
  .thumbs button.on { border-color: #fff; opacity: 1; } .thumbs img { width: 100%; height: 100%; object-fit: cover; }
  .cv { position: absolute; inset: 0; cursor: grab; touch-action: none; outline: none; } .cv:active { cursor: grabbing; }
  .hint { position: absolute; left: 16px; top: 14px; background: rgb(0 0 0 / 55%); padding: 6px 10px; border-radius: 8px; font-size: 13px; pointer-events: none; }
  .pad { position: absolute; right: 18px; bottom: 120px; display: grid; grid-template-columns: repeat(3, 48px); grid-template-rows: repeat(2, 48px); gap: 6px; z-index: 2; }
  .pad .fwd { grid-column: 2; grid-row: 1; } .pad .left { grid-column: 1; grid-row: 2; } .pad .back { grid-column: 2; grid-row: 2; } .pad .right { grid-column: 3; grid-row: 2; }
  .pad button { width: 48px !important; height: 48px !important; border-radius: 12px !important; touch-action: none; user-select: none; -webkit-user-select: none; }
  .pad button:active { background: #fff; transform: scale(.94); }
  .pad button, .zoom button { width: 44px; height: 44px; border-radius: 50%; border: 0; background: rgb(255 255 255 / 90%); color: #111; font-size: 16px; box-shadow: 0 2px 8px rgb(0 0 0 / 35%); }
  .zoom { position: absolute; right: 18px; top: 14px; display: grid; gap: 6px; } .zoom button { font-size: 22px; }
  .rooms { position: absolute; left: 0; right: 0; bottom: 0; display: flex; gap: 10px; padding: 14px 16px; overflow-x: auto; background: linear-gradient(transparent, rgb(0 0 0 / 70%)); }
  .rooms button { flex: none; border: 2px solid transparent; background: #222a35; color: #fff; border-radius: 8px; padding: 0; overflow: hidden; display: grid; width: 132px; text-align: left; font-weight: 600; font-size: 13px; }
  .rooms button img { width: 100%; height: 70px; object-fit: cover; display: block; } .rooms button span { padding: 6px 8px; }
  .rooms button.on { border-color: #fff; }
  .sv { position: absolute; inset: 0; z-index: 1; background: #0d1117; } .hint.gs { z-index: 2; left: auto; right: 70px; top: 14px; }
  iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
  .empty { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; gap: 14px; padding: 24px; max-width: 560px; margin: auto; }
  .empty.over { background: #0d1117; } .empty p { color: #b8c0cc; margin: 0; } .empty code { color: #fff; }
  .mp { display: flex; gap: 8px; } .mp input { flex: 1; height: 44px; border-radius: 8px; border: 1px solid #3a4452; background: #161b22; color: #fff; padding: 0 12px; font-size: 16px; }
  .err { color: #ff8a8a !important; }
  @media (max-width: 760px) { .addr { display: none; } .pad { bottom: 110px; right: 10px; } .rooms button { width: 110px; } }
  `,
})
export class TourViewer implements OnDestroy {
  listing = input.required<Listing>();
  start = input<TourTab>('photos');
  startPhoto = input(0);
  closed = output<void>();
  private photos = inject(PhotoService);
  private san = inject(DomSanitizer);
  labels = SHOT_LABELS;
  rooms3d = ROOMS.filter(r => r.key !== 'street');

  tab = signal<TourTab>('photos');
  pi = signal(0);
  room = signal<RoomKey>('living');
  pano = signal<string | null>(null);
  mpId = signal<string | null>(null);
  mpErr = signal('');
  glErr = signal(false);
  cv = viewChild<ElementRef<HTMLDivElement>>('cv');

  photoList = computed(() => this.photos.photos(this.listing()));
  /** Google Street View state for the Street view tab (used when a Google Maps key is set). */
  gsv = signal<'off' | 'loading' | 'ok' | 'none'>('off');
  googleStreet = computed(() => this.tab() === 'street' && (this.gsv() === 'loading' || this.gsv() === 'ok'));
  sv = viewChild<ElementRef<HTMLDivElement>>('sv');
  private svPano: any = null;
  /** Movement pad: walk/turn in 3D rooms, walk/strafe on the street, look around in 360° photos. */
  padButtons = computed(() => {
    const pano = this.panoMode(), street = this.tab() === 'street';
    return [
      { k: 'fwd', icon: '▲', label: pano ? 'Look up' : 'Walk forward' },
      { k: 'left', icon: '◀', label: pano ? 'Look left' : street ? 'Walk left along the street' : 'Turn left' },
      { k: 'back', icon: '▼', label: pano ? 'Look down' : 'Walk back' },
      { k: 'right', icon: '▶', label: pano ? 'Look right' : street ? 'Walk right along the street' : 'Turn right' },
    ];
  });
  private held = new Set<string>();
  hasPanos = computed(() => this.listing().panoramas.length > 0);
  /** True while a real 360° photo is on screen (look around only, no walking). */
  panoMode = computed(() => this.tab() === '360' || (this.tab() === '3d' && this.hasPanos()));
  count = computed(() => this.photos.count(this.listing()));
  thumbs = computed(() => new Array(this.count()));
  mpUrl = computed<SafeResourceUrl | null>(() => {
    const id = this.mpId();
    return id ? this.san.bypassSecurityTrustResourceUrl(`https://my.matterport.com/show/?m=${id}&play=1&qs=1`) : null;
  });

  private gl: ReturnType<typeof makeRenderer> | null = null;
  private scene: THREE.Scene | null = null;
  private cam = new THREE.PerspectiveCamera(70, 1, 0.05, 600);
  private raf = 0;
  private yaw = 0; private pitch = 0; private idle = 0;
  private ro?: ResizeObserver;
  private host?: HTMLElement;
  private panoTex?: THREE.Texture;
  private keys = (e: KeyboardEvent) => this.onKey(e);

  constructor() {
    afterNextRender(() => {
      this.tab.set(this.start());
      this.pi.set(this.startPhoto());
      const l = this.listing();
      this.photos.wantAll(l);
      if (l.matterportId) this.mpId.set(l.matterportId);
      if (l.panoramas.length) this.pano.set(l.panoramas[0].url);
      window.addEventListener('keydown', this.keys);
      window.addEventListener('keyup', this.keysUp);
      window.addEventListener('blur', this.blur);
    });
    this.cam.rotation.order = 'YXZ';
    // (re)attach the WebGL canvas whenever a 3D surface is on screen
    effect(() => {
      const el = this.cv()?.nativeElement;
      const tab = this.tab();
      const pano = this.pano();
      untracked(() => {
        if (tab !== 'street' && this.gsv() !== 'off') { this.gsv.set('off'); this.svPano = null; }
        if (!el) { this.stop(); return; }
        if ((tab === '360' || (tab === '3d' && this.hasPanos())) && pano) this.showPano(el, pano);
        else if (tab === 'street') { if (hasGoogleKey() && this.gsv() !== 'none') this.openStreetView(); else this.show3d(el, 'street'); }
        else if (tab === '3d') this.show3d(el, this.room() === 'street' ? 'living' : this.room());
      });
    });
  }

  /** Real Google Street View at the listing's location; falls back to the 3D street if none is found. */
  private async openStreetView() {
    if (this.gsv() === 'loading' || this.gsv() === 'ok') return;
    this.stop();
    this.gsv.set('loading');
    const fallback = () => {
      this.gsv.set('none');
      const el = this.cv()?.nativeElement;
      if (el && this.tab() === 'street') this.show3d(el, 'street');
    };
    const g = await loadGoogleMaps();
    await new Promise(r => setTimeout(r, 60));
    const host = this.sv()?.nativeElement;
    if (!g || !host || this.tab() !== 'street') { fallback(); return; }
    const l = this.listing();
    new g.maps.StreetViewService().getPanorama(
      { location: { lat: l.lat, lng: l.lng }, radius: 150, source: g.maps.StreetViewSource.OUTDOOR },
      (data: any, status: string) => {
        if (status !== 'OK' || this.tab() !== 'street' || !this.sv()) { fallback(); return; }
        const at = data.location.latLng;
        this.svPano = new g.maps.StreetViewPanorama(this.sv()!.nativeElement, {
          pano: data.location.pano, pov: { heading: bearing({ lat: at.lat(), lng: at.lng() }, l), pitch: 4 }, zoom: 0,
          addressControl: false, fullscreenControl: false, motionTracking: false, motionTrackingControl: false, enableCloseButton: false,
        });
        this.gsv.set('ok');
      });
  }

  stepPhoto(d: number) { const n = this.count(); this.pi.set((this.pi() + d + n) % n); }
  go(r: RoomKey) { const el = this.cv()?.nativeElement; if (el) this.show3d(el, r); }

  setMp(v: string) {
    const m = v.trim().match(/[?&]m=([A-Za-z0-9]{6,20})/) || v.trim().match(/^([A-Za-z0-9]{6,20})$/);
    if (!m) { this.mpErr.set('That doesn’t look like a Matterport link. It should contain “?m=” followed by the model id.'); return; }
    this.mpErr.set(''); this.mpId.set(m[1]);
  }
  loadFile(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) this.pano.set(URL.createObjectURL(f));
  }

  /* ---------- WebGL ---------- */
  private ensureGl(el: HTMLElement) {
    if (!this.gl) {
      try { this.gl = makeRenderer(); this.gl.renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); }
      catch { this.glErr.set(true); return false; }
      this.bindInput(this.gl.renderer.domElement);
    }
    if (this.host !== el) {
      this.host = el; el.appendChild(this.gl.renderer.domElement);
      this.ro?.disconnect(); this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(el);
      this.fit();
    }
    return true;
  }
  private fit() {
    if (!this.gl || !this.host) return;
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.gl.renderer.setSize(w, h, false);
    const c = this.gl.renderer.domElement; c.style.width = '100%'; c.style.height = '100%';
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  private swap(s: THREE.Scene) {
    if (this.scene) disposeScene(this.scene);
    this.scene = s;
  }
  private show3d(el: HTMLElement, r: RoomKey) {
    if (!this.ensureGl(el)) return;
    this.room.set(r); this.held.clear();
    const shot = buildShot(this.listing(), r);
    shot.scene.environment = this.gl!.env;
    shot.scene.environmentIntensity = r === 'street' ? 0.5 : 0.35;
    this.swap(shot.scene);
    if (r === 'street') { this.cam.position.set(0, 1.65, 13.5); this.yaw = 0; this.pitch = 0.08; this.cam.fov = 62; }
    else { this.cam.position.copy(shot.pos); this.yaw = shot.yaw; this.pitch = shot.pitch * 0.6; this.cam.fov = 72; }
    this.cam.updateProjectionMatrix(); this.idle = 0; this.loop();
  }
  private showPano(el: HTMLElement, url: string) {
    this.held.clear();
    if (!this.ensureGl(el)) return;
    const s = new THREE.Scene();
    const geo = new THREE.SphereGeometry(300, 64, 40); geo.scale(-1, 1, 1);
    this.panoTex?.dispose();
    const tex = (this.panoTex = new THREE.TextureLoader().load(url));
    tex.colorSpace = THREE.SRGBColorSpace;
    s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex })));
    this.swap(s);
    this.cam.position.set(0, 0, 0); this.yaw = 0; this.pitch = 0; this.cam.fov = 75; this.cam.updateProjectionMatrix();
    this.idle = 0; this.loop();
  }
  private loop() {
    if (this.raf) return;
    let last = performance.now();
    const tick = () => {
      this.raf = requestAnimationFrame(tick);
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (!this.gl || !this.scene) return;
      this.applyHeld(dt);
      if (++this.idle > 240 && this.tab() !== 'street') this.yaw += 0.0012;
      this.cam.rotation.set(this.pitch, this.yaw, 0);
      this.gl.renderer.render(this.scene, this.cam);
    };
    tick();
  }
  private stop() { cancelAnimationFrame(this.raf); this.raf = 0; this.host = undefined; }

  private bindInput(c: HTMLCanvasElement) {
    let d: { x: number; y: number; yaw: number; pitch: number } | null = null;
    c.addEventListener('pointerdown', e => { d = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch }; c.setPointerCapture(e.pointerId); this.idle = 0; });
    c.addEventListener('pointermove', e => {
      if (!d) return;
      const k = this.cam.fov / 70;
      this.yaw = d.yaw + (e.clientX - d.x) * 0.005 * k;
      this.pitch = Math.max(-1.2, Math.min(1.2, d.pitch + (e.clientY - d.y) * 0.004 * k));
    });
    c.addEventListener('pointerup', () => (d = null));
    c.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY * 0.03); }, { passive: false });
  }
  zoom(dv: number) { this.cam.fov = Math.max(30, Math.min(90, this.cam.fov + dv)); this.cam.updateProjectionMatrix(); this.idle = 0; }
  turn(a: number) { this.yaw += a; this.idle = 0; }

  /* ---------- movement: hold a pad button or key to keep moving ---------- */
  hold(k: string, e?: PointerEvent) {
    e?.preventDefault();
    try { (e?.target as HTMLElement)?.setPointerCapture?.(e!.pointerId); } catch { /* not capturable */ }
    this.held.add(k); this.idle = 0;
  }
  release(k: string) { this.held.delete(k); }
  /** One step for keyboard users of the pad buttons. */
  nudge(k: string) { this.held.add(k); this.applyHeld(0.3); this.held.delete(k); }

  /** dt = seconds since the last frame, so speed is the same on fast and slow computers. */
  private applyHeld(dt: number) {
    const h = this.held;
    if (!h.size) return;
    this.idle = 0;
    if (this.panoMode()) {
      const look = 1.3 * dt;
      if (h.has('left') || h.has('turnL')) this.yaw += look;
      if (h.has('right') || h.has('turnR')) this.yaw -= look;
      if (h.has('fwd')) this.pitch = Math.min(1.2, this.pitch + look * 0.7);
      if (h.has('back')) this.pitch = Math.max(-1.2, this.pitch - look * 0.7);
      return;
    }
    const street = this.room() === 'street';
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);   // forward
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);    // right
    let mx = 0, mz = 0;
    if (h.has('fwd')) { mx += fx; mz += fz; }
    if (h.has('back')) { mx -= fx; mz -= fz; }
    if (street) {
      if (h.has('left')) { mx -= rx; mz -= rz; }
      if (h.has('right')) { mx += rx; mz += rz; }
    } else {
      if (h.has('left')) this.yaw += 1.7 * dt;
      if (h.has('right')) this.yaw -= 1.7 * dt;
    }
    if (h.has('strafeL')) { mx -= rx; mz -= rz; }
    if (h.has('strafeR')) { mx += rx; mz += rz; }
    if (h.has('turnL')) this.yaw += 1.7 * dt;
    if (h.has('turnR')) this.yaw -= 1.7 * dt;
    const len = Math.hypot(mx, mz) || 1; mx /= len; mz /= len;
    const sp = (street ? 7 : 1.6) * dt, lim = LIMITS[this.room()], p = this.cam.position;
    p.x = Math.max(lim.x[0], Math.min(lim.x[1], p.x + mx * sp));
    p.z = Math.max(lim.z[0], Math.min(lim.z[1], p.z + mz * sp));
  }

  private static KEYMAP: Record<string, string> = {
    arrowup: 'fwd', w: 'fwd', arrowdown: 'back', s: 'back', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
    q: 'turnL', e: 'turnR', z: 'strafeL', c: 'strafeR',
  };
  private onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') { this.closed.emit(); return; }
    const t = (e.target as HTMLElement)?.tagName;
    if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
    if (this.tab() === 'photos') { if (e.key === 'ArrowRight') this.stepPhoto(1); if (e.key === 'ArrowLeft') this.stepPhoto(-1); return; }
    if (this.tab() === 'matterport' || this.googleStreet()) return;
    const k = TourViewer.KEYMAP[e.key.toLowerCase()];
    if (!k) return;
    e.preventDefault();
    this.held.add(k); this.idle = 0;
  }
  private keysUp = (e: KeyboardEvent) => { const k = TourViewer.KEYMAP[e.key.toLowerCase()]; if (k) this.held.delete(k); };
  private blur = () => this.held.clear();

  ngOnDestroy() {
    window.removeEventListener('keydown', this.keys);
    window.removeEventListener('keyup', this.keysUp);
    window.removeEventListener('blur', this.blur);
    this.stop(); this.ro?.disconnect();
    if (this.scene) disposeScene(this.scene);
    this.panoTex?.dispose();
    this.gl?.renderer.dispose(); this.gl?.env.dispose();
  }
}
