import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Listing, Palette } from './models';

/**
 * Procedural 3D models used for the built-in 3D tour, street view and placeholder photos.
 * When a listing has real photos / 360° panoramas / a Matterport id, the UI shows those instead.
 */
export type RoomKey = 'street' | 'living' | 'kitchen' | 'bedroom';
export const ROOMS: { key: RoomKey; label: string }[] = [
  { key: 'street', label: 'Street view' },
  { key: 'living', label: 'Living room' },
  { key: 'kitchen', label: 'Kitchen' },
  { key: 'bedroom', label: 'Primary bedroom' },
];

export interface Shot { scene: THREE.Scene; pos: THREE.Vector3; yaw: number; pitch: number; fov: number; }

export function makeRenderer(canvas?: HTMLCanvasElement, preserve = false) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: preserve });
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  const pm = new THREE.PMREMGenerator(r);
  const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  return { renderer: r, env };
}

export function disposeScene(s: THREE.Scene) {
  s.traverse((o: any) => {
    o.geometry?.dispose?.();
    for (const m of [].concat(o.material ?? [])) { (m as any).map?.dispose?.(); (m as any).dispose?.(); }
  });
  if (s.background instanceof THREE.Texture) s.background.dispose();
}

export function look(pos: THREE.Vector3, t: THREE.Vector3) {
  const dx = t.x - pos.x, dy = t.y - pos.y, dz = t.z - pos.z;
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}

/* ---------- helpers ---------- */
const shade = (hex: string, amt: number) => {
  const c = new THREE.Color(hex); const hsl = { h: 0, s: 0, l: 0 }; c.getHSL(hsl);
  return new THREE.Color().setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + amt)));
};
const M = (c: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color: c, roughness: 0.82, ...o });

function add<T extends THREE.Object3D>(p: THREE.Object3D, o: T, x = 0, y = 0, z = 0, shadow = true): T {
  o.position.set(x, y, z);
  o.traverse((c: any) => { if (c.isMesh) { c.castShadow = shadow; c.receiveShadow = true; } });
  p.add(o); return o;
}
const box = (p: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, shadow = true) =>
  add(p, new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), x, y, z, shadow);
const cyl = (p: THREE.Object3D, r1: number, r2: number, h: number, m: THREE.Material, x: number, y: number, z: number, seg = 24) =>
  add(p, new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m), x, y, z);
const sph = (p: THREE.Object3D, r: number, m: THREE.Material, x: number, y: number, z: number) =>
  add(p, new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), m), x, y, z);
const rbox = (p: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
  // soft "upholstered" box: a box with slightly rounded look via a capsule-ish scale
  const g = new THREE.BoxGeometry(w, h, d, 4, 4, 4);
  const pos = g.attributes['position'] as THREE.BufferAttribute; const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const r = Math.min(w, h, d) * 0.22;
    const cx = Math.max(Math.abs(v.x) - (w / 2 - r), 0), cy = Math.max(Math.abs(v.y) - (h / 2 - r), 0), cz = Math.max(Math.abs(v.z) - (d / 2 - r), 0);
    const len = Math.hypot(cx, cy, cz);
    if (len > 0) { const k = (len - r) / len; v.x -= Math.sign(v.x) * cx * k; v.y -= Math.sign(v.y) * cy * k; v.z -= Math.sign(v.z) * cz * k; }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return add(p, new THREE.Mesh(g, m), x, y, z);
};

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  return t;
}
let seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const woodTex = (hex: string, rx: number, ry: number) => canvasTex(512, 512, g => {
  seed = 7;
  for (let i = 0; i < 8; i++) {
    for (let k = 0; k < 3; k++) {
      const off = (i * 0.37 + k * 0.29) % 1;
      g.fillStyle = '#' + shade(hex, (rnd() - 0.5) * 0.08).getHexString();
      g.fillRect(k * 170 + off * 40 - 40, i * 64, 172, 64);
      g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(k * 170 + off * 40 - 40, i * 64, 2, 64);
    }
    g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(0, i * 64, 512, 2);
    for (let s = 0; s < 14; s++) { g.strokeStyle = `rgba(60,30,10,${0.05 + rnd() * 0.06})`; g.beginPath(); const y = i * 64 + rnd() * 64; g.moveTo(0, y); g.bezierCurveTo(170, y + 6, 340, y - 6, 512, y); g.stroke(); }
  }
}, rx, ry);

const tileTex = (hex: string) => canvasTex(256, 256, g => {
  g.fillStyle = hex; g.fillRect(0, 0, 256, 256);
  g.fillStyle = 'rgba(0,0,0,.12)';
  for (let y = 0; y < 256; y += 32) { g.fillRect(0, y, 256, 2); for (let x = (y / 32) % 2 ? 32 : 0; x < 256; x += 64) g.fillRect(x, y, 2, 32); }
}, 4, 2);

const grassTex = () => canvasTex(256, 256, g => {
  seed = 3; g.fillStyle = '#6f9e4f'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${40 + rnd() * 60},${100 + rnd() * 60},${30 + rnd() * 30},.35)`; g.fillRect(rnd() * 256, rnd() * 256, 2, 3); }
}, 60, 60);

const skyTex = () => canvasTex(16, 256, g => {
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#5f9fd8'); gr.addColorStop(0.55, '#a9cdee'); gr.addColorStop(1, '#e7f1f8');
  g.fillStyle = gr; g.fillRect(0, 0, 16, 256);
});

function sun(scene: THREE.Scene, x: number, y: number, z: number, i: number, span: number) {
  const s = new THREE.DirectionalLight(0xfff4e2, i);
  s.position.set(x, y, z); s.castShadow = true;
  s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.02;
  const c = s.shadow.camera; c.left = c.bottom = -span; c.right = c.top = span; c.near = 0.5; c.far = 120;
  scene.add(s); scene.add(s.target);
  return s;
}

/* ---------- interiors ---------- */
function shell(scene: THREE.Scene, p: Palette, W: number, D: number, H: number) {
  const wall = M(p.wall, { roughness: 0.95 });
  const floor = M('#ffffff', { map: woodTex(p.floor, W / 1.4, D / 1.4), roughness: 0.55 });
  const mats = [wall, M(shade(p.wall, -0.02)), M('#fbfaf7', { roughness: 1 }), floor, M(shade(p.wall, -0.01)), wall];
  mats.forEach(m => (m.side = THREE.BackSide));
  const room = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), mats);
  room.position.y = H / 2; room.receiveShadow = true; scene.add(room);
  // baseboards + crown
  const trim = M('#ffffff', { roughness: 0.6 });
  for (const [w, d, x, z] of [[W, 0.02, 0, -D / 2 + 0.01], [W, 0.02, 0, D / 2 - 0.01], [0.02, D, -W / 2 + 0.01, 0], [0.02, D, W / 2 - 0.01, 0]] as const) {
    box(scene, w, 0.11, d, trim, x, 0.055, z, false); box(scene, w, 0.06, d, trim, x, H - 0.03, z, false);
  }
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9c7ad, 0.55));
  const ceiling = new THREE.PointLight(0xffe2b8, 4, 0, 2); ceiling.position.set(0, H - 0.7, 0.5); scene.add(ceiling);
}

/** A window cut into a wall: bright glass, white frame and mullions, optional curtains. */
function windowOn(scene: THREE.Scene, x: number, z: number, ry: number, w: number, h: number, y = 1.55, curtain?: string) {
  const g = new THREE.Group();
  const glass = new THREE.MeshBasicMaterial({ color: 0xdff0fb });
  const frame = M('#ffffff', { roughness: 0.5 });
  box(g, w + 0.16, h + 0.16, 0.05, frame, 0, 0, 0, false);
  box(g, w, h, 0.06, glass, 0, 0, 0.005, false);
  box(g, 0.05, h, 0.08, frame, 0, 0, 0.01, false); box(g, w, 0.05, 0.08, frame, 0, h * 0.18, 0.01, false);
  box(g, w + 0.3, 0.05, 0.16, frame, 0, -h / 2 - 0.08, 0.06, false);
  if (curtain) {
    const cm = M(curtain, { roughness: 1 });
    for (const s of [-1, 1]) box(g, 0.32, h + 0.6, 0.06, cm, s * (w / 2 + 0.22), 0.1, 0.12);
    box(g, w + 1.1, 0.03, 0.03, M('#333', { metalness: 0.6, roughness: 0.4 }), 0, h / 2 + 0.38, 0.14, false);
  }
  g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
}

function art(scene: THREE.Scene, x: number, y: number, z: number, ry: number, w: number, h: number, colors: string[]) {
  const t = canvasTex(256, Math.round(256 * h / w), g => {
    g.fillStyle = '#f6f2ea'; g.fillRect(0, 0, 256, 256);
    colors.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(60 + i * 70, 80 + (i % 2) * 70, 55 - i * 8, 0, 7); g.fill(); });
    g.fillStyle = colors[0]; g.fillRect(0, 200, 256, 60);
  });
  const fr = new THREE.Group();
  box(fr, w + 0.06, h + 0.06, 0.03, M('#1d1d1d'), 0, 0, 0, false);
  add(fr, new THREE.Mesh(new THREE.PlaneGeometry(w, h), M('#ffffff', { map: t, roughness: 0.9 })), 0, 0, 0.017, false);
  fr.position.set(x, y, z); fr.rotation.y = ry; scene.add(fr);
}

function plant(scene: THREE.Scene, x: number, z: number, s = 1) {
  cyl(scene, 0.2 * s, 0.15 * s, 0.4 * s, M('#d9cfc1', { roughness: 0.9 }), x, 0.2 * s, z);
  const leaf = M('#3f7a3a', { roughness: 0.8 });
  seed = Math.round(x * 100 + z * 10) || 5;
  for (let i = 0; i < 9; i++) sph(scene, (0.16 + rnd() * 0.12) * s, leaf, x + (rnd() - 0.5) * 0.4 * s, (0.6 + rnd() * 0.6) * s, z + (rnd() - 0.5) * 0.4 * s);
}

function living(l: Listing): Shot {
  const p = l.palette, scene = new THREE.Scene(), W = 6.4, D = 5.6, H = 2.8;
  shell(scene, p, W, D, H);
  sun(scene, W * 0.4, 4, -D * 1.2, 2.2, 7);
  windowOn(scene, -0.9, -D / 2 + 0.03, 0, 2.2, 1.6, 1.5, shade(p.wall, -0.12).getStyle());
  windowOn(scene, W / 2 - 0.03, -0.6, -Math.PI / 2, 1.6, 1.5, 1.5);
  const acc = M(p.accent, { roughness: 0.95 }), light = M('#f3efe6', { roughness: 0.95 }), dark = M('#262626', { roughness: 0.5 });
  const rug = add(scene, new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.4), M(shade(p.accent, 0.42), { roughness: 1 })), 0, 0.006, 0.2, false); rug.rotation.x = -Math.PI / 2;
  // sofa facing +z (towards TV wall)
  const sz = -1.15;
  rbox(scene, 2.5, 0.42, 0.95, acc, 0, 0.3, sz); rbox(scene, 2.5, 0.55, 0.24, acc, 0, 0.72, sz - 0.38);
  rbox(scene, 0.22, 0.6, 0.95, acc, -1.28, 0.42, sz); rbox(scene, 0.22, 0.6, 0.95, acc, 1.28, 0.42, sz);
  for (const x of [-0.6, 0.6]) rbox(scene, 1.1, 0.16, 0.7, M(shade(p.accent, 0.06)), x, 0.58, sz + 0.06);
  rbox(scene, 0.45, 0.42, 0.14, light, -0.85, 0.8, sz - 0.18); rbox(scene, 0.45, 0.42, 0.14, M(p.door), 0.9, 0.8, sz - 0.18);
  for (const x of [-1.15, 1.15]) for (const z of [sz - 0.4, sz + 0.4]) cyl(scene, 0.025, 0.02, 0.12, dark, x, 0.06, z, 8);
  // armchair
  const ch = new THREE.Group(); rbox(ch, 0.85, 0.4, 0.85, light, 0, 0.3, 0); rbox(ch, 0.85, 0.5, 0.2, light, 0, 0.68, -0.34);
  rbox(ch, 0.16, 0.5, 0.85, light, -0.4, 0.42, 0); rbox(ch, 0.16, 0.5, 0.85, light, 0.4, 0.42, 0);
  ch.rotation.y = -1.0; add(scene, ch, 2.05, 0, 0.1);
  // coffee table
  cyl(scene, 0.55, 0.55, 0.05, M(shade(p.floor, -0.12), { roughness: 0.4 }), 0, 0.42, 0.25, 40);
  cyl(scene, 0.4, 0.4, 0.38, M('#1f1f1f'), 0, 0.2, 0.25, 40);
  box(scene, 0.32, 0.05, 0.22, M('#c4473a'), 0.1, 0.47, 0.2); sph(scene, 0.08, M('#e8e1d4'), -0.2, 0.5, 0.3);
  // TV wall
  box(scene, 2.6, 0.45, 0.45, M(shade(p.floor, -0.2), { roughness: 0.45 }), 0, 0.27, D / 2 - 0.25);
  box(scene, 1.65, 0.95, 0.05, M('#0d0d0f', { roughness: 0.15, metalness: 0.3 }), 0, 1.3, D / 2 - 0.05);
  // floor lamp + plant + shelf
  cyl(scene, 0.015, 0.015, 1.55, dark, -2.0, 0.78, -1.9, 8); cyl(scene, 0.15, 0.2, 0.25, new THREE.MeshStandardMaterial({ color: '#fff3dc', emissive: '#ffd9a0', emissiveIntensity: 0.8 }), -2.0, 1.6, -1.9);
  const lamp = new THREE.PointLight(0xffc98a, 2.5, 5, 2); lamp.position.set(-2, 1.5, -1.9); scene.add(lamp);
  plant(scene, 2.6, -2.2, 1.3); plant(scene, -2.75, 2.3, 1);
  const shelf = M(shade(p.floor, -0.15), { roughness: 0.5 });
  for (let i = 0; i < 4; i++) box(scene, 1.2, 0.04, 0.3, shelf, -W / 2 + 0.17, 0.5 + i * 0.45, 1.0).rotation.y = Math.PI / 2;
  seed = 11; for (let i = 0; i < 3; i++) for (let k = 0; k < 5; k++) box(scene, 0.2, 0.28 + rnd() * 0.08, 0.04 + rnd() * 0.03, M(['#c4473a', '#2f5d50', '#d8b26e', '#344a7a', '#ece6da'][k]), -W / 2 + 0.17, 0.68 + i * 0.45, 0.6 + k * 0.12);
  art(scene, 0, 1.75, -D / 2 + 0.03, 0, 1.3, 0.85, [p.accent, '#d8b26e', '#e9e2d4']);
  const pos = new THREE.Vector3(2.3, 1.55, 2.3);
  return { scene, pos, ...look(pos, new THREE.Vector3(-0.6, 0.9, -1.2)), fov: 68 };
}

function kitchen(l: Listing): Shot {
  const p = l.palette, scene = new THREE.Scene(), W = 6.2, D = 5.2, H = 2.8;
  shell(scene, p, W, D, H);
  sun(scene, -W, 5, -D * 0.4, 2.0, 7);
  windowOn(scene, -0.2, -D / 2 + 0.03, 0, 1.5, 1.0, 1.75);
  windowOn(scene, -W / 2 + 0.03, 0.4, Math.PI / 2, 1.8, 1.5, 1.5);
  const cab = M(p.accent, { roughness: 0.55 }), top = M('#f1efea', { roughness: 0.25 }), steel = M('#c9ccd1', { metalness: 0.85, roughness: 0.28 }), dark = M('#1c1c1c');
  const wz = -D / 2 + 0.33;
  box(scene, W - 0.6, 0.88, 0.62, cab, 0.3, 0.46, wz); box(scene, W - 0.5, 0.04, 0.66, top, 0.3, 0.92, wz);
  for (let x = -2.4; x < 3; x += 0.62) { box(scene, 0.01, 0.8, 0.01, M(shade(p.accent, -0.1)), x, 0.46, wz + 0.315, false); box(scene, 0.14, 0.02, 0.03, steel, x + 0.31, 0.78, wz + 0.33, false); }
  add(scene, new THREE.Mesh(new THREE.PlaneGeometry(W - 0.5, 0.62), M('#ffffff', { map: tileTex('#f4f2ee'), roughness: 0.3 })), 0.3, 1.25, -D / 2 + 0.012, false);
  for (const x of [-2.1, -1.3, 1.6, 2.4]) { box(scene, 0.78, 0.72, 0.36, M('#fbfaf7', { roughness: 0.5 }), x, 1.98, -D / 2 + 0.19); box(scene, 0.02, 0.2, 0.03, steel, x + 0.3, 1.75, -D / 2 + 0.38, false); }
  box(scene, 0.9, 0.5, 0.5, steel, 0.6, 2.05, -D / 2 + 0.25); box(scene, 0.76, 0.02, 0.56, dark, 0.6, 0.95, wz);
  box(scene, 0.6, 0.02, 0.4, M('#9aa3ad', { metalness: 0.7, roughness: 0.3 }), -0.2, 0.935, wz);
  cyl(scene, 0.015, 0.015, 0.35, steel, -0.2, 1.1, wz - 0.18, 8);
  box(scene, 0.95, 2.15, 0.72, steel, -W / 2 + 0.55, 1.08, wz); box(scene, 0.01, 2.0, 0.01, dark, -W / 2 + 0.55, 1.1, wz + 0.365, false);
  // island
  box(scene, 2.4, 0.88, 1.0, cab, 0.4, 0.44, 0.35); box(scene, 2.7, 0.05, 1.15, top, 0.4, 0.905, 0.35); box(scene, 0.05, 0.9, 1.15, top, 1.75, 0.45, 0.35);
  for (const x of [-0.4, 0.4, 1.2]) {
    cyl(scene, 0.19, 0.19, 0.06, M('#3b2f28', { roughness: 0.7 }), x, 0.68, 1.2); cyl(scene, 0.02, 0.02, 0.66, dark, x, 0.33, 1.2, 8); cyl(scene, 0.15, 0.15, 0.015, dark, x, 0.3, 1.2);
    cyl(scene, 0.006, 0.006, 0.85, dark, x, H - 0.42, 0.35, 6);
    cyl(scene, 0.04, 0.16, 0.2, M('#1c1c1c', { roughness: 0.4, metalness: 0.5 }), x, H - 0.92, 0.35);
    const b = new THREE.PointLight(0xffd59a, 1.6, 3, 2); b.position.set(x, H - 1.05, 0.35); scene.add(b);
    sph(scene, 0.05, new THREE.MeshBasicMaterial({ color: 0xfff2d6 }), x, H - 1.0, 0.35);
  }
  sph(scene, 0.1, M('#e0a030'), 0.1, 1.0, 0.2); sph(scene, 0.09, M('#c0392b'), 0.3, 0.99, 0.3); sph(scene, 0.09, M('#7fae3c'), 0.2, 0.99, 0.45);
  cyl(scene, 0.2, 0.17, 0.06, M('#ffffff'), 0.25, 0.955, 0.33);
  plant(scene, 2.6, 2.0, 0.8);
  const pos = new THREE.Vector3(2.4, 1.6, 2.2);
  return { scene, pos, ...look(pos, new THREE.Vector3(-0.6, 0.95, -1.2)), fov: 70 };
}

function bedroom(l: Listing): Shot {
  const p = l.palette, scene = new THREE.Scene(), W = 5.2, D = 4.8, H = 2.7;
  shell(scene, p, W, D, H);
  sun(scene, W * 1.2, 5, 0.5, 2.0, 6);
  windowOn(scene, W / 2 - 0.03, 0.2, -Math.PI / 2, 1.7, 1.5, 1.45, '#e9e3d8');
  const bz = -D / 2 + 1.12, linen = M('#f7f5f0', { roughness: 1 }), acc = M(p.accent, { roughness: 1 }), wood = M(shade(p.floor, -0.14), { roughness: 0.5 });
  rbox(scene, 2.0, 1.15, 0.12, M(shade(p.accent, -0.08), { roughness: 1 }), 0, 0.82, -D / 2 + 0.08);
  box(scene, 1.9, 0.3, 2.15, wood, 0, 0.17, bz);
  rbox(scene, 1.8, 0.26, 2.05, linen, 0, 0.44, bz);
  rbox(scene, 1.86, 0.1, 1.35, M('#ece7dd', { roughness: 1 }), 0, 0.6, bz + 0.38);
  rbox(scene, 1.9, 0.06, 0.55, acc, 0, 0.66, bz + 0.72);
  for (const x of [-0.45, 0.45]) rbox(scene, 0.72, 0.2, 0.36, linen, x, 0.7, bz - 0.78);
  rbox(scene, 0.45, 0.32, 0.12, acc, 0, 0.72, bz - 0.55);
  for (const x of [-1.35, 1.35]) {
    box(scene, 0.55, 0.52, 0.42, wood, x, 0.26, -D / 2 + 0.3);
    cyl(scene, 0.09, 0.12, 0.3, M('#e8dfd0'), x, 0.67, -D / 2 + 0.3);
    cyl(scene, 0.17, 0.2, 0.22, new THREE.MeshStandardMaterial({ color: '#fff7e8', emissive: '#ffdca6', emissiveIntensity: 0.7 }), x, 0.92, -D / 2 + 0.3);
    const b = new THREE.PointLight(0xffcf8f, 1.6, 3, 2); b.position.set(x, 0.95, -D / 2 + 0.45); scene.add(b);
  }
  box(scene, 1.5, 0.82, 0.48, wood, -W / 2 + 0.26, 0.41, 1.0).rotation.y = Math.PI / 2;
  box(scene, 0.03, 0.9, 0.7, M('#cfd8de', { metalness: 1, roughness: 0.05 }), -W / 2 + 0.03, 1.4, 1.0);
  const rug = add(scene, new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.0), M(shade(p.wall, -0.08), { roughness: 1 })), 0, 0.006, bz + 0.6, false); rug.rotation.x = -Math.PI / 2;
  art(scene, 0, 1.85, -D / 2 + 0.16, 0, 1.0, 0.5, [p.accent, '#d8b26e']);
  plant(scene, W / 2 - 0.45, D / 2 - 0.5, 1.1);
  const pos = new THREE.Vector3(1.6, 1.5, 2.0);
  return { scene, pos, ...look(pos, new THREE.Vector3(-0.4, 0.7, -1.3)), fov: 70 };
}

/* ---------- exterior / street ---------- */
function gable(w: number, d: number, h: number, m: THREE.Material) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2);
  return new THREE.Mesh(g, m);
}
function extWindow(p: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, trim: THREE.Material, ry = 0) {
  const g = new THREE.Group();
  box(g, w + 0.18, h + 0.18, 0.1, trim, 0, 0, 0);
  box(g, w, h, 0.12, M('#7fa7c4', { roughness: 0.08, metalness: 0.55, envMapIntensity: 1.4 }), 0, 0, 0.01);
  box(g, 0.05, h, 0.14, trim, 0, 0, 0.02); box(g, w, 0.05, 0.14, trim, 0, 0, 0.02);
  g.position.set(x, y, z); g.rotation.y = ry; p.add(g);
}
function tree(scene: THREE.Scene, x: number, z: number, s: number, tone = '#4d7f39') {
  cyl(scene, 0.12 * s, 0.18 * s, 2.2 * s, M('#5e4330'), x, 1.1 * s, z, 8);
  seed = Math.abs(Math.round(x * 31 + z * 17)) + 3;
  for (let i = 0; i < 7; i++) sph(scene, (0.9 + rnd() * 0.6) * s, M(shade(tone, (rnd() - 0.5) * 0.08), { roughness: 0.95 }), x + (rnd() - 0.5) * 1.6 * s, (2.6 + rnd() * 1.4) * s, z + (rnd() - 0.5) * 1.6 * s);
}

function house(scene: THREE.Scene, style: Listing['style'], p: Palette, x: number, z: number) {
  const g = new THREE.Group();
  const body = M(p.body, { roughness: 0.9 }), roof = M(p.roof, { roughness: 0.85 }), trim = M(p.trim, { roughness: 0.6 }), door = M(p.door, { roughness: 0.5 });
  const fz = 3; // front face z (local)
  if (style === 'condo') {
    const h = 30;
    const tex = canvasTex(256, 512, gx => {
      gx.fillStyle = p.body; gx.fillRect(0, 0, 256, 512);
      for (let r = 0; r < 16; r++) { gx.fillStyle = 'rgba(255,255,255,.35)'; gx.fillRect(0, r * 32 + 26, 256, 4); for (let c = 0; c < 4; c++) { gx.fillStyle = (r + c) % 5 ? '#6f97b6' : '#9cc0da'; gx.fillRect(c * 64 + 6, r * 32 + 4, 52, 22); } }
    }, 1, 1);
    box(g, 12, h, 10, M(p.body), 0, h / 2, -2);
    add(g, new THREE.Mesh(new THREE.PlaneGeometry(12, h - 3), M('#ffffff', { map: tex, roughness: 0.35, metalness: 0.2 })), 0, h / 2 + 1.5, 3.01, false);
    box(g, 12.6, 0.6, 10.6, roof, 0, h + 0.3, -2);
    box(g, 14, 3, 12, M(shade(p.body, -0.1)), 0, 1.5, -1.5);
    box(g, 6, 2.4, 0.15, M('#2b3440', { roughness: 0.1, metalness: 0.6 }), 0, 1.3, 4.52);
    box(g, 8, 0.3, 2.5, roof, 0, 3.0, 5.4);
  } else if (style === 'modern') {
    box(g, 9, 3.1, 6, body, -0.5, 1.55, 0);
    box(g, 7.5, 2.9, 6.2, trim, 1.2, 4.55, -0.2);
    box(g, 9.5, 0.22, 6.5, roof, -0.5, 3.12, 0); box(g, 8, 0.22, 6.7, roof, 1.2, 6.1, -0.2);
    box(g, 4.8, 2.2, 0.12, M('#6f95b0', { roughness: 0.06, metalness: 0.6, envMapIntensity: 1.5 }), -2.2, 1.45, fz + 0.01);
    box(g, 4.6, 1.7, 0.12, M('#6f95b0', { roughness: 0.06, metalness: 0.6, envMapIntensity: 1.5 }), 1.0, 4.5, fz - 0.15);
    box(g, 1.1, 2.3, 0.12, door, 0.8, 1.15, fz + 0.02);
    box(g, 3.2, 2.4, 0.1, M('#5b5f66', { roughness: 0.5 }), 2.7, 1.2, fz + 0.01);
    for (let i = 0; i < 7; i++) box(g, 0.08, 2.9, 0.08, M(shade(p.door, -0.05)), -1.2 + i * 0.28, 4.55, fz - 0.05);
  } else if (style === 'town') {
    const cols = [p.body, shade(p.body, -0.08).getStyle(), shade(p.body, 0.08).getStyle()];
    cols.forEach((c, i) => {
      const ux = -4 + i * 4;
      box(g, 4, 5.8, 6, M(c, { roughness: 0.92 }), ux, 2.9, 0);
      const r = gable(4.4, 6.4, 1.8, roof); r.position.set(ux, 5.8, 0); g.add(r);
      extWindow(g, ux - 0.9, 4.2, fz, 0.95, 1.25, trim); extWindow(g, ux + 0.9, 4.2, fz, 0.95, 1.25, trim); extWindow(g, ux - 0.9, 1.6, fz, 0.95, 1.25, trim);
      box(g, 0.95, 2.1, 0.12, door, ux + 0.9, 1.05 + 0.25, fz + 0.02); box(g, 1.5, 0.25, 1, M('#bdb6aa'), ux + 0.9, 0.12, fz + 0.5);
    });
  } else {
    const bung = style === 'bungalow', w = bung ? 10 : 8.4, h = bung ? 3 : 5.6;
    box(g, w, h, 6, body, 0, h / 2, 0);
    if (bung) {
      const r = new THREE.Mesh(new THREE.ConeGeometry(w * 0.74, 2.2, 4, 1), roof); r.rotation.y = Math.PI / 4; r.scale.set(1, 1, 6 / w * 1.2); add(g, r, 0, h + 1.1, 0);
      extWindow(g, -2.8, 1.7, fz, 2.2, 1.3, trim); extWindow(g, 2.8, 1.7, fz, 1.4, 1.3, trim);
      box(g, 1.0, 2.15, 0.12, door, 0.3, 1.08, fz + 0.02);
    } else {
      const r = gable(w + 1, 6.8, 3.2, roof); r.position.set(0, h, 0); g.add(r);
      const gf = gable(w - 0.4, 0.1, 2.8, trim); gf.position.set(0, h, fz + 0.06); g.add(gf);
      extWindow(g, 0, h + 1.0, fz + 0.12, 1.1, 0.9, M(p.trim));
      extWindow(g, -2.5, 4.0, fz, 1.2, 1.3, trim); extWindow(g, 2.5, 4.0, fz, 1.2, 1.3, trim);
      extWindow(g, -2.5, 1.6, fz, 1.6, 1.4, trim); extWindow(g, 2.5, 1.6, fz, 1.6, 1.4, trim);
      box(g, 1.0, 2.2, 0.12, door, 0, 1.1, fz + 0.02);
      // porch
      box(g, 5.2, 0.25, 2.0, M('#b9b2a6'), 0, 0.12, fz + 1.0);
      const pr = gable(5.6, 2.2, 1.0, roof); pr.position.set(0, 2.75, fz + 1.05); g.add(pr);
      for (const sx of [-2.4, 2.4]) box(g, 0.22, 2.6, 0.22, trim, sx, 1.4, fz + 1.85);
    }
  }
  add(scene, g, x, 0, z);
  return g;
}

function street(l: Listing): Shot {
  const p = l.palette, scene = new THREE.Scene();
  scene.background = skyTex(); scene.fog = new THREE.Fog(0xcfe2f0, 45, 140);
  scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x6a7d4f, 0.9));
  sun(scene, 18, 26, 22, 3.0, 32);
  const ground = add(scene, new THREE.Mesh(new THREE.PlaneGeometry(400, 400), M('#ffffff', { map: grassTex(), roughness: 1 })), 0, 0, 0, false); ground.rotation.x = -Math.PI / 2;
  const asphalt = M('#3f4248', { roughness: 0.95 }), conc = M('#c9c5bc', { roughness: 0.95 });
  const road = add(scene, new THREE.Mesh(new THREE.PlaneGeometry(400, 9), asphalt), 0, 0.01, 14, false); road.rotation.x = -Math.PI / 2;
  for (let x = -200; x < 200; x += 7) { const m = add(scene, new THREE.Mesh(new THREE.PlaneGeometry(3, 0.16), M('#f0d36a')), x, 0.015, 14, false); m.rotation.x = -Math.PI / 2; }
  box(scene, 400, 0.14, 2.2, conc, 0, 0.07, 8.6); box(scene, 400, 0.14, 2.2, conc, 0, 0.07, 19.4);
  box(scene, 400, 0.18, 0.25, M('#a9a59c'), 0, 0.09, 9.6); box(scene, 400, 0.18, 0.25, M('#a9a59c'), 0, 0.09, 18.4);
  const mine = l.style;
  house(scene, mine, p, 0, 0);
  // driveway + walk
  if (mine !== 'condo') { box(scene, 3.4, 0.05, 6, conc, mine === 'modern' ? 2.7 : -6.3, 0.03, 6.0, false); box(scene, 1.2, 0.05, 4.4, conc, mine === 'modern' ? 0.8 : 0, 0.03, 6.0, false); }
  // neighbours
  const nb: [Listing['style'], string, string, number][] = [['craftsman', '#d9c7a3', '#4a4a4a', -19], ['bungalow', '#a8b8c8', '#3d3d3d', 19], ['craftsman', '#b89a7a', '#3a3a3a', -36], ['modern', '#e9e6df', '#333', 36]];
  for (const [st, c, r, x] of nb) house(scene, st, { ...p, body: c, roof: r, trim: '#ffffff', door: '#3b3b3b' }, x, -1);
  for (const [x, c] of [[-14, '#c9b79c'], [0, '#e5ded0'], [14, '#8ea0b3']] as const) { const g = house(scene, x === 0 ? 'bungalow' : 'craftsman', { ...p, body: c, roof: '#444', trim: '#fff', door: '#333' }, x, 30); g.rotation.y = Math.PI; }
  for (const [x, z, s] of [[-10, 4, 1.15], [10.5, 4.5, 1.0], [-27, 4, 1.3], [27, 3.5, 1.2], [-8, 22, 1.1], [8, 23, 1.25], [-22, 22, 1.0], [22, 22, 1.1], [-46, 4, 1.3], [46, 5, 1.2]] as const) tree(scene, x, z, s);
  for (const x of [-28, 28]) { cyl(scene, 0.08, 0.1, 5, M('#2f3136', { metalness: 0.5, roughness: 0.5 }), x, 2.5, 9.3, 8); box(scene, 1.4, 0.12, 0.3, M('#2f3136'), x + 0.6, 5, 9.3); }
  box(scene, 0.35, 0.3, 0.5, M('#2b2b2b'), -3.2, 1.1, 8.0); box(scene, 0.06, 0.95, 0.06, M('#2b2b2b'), -3.2, 0.48, 8.0);
  const pos = new THREE.Vector3(6.5, 1.6, mine === 'condo' ? 17 : 14.5);
  return { scene, pos, ...look(pos, new THREE.Vector3(-0.3, mine === 'condo' ? 7 : 2.8, 0)), fov: mine === 'condo' ? 64 : 52 };
}

export function buildShot(l: Listing, room: RoomKey): Shot {
  switch (room) {
    case 'living': return living(l);
    case 'kitchen': return kitchen(l);
    case 'bedroom': return bedroom(l);
    default: return street(l);
  }
}

/** Second exterior angle used as an extra listing photo. */
export function streetAngle2(s: Shot): Shot {
  const pos = new THREE.Vector3(-9, 1.7, 15);
  return { ...s, pos, ...look(pos, new THREE.Vector3(0, 2.4, 0)), fov: 55 };
}
