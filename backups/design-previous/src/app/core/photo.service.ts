import { Injectable, signal } from '@angular/core';
import * as THREE from 'three';
import { Listing } from './models';
import { RoomKey, buildShot, disposeScene, makeRenderer, streetAngle2 } from './scenes';

const SHOTS: (RoomKey | 'street2')[] = ['street', 'living', 'kitchen', 'bedroom', 'street2'];
export const SHOT_LABELS = ['Front', 'Living room', 'Kitchen', 'Primary bedroom', 'Street'];

/**
 * Gives every listing a photo set. Real photos (listing.photos) are used when present;
 * otherwise photos are rendered once from the 3D model and cached as JPEG data URLs.
 */
@Injectable({ providedIn: 'root' })
export class PhotoService {
  /** Bumped whenever a new photo is ready, so templates re-read photos(). */
  readonly tick = signal(0);
  private cache = new Map<string, string[]>();
  private queue: { l: Listing; i: number }[] = [];
  private busy = false;
  private gl: ReturnType<typeof makeRenderer> | null = null;
  private failed = false;

  photos(l: Listing): string[] {
    this.tick();
    if (l.photos.length) return l.photos;
    return this.cache.get(l.id) ?? [];
  }
  count(l: Listing) { return l.photos.length || SHOTS.length; }

  /** Ask for one photo (index) of a listing; renders in the background if needed. */
  want(l: Listing, i = 0, urgent = false) {
    if (l.photos.length || this.failed) return;
    const arr = this.cache.get(l.id);
    if (arr?.[i] || this.queue.some(q => q.l.id === l.id && q.i === i)) return;
    if (urgent) this.queue.unshift({ l, i }); else this.queue.push({ l, i });
    this.pump();
  }
  wantAll(l: Listing) {
    // jump the queue: move any pending jobs for this listing to the front
    this.queue = this.queue.filter(q => q.l.id !== l.id);
    for (let i = SHOTS.length - 1; i >= 0; i--) this.want(l, i, true);
  }

  private pump() {
    if (this.busy) return;
    const job = this.queue.shift();
    if (!job) return;
    this.busy = true;
    setTimeout(() => {
      try { this.render(job.l, job.i); } catch (e) { console.warn('Photo render failed', e); this.failed = true; this.queue = []; }
      this.busy = false;
      this.tick.update(n => n + 1);
      this.pump();
    }, 16);
  }

  private render(l: Listing, i: number) {
    if (!this.gl) {
      this.gl = makeRenderer(undefined, true);
      this.gl.renderer.setPixelRatio(1);
      this.gl.renderer.setSize(1200, 800, false);
    }
    const kind = SHOTS[i];
    let shot = buildShot(l, kind === 'street2' ? 'street' : kind);
    if (kind === 'street2') shot = streetAngle2(shot);
    const { scene } = shot;
    scene.environment = this.gl.env;
    scene.environmentIntensity = kind.startsWith('street') ? 0.5 : 0.35;
    const cam = new THREE.PerspectiveCamera(shot.fov, 1.5, 0.05, 400);
    cam.rotation.order = 'YXZ';
    cam.position.copy(shot.pos);
    cam.rotation.set(shot.pitch, shot.yaw, 0);
    this.gl.renderer.render(scene, cam);
    const url = this.gl.renderer.domElement.toDataURL('image/jpeg', 0.86);
    disposeScene(scene);
    const arr = this.cache.get(l.id) ?? new Array(SHOTS.length).fill('');
    arr[i] = url;
    this.cache.set(l.id, arr);
  }
}
