// Geometry helpers: everything in the game is modelled in code with these.
// Bike space: +Z forward, +Y up, +X is the rider's left. Units are metres.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const DETAIL = { k: 1 }; // below 1 while building the light bikes and riders used for the rest of a group
const dt = (n, min) => DETAIL.k === 1 ? n : Math.max(min, Math.round(n * DETAIL.k));
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const spow = (x, p) => Math.sign(x) * Math.pow(Math.abs(x), p);

// Grid of points -> smooth indexed geometry. wrap joins the first and last column's normals.
export function gridGeo(P, rows, cols, wrap, flip) {
  const pos = new Float32Array(rows * cols * 3), uv = new Float32Array(rows * cols * 2), idx = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const k = i * cols + j, p = P[k];
    pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z;
    uv[k * 2] = j / (cols - 1); uv[k * 2 + 1] = i / (rows - 1);
    if (i < rows - 1 && j < cols - 1) {
      const a = k, b = k + 1, c = k + cols, d = c + 1;
      flip ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  if (wrap) {
    const n = g.attributes.normal, a = V(0, 0, 0), b = V(0, 0, 0);
    for (let i = 0; i < rows; i++) {
      a.fromBufferAttribute(n, i * cols); b.fromBufferAttribute(n, i * cols + cols - 1);
      a.add(b).normalize(); n.setXYZ(i * cols, a.x, a.y, a.z); n.setXYZ(i * cols + cols - 1, a.x, a.y, a.z);
    }
  }
  return g;
}

// Loft along Z through super-ellipse sections {z,y,x,w,h,d,n,t,b}: half width, height up, depth down,
// squareness, top and bottom width factors.
export function loft(secs, { steps = 48, seg = 40, tilt = true } = {}) {
  steps = dt(steps, Math.min(steps, secs.length + 3)); seg = dt(seg, 10);
  const f = (k, def) => secs.map(s => s[k] ?? def), K = { z: f('z', 0), y: f('y', 0), x: f('x', 0), w: f('w', 0.1), h: f('h', 0.1), n: f('n', 2), t: f('t', 1), b: f('b', 1) };
  K.d = secs.map(s => s.d ?? s.h ?? 0.1);
  const N = secs.length - 1, at = (a, u) => { const i = Math.min(N - 1, Math.floor(u)), t = u - i; return cr(a[Math.max(0, i - 1)], a[i], a[i + 1], a[Math.min(N, i + 2)], t); };
  const P = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps * N, z = at(K.z, u), y = at(K.y, u), x = at(K.x, u);
    const e = 0.02, u0 = Math.max(0, u - e), u1 = Math.min(N, u + e);
    let ty = at(K.y, u1) - at(K.y, u0), tz = at(K.z, u1) - at(K.z, u0); const L = Math.hypot(ty, tz) || 1; ty /= L; tz /= L;
    if (!tilt) { ty = 0; tz = Math.sign(tz) || 1; }
    const w = Math.max(1e-4, at(K.w, u)), h = Math.max(1e-4, at(K.h, u)), d = Math.max(1e-4, at(K.d, u)), n = 2 / at(K.n, u), tw = at(K.t, u), bw = at(K.b, u);
    const s = Math.sign(tz) || 1;
    for (let j = 0; j <= seg; j++) {
      const a = j / seg * Math.PI * 2, c = Math.cos(a), si = Math.sin(a), hh = si > 0 ? h : d;
      const q = spow(si, n) * hh, wf = si > 0 ? 1 + (tw - 1) * si : 1 + (bw - 1) * -si;
      P.push(V(x + spow(c, n) * w * wf, y + q * tz * s, z - q * ty * s));
    }
  }
  return gridGeo(P, steps + 1, seg + 1, true, K.z[0] < K.z[N]);
}

// Bicubic surface through a grid of control points [[x,y,z],...] rows.
export function surf(rows, nu = 24, nv = 24) {
  nu = dt(nu, Math.min(nu, 6)); nv = dt(nv, Math.min(nv, 5));
  const R = rows.length - 1, C = rows[0].length - 1, P = [];
  const ev = (r, u) => { const i = Math.min(C - 1, Math.floor(u)), t = u - i, q = k => r[clamp(k, 0, C)]; return [0, 1, 2].map(m => cr(q(i - 1)[m], q(i)[m], q(i + 1)[m], q(i + 2)[m], t)); };
  for (let i = 0; i <= nv; i++) {
    const v = i / nv * R, k = Math.min(R - 1, Math.floor(v)), t = v - k, q = m => rows[clamp(m, 0, R)];
    for (let j = 0; j <= nu; j++) {
      const u = j / nu * C, a = ev(q(k - 1), u), b = ev(q(k), u), c = ev(q(k + 1), u), d = ev(q(k + 2), u);
      P.push(V(cr(a[0], b[0], c[0], d[0], t), cr(a[1], b[1], c[1], d[1], t), cr(a[2], b[2], c[2], d[2], t)));
    }
  }
  return gridGeo(P, nv + 1, nu + 1, false);
}

// Sweep a super-ellipse along a 3D path. size: r | [w,h] | array of those.
export function sweep(pts, size, { steps, seg = 14, n = 2, ref = V(1, 0, 0), caps = true, closed = false } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : V(...p)), closed, 'centripetal');
  steps = steps ?? Math.max(1, (pts.length - 1) * 12); if (pts.length === 2) steps = 1; else steps = dt(steps, Math.min(steps, (pts.length - 1) * 2)); seg = dt(seg, 5);
  const S = Array.isArray(size) && Array.isArray(size[0]) ? size : [size, size].map(s => Array.isArray(s) ? s : [s, s]);
  const P = [], ring = (p, T, w, h) => {
    const a = V(0, 0, 0).crossVectors(T, ref); if (a.lengthSq() < 1e-6) a.crossVectors(T, V(0, 1, 0.01)); a.normalize();
    const b = V(0, 0, 0).crossVectors(a, T).normalize();
    for (let j = 0; j <= seg; j++) { const t = j / seg * Math.PI * 2; P.push(p.clone().addScaledVector(b, spow(Math.cos(t), 2 / n) * w).addScaledVector(a, spow(Math.sin(t), 2 / n) * h)); }
  };
  let rows = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, p = c.getPointAt(t), T = c.getTangentAt(t), u = t * (S.length - 1), k = Math.min(S.length - 2, Math.floor(u));
    const w = lerp(S[k][0], S[k + 1][0], u - k), h = lerp(S[k][1], S[k + 1][1], u - k);
    if (caps && !closed && i === 0) { ring(p, T, 1e-4, 1e-4); ring(p, T, w * 0.96, h * 0.96); rows += 2; }
    ring(p, T, w, h); rows++;
    if (caps && !closed && i === steps) { ring(p, T, w * 0.96, h * 0.96); ring(p, T, 1e-4, 1e-4); rows += 2; }
  }
  return gridGeo(P, rows, seg + 1, true, true);
}
export const rod = (a, b, r, r2 = r, seg = 16) => {
  seg = dt(seg, r < 0.004 ? 3 : 6);
  a = a.isVector3 ? a : V(...a); b = b.isVector3 ? b : V(...b);
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r2, r, d.length(), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
};
// Turned part around the X axis; profile is [[radius, x], ...]
export function turn(prof, seg = 48, a0 = 0, len = Math.PI * 2) {
  seg = dt(seg, seg < 9 ? seg : 10);
  const P = [], rows = prof.length;
  for (const [r, x] of prof) for (let j = 0; j <= seg; j++) { const a = a0 + j / seg * len; P.push(V(x, Math.sin(a) * r, Math.cos(a) * r)); }
  return gridGeo(P, rows, seg + 1, len > 6.28, true);
}
export const rbox = (w, h, d, r = 0.01, s = 3) => DETAIL.k < 1 && Math.max(w, h, d) < 0.3 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, dt(s, 1), Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const ball = (r, sx = 1, sy = 1, sz = 1, a = 28, b = 20) => new THREE.SphereGeometry(r, dt(a, 8), dt(b, 6)).scale(sx, sy, sz);
export const ring = (r, t, seg = 48, rad = 10) => new THREE.TorusGeometry(r, t, rad, seg);
export function mirror(g) {
  g = g.clone().scale(-1, 1, 1); const i = g.index;
  if (i) for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); }
  return g;
}
// Flat plate around the X axis with round holes (brake discs, sprockets, covers)
export function plate(R, r, holes, th) {
  const s = new THREE.Shape(); s.absarc(0, 0, R, 0, Math.PI * 2);
  if (r) { const h = new THREE.Path(); h.absarc(0, 0, r, 0, Math.PI * 2); s.holes.push(h); }
  for (const [x, y, q] of holes || []) { const h = new THREE.Path(); h.absarc(x, y, q, 0, Math.PI * 2); s.holes.push(h); }
  return new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false, curveSegments: dt(40, 5) }).translate(0, 0, -th / 2).rotateY(Math.PI / 2);
}
export function extrude(pts, depth, bevel = 0.004) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 }).translate(0, 0, -depth / 2);
}

// Collects geometry per material and merges it, so a bike with hundreds of parts draws in a few calls.
export class Build {
  constructor() { this.m = new Map(); }
  add(mat, g, p, r, s) {
    if (!g.index) { const n = g.attributes.position.count, a = new Array(n); for (let i = 0; i < n; i++) a[i] = i; g.setIndex(a); }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (s) g.scale(...(Array.isArray(s) ? s : [s, s, s]));
    if (r) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r)));
    if (p) g.translate(...p);
    if (!this.m.has(mat)) this.m.set(mat, []); this.m.get(mat).push(g); return this;
  }
  both(mat, g, p, r, s) { const t = new Build(); t.add(mat, g, p, r, s); const q = t.m.get(mat)[0]; this.add(mat, q); this.add(mat, mirror(q)); return this; }
  into(group) {
    for (const [mat, gs] of this.m) { const mesh = new THREE.Mesh(gs.length > 1 ? mergeGeometries(gs) : gs[0], mat); mesh.castShadow = !mat.transparent; mesh.receiveShadow = true; group.add(mesh); }
    return group;
  }
}
