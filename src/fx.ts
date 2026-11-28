import * as THREE from 'three';

// Little puffs and sparks: dust kicked up when you land, sparks off a rail while you grind.
// One mesh of flat discs for the lot, hidden whenever nothing is in the air, so it costs
// nothing to draw most of the time and next to nothing the rest.

const MAX = 72;

type P = { x: number; y: number; vx: number; vy: number; g: number; t: number; life: number; s0: number; s1: number; a: number; r: number; gr: number; b: number };

export class Fx {
  readonly mesh: THREE.Mesh;
  private live: P[] = [];
  private pos = new Float32Array(MAX * 4 * 3);
  private col = new Float32Array(MAX * 4 * 4);
  private dust = new THREE.Color(0xd8d0c4);
  private sparkDebt = 0;

  constructor() {
    const g = new THREE.BufferGeometry();
    const uv = new Float32Array(MAX * 4 * 2), idx: number[] = [];
    for (let i = 0; i < MAX; i++) {
      uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8);
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    // A crisp disc, like a cartoon dust cloud.
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(32, 32, 29, 0, Math.PI * 2);
    c.fill();
    const tex = new THREE.CanvasTexture(cv);
    const m = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, fog: false });
    m.userData.outlineParameters = { visible: false };
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
  }

  /** Dust takes the colour of the ground you ride on. */
  setGround(base: THREE.ColorRepresentation) {
    this.dust.set(base);
    const hsl = { h: 0, s: 0, l: 0 };
    this.dust.getHSL(hsl, THREE.SRGBColorSpace);
    // Paler than dark ground, and a touch darker than pale ground, so it always shows.
    if (hsl.l > 0.62) this.dust.multiplyScalar(0.8); else this.dust.lerp(new THREE.Color(0xffffff), 0.28);
    this.live.length = 0;
    this.mesh.visible = false;
  }

  private add(p: P) {
    if (this.live.length >= MAX) this.live.shift();
    this.live.push(p);
  }

  /** Landing: puffs out to both sides, more of them after a big air. */
  land(x: number, y: number, v: number, airTime: number) {
    if (airTime < 0.3) return;
    const n = Math.min(10, 4 + Math.round(airTime * 4));
    const big = Math.min(1.4, 0.7 + airTime * 0.4);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      this.add({
        x: x + side * (0.15 + Math.random() * 0.3), y: y + 0.06, vx: side * (0.7 + Math.random() * 1.6) + v * 0.2, vy: 0.3 + Math.random() * 0.9, g: -1,
        t: 0, life: 0.35 + Math.random() * 0.3, s0: 0.06 * big, s1: (0.15 + Math.random() * 0.1) * big, a: 0.85,
        r: this.dust.r, gr: this.dust.g, b: this.dust.b,
      });
    }
  }

  /** Grinding: a stream of sparks thrown out behind. */
  grind(dt: number, x: number, y: number, v: number) {
    if (Math.abs(v) < 3) return;
    this.sparkDebt += dt * 45;
    const back = -Math.sign(v);
    while (this.sparkDebt >= 1) {
      this.sparkDebt--;
      const hot = Math.random();
      this.add({
        x: x + back * 0.25 + (Math.random() - 0.5) * 0.3, y: y + 0.04, vx: back * (1 + Math.random() * 3) + v * 0.3, vy: 1 + Math.random() * 2.5, g: -12,
        t: 0, life: 0.18 + Math.random() * 0.2, s0: 0.04, s1: 0.015, a: 1,
        r: 1, gr: 0.75 + hot * 0.25, b: 0.3 + hot * 0.5,
      });
    }
  }

  update(dt: number) {
    const L = this.live;
    if (!L.length) { this.mesh.visible = false; return; }
    let n = 0;
    for (const p of L) {
      p.t += dt;
      if (p.t >= p.life) continue;
      p.vy += p.g * dt;
      p.vx *= 1 - Math.min(1, dt * 2.5);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const k = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * Math.sqrt(k), a = p.a * (1 - k * k);
      this.pos.set([p.x - s, p.y - s, 0.9, p.x + s, p.y - s, 0.9, p.x + s, p.y + s, 0.9, p.x - s, p.y + s, 0.9], n * 12);
      for (let j = 0; j < 4; j++) this.col.set([p.r, p.gr, p.b, a], n * 16 + j * 4);
      L[n++] = p;
    }
    L.length = n;
    const g = this.mesh.geometry;
    g.setDrawRange(0, n * 6);
    g.getAttribute('position').needsUpdate = true;
    g.getAttribute('color').needsUpdate = true;
    this.mesh.visible = n > 0;
  }
}
