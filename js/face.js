// The rider's head: a sculpted face with adjustable features, plus hair and beard grown lock by lock.
import * as THREE from 'three';
import { muddy } from './mud.js';
import { V, DETAIL, Build, gridGeo, surf, sweep, turn, ball, clamp, lerp, smooth } from './geo.js';

export const HAIRS = ['Shaved', 'Buzz cut', 'Short', 'Messy', 'Curly', 'Long', 'Ponytail', 'Cap', 'Beanie'];
export const BEARDS = ['Full beard', 'Goatee', 'Moustache only'];
export const FACE = { hair: 2, hairColor: '#2b1b12', beard: 0, beardStyle: 0, beardColor: '#2b1b12', eyes: '#5a3d22', brows: 0.45, nose: 0.4, jaw: 0.5, smile: 0.55, age: 0.25 };
// The numbers everything else is built from. Neutral is 178 cm and an average build.
export const cm = c => Math.round(120 + c.height * 90), kg = c => Math.round((17.5 + c.weight * 28) * (cm(c) / 100) ** 2);
export function bodyOf(c) { const h = cm(c), w = c.weight; return { K: h / 178, fat: Math.max(0, (w - 0.22) / 0.78), thin: Math.max(0, (0.22 - w) / 0.22), fem: c.gender === 1 ? 1 : 0, kid: 1 - smooth(128, 156, h) }; }

const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const g1 = (x, m, s) => Math.exp(-(((x - m) / s) ** 2)), g2 = (x, y, mx, my, sx, sy) => Math.exp(-(((x - mx) / sx) ** 2) - ((y - my) / sy) ** 2);
// Head outline from under the chin to the crown: height, half width, front, back, squareness
const ROWS = [[-0.066, 0.044, 0.026, -0.060, 2], [-0.084, 0.041, 0.060, -0.058, 1.9], [-0.0865, 0.046, 0.078, -0.060, 1.8], [-0.080, 0.0525, 0.0885, -0.064, 1.75], [-0.066, 0.058, 0.0905, -0.071, 1.8], [-0.050, 0.0625, 0.0895, -0.079, 1.9], [-0.034, 0.066, 0.0915, -0.085, 1.95], [-0.015, 0.0695, 0.0915, -0.091, 2.05], [0.005, 0.0725, 0.0895, -0.095, 2.15], [0.024, 0.0742, 0.0875, -0.098, 2.25], [0.045, 0.0752, 0.0915, -0.099, 2.25], [0.068, 0.0748, 0.0905, -0.097, 2.15], [0.092, 0.0675, 0.078, -0.088, 2.05], [0.110, 0.051, 0.054, -0.069, 2], [0.1205, 0.028, 0.026, -0.041, 2], [0.1235, 0.0005, -0.006, -0.0075, 2]];
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const row = v => { const N = ROWS.length - 1, u = clamp(v, 0, 1) * N, i = Math.min(N - 1, u | 0), t = u - i, q = k => ROWS[clamp(k, 0, N)]; return [0, 1, 2, 3, 4].map(m => cr(q(i - 1)[m], q(i)[m], q(i + 1)[m], q(i + 2)[m], t)); };
const EYE = V(0.0315, 0.0245, 0.0738);

function shape(c) {
  const b = bodyOf(c), no = lerp(0.72, 1.55, c.nose) * lerp(1, 0.5, b.kid) * lerp(1, 0.86, b.fem), jaw = lerp(0.9, 1.13, c.jaw) * lerp(1, 0.91, b.fem) * lerp(1, 1.05, b.kid), sm = (c.smile - 0.45) * 1.8, old = c.age * (1 - b.kid), fat = b.fat;
  const mouthY = x => -0.0418 + sm * (x / 0.024) ** 2 * 0.0058 - Math.max(0, sm) * 0.0012, mw = 0.0235 * lerp(1, 0.94, b.fem) * (1 + Math.max(0, sm) * 0.12), lipK = lerp(1, 1.3, b.fem);
  const at = (az, v, raw) => {
    let [y, W, zf, zb, n] = row(v); const low = smooth(0.0, -0.05, y), s = Math.sin(az), k = Math.cos(az), p = 2 / n;
    W *= lerp(1, jaw, low) * (1 - b.thin * 0.05 * low) + fat * (0.17 * g1(y, -0.045, 0.04)); if (fat && y < -0.04) { zf += fat * 0.006; y -= fat * 0.014 * smooth(-0.055, -0.085, y) * Math.max(0, k); }
    y += 0.030 * smooth(-0.045, -0.086, y) * (1 - Math.max(0, k)) ** 1.3; let x = Math.sign(s) * Math.abs(s) ** p * W, z = Math.sign(k) * Math.abs(k) ** p * (k > 0 ? zf : -zb); if (raw) return V(x, y, z);
    if (k > 0) { const a = Math.abs(x), f = smooth(0, 0.35, k); let d = 0, up = 0;
      d += 0.0045 * lerp(1.15, 0.45, b.fem) * lerp(1, 0.3, b.kid) * g2(a, y, 0.028, 0.0435, 0.021, 0.0075); d -= 0.0125 * g2(a, y, 0.031, 0.0245, 0.0165, 0.0125); d -= 0.002 * g2(a, y, 0, 0.0365, 0.012, 0.006); // brow and sockets
      d += (0.0045 + 0.006 * b.kid + 0.007 * fat) * g2(a, y, 0.045, -0.004 - 0.008 * fat, 0.018, 0.018); d -= b.thin * 0.004 * g2(a, y, 0.047, -0.03, 0.014, 0.018); // cheeks
      const ny = clamp((0.040 - y) / 0.050, 0, 1), nb = y > -0.0095 ? 0.005 + 0.0185 * ny ** 1.5 : 0.0235 * smooth(-0.0235, -0.0125, y), nw = lerp(0.0062, 0.0098, ny * ny) * lerp(0.92, 1.12, c.nose); // nose: bridge, tip, wings, nostrils
      if (y < 0.05 && y > -0.03) { d += nb * no * smooth(0.05, 0.034, y) * Math.exp(-((a / nw) ** 2.3)); d += 0.0095 * no * g2(a, y, 0.0112 * lerp(0.9, 1.2, c.nose), -0.0122, 0.0052, 0.0062); d -= 0.0052 * g2(a, y, 0.0062, -0.0192, 0.0032, 0.0024); }
      const my = mouthY(x), e = Math.max(0, 1 - (a / mw) ** 2.4) ** 0.6; // lips
      d += 0.0048 * lipK * e * g1(y, my + 0.0052 - 0.0012 * g1(a, 0, 0.003), 0.0042); d += 0.0056 * lipK * e * g1(y, my - 0.0056, 0.0048); d -= 0.0046 * Math.max(0, 1 - (a / (mw * 1.1)) ** 4) * g1(y, my, 0.0017); d += 0.0035 * g2(a, y, 0, -0.038, 0.026, 0.014);
      d -= 0.0036 * g2(a, y, 0, -0.0575, 0.016, 0.0045); d -= 0.005 * b.kid * smooth(-0.03, -0.07, y); d += 0.0045 * lerp(0.6, 1.4, c.jaw) * (1 - 0.6 * b.kid) * g2(a, y, 0, -0.0735, 0.015, 0.010); d -= 0.0014 * g2(a, y, 0, -0.0285, 0.0026, 0.006);
      d -= g2(a, y, mw + 0.0025, mouthY(mw), 0.0035, 0.004) * 0.0022; const fold = 0.0135 + (-0.012 - y) * 0.62; if (y < -0.010 && y > -0.052) d -= (0.0008 * (1 - b.fem) * (1 - b.kid) + 0.0026 * old + 0.0010 * Math.max(0, sm) + 0.002 * fat) * g1(a, fold + 0.003, 0.0026) * smooth(-0.052, -0.04, y);
      if (old > 0.05) { d -= old * 0.0013 * (g1((y - 0.060) % 0.0088, 0, 0.0015) + g1((y - 0.060) % 0.0088, 0.0088, 0.0015)) * smooth(0.056, 0.061, y) * smooth(0.090, 0.082, y) * smooth(0.05, 0.03, a) * 1.5; d += old * 0.0028 * g2(a, y, 0.030, 0.0085, 0.012, 0.0035); d -= old * 0.002 * g2(a, y, 0.030, 0.0035, 0.015, 0.0022); d -= old * 0.0022 * g2(a, y, 0.0062, 0.045, 0.0018, 0.007); }
      z += d * f; x += Math.sign(x) * d * (1 - f) * 0.6; y += up; }
    return V(x, y, z);
  };
  return { at, b, mouthY, mw, old, jaw, fat };
}
// where hair and beard grow, 0 to 1
const scalp = (az, y) => { const a = Math.abs(az), line = a < 1.0 ? lerp(0.083, 0.070, smooth(0.25, 0.85, a)) : a < 1.45 ? lerp(0.070, 0.004, smooth(1.0, 1.32, a)) : a < 1.95 ? lerp(0.004, 0.030, smooth(1.45, 1.6, a)) : lerp(0.030, -0.050, smooth(1.9, 2.5, a)); return smooth(line - 0.004, line + 0.005, y); };
const stache = (x, y, s) => { const a = Math.abs(x); return smooth(0.034, 0.028, a) * smooth(-0.0195 - a * 0.25, -0.0235 - a * 0.25, y) * smooth(s.mouthY(x) + 0.0065 - a * 0.1, s.mouthY(x) + 0.0095 - a * 0.1, y); };
const beardAt = (az, x, y, s, style) => { const a = Math.abs(az), m = stache(x, y, s); if (style === 2) return m; const top = a < 0.5 ? -0.040 : a < 1.15 ? lerp(-0.040, -0.018, smooth(0.5, 1.15, a)) : lerp(-0.018, 0.016, smooth(1.15, 1.35, a)); let f = smooth(top + 0.003, top - 0.005, y) * smooth(1.62, 1.45, a); if (style === 1) f *= smooth(0.034, 0.027, Math.abs(x)); const lip = smooth(s.mw + 0.004, s.mw - 0.002, Math.abs(x)) * smooth(s.mouthY(x) - 0.0145, s.mouthY(x) - 0.0115, y); return Math.max(m, f * (1 - lip)); };

// Many thin arched ribbons in one mesh. uv.y holds the distance from the root in metres, for the sway in the shader.
export class Locks {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.i = []; }
  add(P, N, w, tone, tip = 0.12) { const base = this.p.length / 3, L = P.length; let s = 0; const T = V(0, 0, 0), S = V(0, 0, 0), M = V(0, 0, 0);
    for (let k = 0; k < L; k++) { T.subVectors(P[Math.min(L - 1, k + 1)], P[Math.max(0, k - 1)]).normalize(); S.crossVectors(T, N).normalize(); M.crossVectors(S, T); if (k) s += P[k].distanceTo(P[k - 1]); const t = k / (L - 1), r = w * lerp(0.75, 1, Math.min(1, t * 4)) * lerp(1, tip, t * t * t), q = tone * lerp(0.62, 1.08, smooth(0, 0.55, t));
      for (const e of [-1, 0, 1]) { this.p.push(P[k].x + S.x * r * e + M.x * (e ? 0 : r * 0.55), P[k].y + S.y * r * e + M.y * (e ? 0 : r * 0.55), P[k].z + S.z * r * e + M.z * (e ? 0 : r * 0.55)); this.n.push(M.x * 0.75 + S.x * e * 0.66, M.y * 0.75 + S.y * e * 0.66, M.z * 0.75 + S.z * e * 0.66); const z = q * (e ? 0.86 : 1); this.c.push(z, z, z); this.u.push(e * 0.5 + 0.5, s); }
      if (k < L - 1) for (let e = 0; e < 2; e++) { const a = base + k * 3 + e; this.i.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } } }
  grid(P, rows, cols, tone, len) { const g = gridGeo(P, rows, cols, true, false), base = this.p.length / 3; P.forEach((q, k) => { this.p.push(q.x, q.y, q.z); this.c.push(tone, tone, tone); this.u.push(0, len(q)); }); this.n.push(...g.attributes.normal.array); for (const k of g.index.array) this.i.push(base + k); g.dispose(); }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['uv', this.u, 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n)); g.setIndex(this.i); return g; }
}

// long soft things swing with gravity and wind: uv.y is the distance from the fixed end
export function sway(m, flow) { m.onBeforeCompile = s => { Object.assign(s.uniforms, flow); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uFlow; uniform float uPart,uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat hs=max(0.,uv.y-.012);float hw=length(uFlow);transformed+=uFlow*hs+vec3(sin(uT*9.+position.y*24.+position.x*30.),0.,cos(uT*7.+position.y*19.))*hs*uPart*.13;transformed.x*=1.+uPart*hs*1.6;'); }; }
export function makeFace(L, low) {
  const head = new THREE.Group(), flow = { uFlow: { value: V(0, 0, 0) }, uPart: { value: 0 }, uT: { value: 0 } };
  const pores = L.leather.clone(); pores.wrapS = pores.wrapT = THREE.RepeatWrapping; pores.repeat.set(9, 9); pores.needsUpdate = true;
  const skin = new THREE.MeshPhysicalMaterial({ roughness: 0.52, vertexColors: true, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xff9a7a), normalMap: pores, normalScale: new THREE.Vector2(0.1, 0.1) }), flat = new THREE.MeshPhysicalMaterial({ roughness: 0.52, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xff9a7a) });
  const eyeW = new THREE.MeshPhysicalMaterial({ color: 0xf0ebe4, roughness: 0.12, clearcoat: 1 }), iris = new THREE.MeshPhysicalMaterial({ roughness: 0.1, clearcoat: 1 }), pupil = new THREE.MeshPhysicalMaterial({ color: 0x050505, roughness: 0.05, clearcoat: 1 }), lash = new THREE.MeshStandardMaterial({ color: 0x120d0a, roughness: 0.8 }), cloth = new THREE.MeshStandardMaterial({ roughness: 0.92, side: THREE.DoubleSide, normalMap: L.leather, normalScale: new THREE.Vector2(0.6, 0.6) });
  const hairy = () => { const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.56, side: THREE.DoubleSide, sheen: 0.15, sheenRoughness: 0.4 }); sway(m, flow); return m; };
  const hairM = hairy(), beardM = hairy(), browM = hairy();
  const mk = m => { const o = new THREE.Mesh(new THREE.BufferGeometry(), m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; return o; }, skull = mk(skin), hairO = mk(hairM), beardO = mk(beardM), browO = mk(browM), parts = new THREE.Group(), lids = new THREE.Group(), hat = new THREE.Group(); browO.castShadow = false;
  head.add(skull, hairO, beardO, browO, parts, lids, hat); lids.position.copy(V(0, EYE.y, EYE.z));
  const wipe = g => { for (const o of [...g.children]) { g.remove(o); o.geometry.dispose(); } }, set = (o, g) => { o.geometry.dispose(); o.geometry = g; };
  const build = f => { const d = DETAIL.k; DETAIL.k = low ? 0.34 : 1; try { f(); } finally { DETAIL.k = d; } };

  let S, kF = '', kH = '', kB = '', C = null, on = true, cover = null;
  function face(c) {
    S = shape(c); const { at, b, mouthY, mw } = S, na = low ? 44 : 126, ne = low ? 44 : 126, P = [], col = new Float32Array((na + 1) * (ne + 1) * 3), base = new THREE.Color(c.skin).multiplyScalar(0.86), red = base.clone().multiply(new THREE.Color(1.04, 0.72, 0.68)), lipC = base.clone().multiply(b.fem ? new THREE.Color(0.86, 0.40, 0.40) : new THREE.Color(0.80, 0.50, 0.47)), hc = new THREE.Color(c.hairColor), bc = new THREE.Color(c.beardColor), dark = base.clone().multiplyScalar(0.18), q = new THREE.Color();
    const st = c.beard > 0.01 ? smooth(0, 0.1, c.beard) * 0.62 : 0, cut = [0.22, 0.8, 0.95, 0.95, 1, 0.95, 0.95, 0.9, 0.9][c.hair], r = rng(5);
    for (let i = 0; i <= ne; i++) for (let j = 0; j <= na; j++) { const u = j / na * 2 - 1, az = Math.sign(u) * Math.PI * Math.abs(u) ** 1.4, v = lerp(i / ne, smooth(0, 1, i / ne), -0.25), p = at(az, v), a = Math.abs(p.x), y = p.y, front = Math.cos(az) > 0 ? 1 : 0; P.push(p); q.copy(base);
      if (front) { q.lerp(red, 0.55 * g2(a, y, 0, -0.008, 0.012, 0.010) + 0.42 * g2(a, y, 0.045, -0.006, 0.016, 0.014) + 0.2 * g2(a, y, 0, -0.073, 0.014, 0.01)); q.lerp(dark, 0.16 * g2(a, y, 0.028, 0.012, 0.013, 0.005) * (0.5 + S.old) + 0.85 * g2(a, y, 0.0062, -0.0196, 0.0030, 0.0020)); const my = mouthY(p.x), e = smooth(mw * 1.03, mw * 0.86, a), t = Math.max(0, 1 - (a / mw) ** 2.2) ** 0.5; q.lerp(lipC, 0.9 * e * smooth(my + 0.0095 * t + 0.0012, my + 0.0080 * t, y) * smooth(my - 0.0112 * t - 0.0012, my - 0.0095 * t, y)); q.lerp(dark, 0.75 * e * g1(y, my, 0.0011)); }
      const grain = 0.9 + 0.2 * r(), hs = scalp(az, y); if (hs > 0) { q.lerp(hc, clamp(hs * cut * grain, 0, 1)); if (c.hair === 1) p.addScaledVector(V(p.x, p.y - 0.02, p.z).normalize(), 0.0018 * hs * grain); }
      if (st) { const m = beardAt(az, p.x, y, S, c.beardStyle); if (m) q.lerp(bc, clamp(m * (c.beard > 0.14 ? 0.85 : st) * grain, 0, 1)); }
      const k = (i * (na + 1) + j) * 3; col[k] = q.r; col[k + 1] = q.g; col[k + 2] = q.b; }
    const g = gridGeo(P, ne + 1, na + 1, true, true); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); set(skull, g); flat.color.copy(base);
    wipe(parts); wipe(lids); build(() => { const B = new Build(), ek = 1 + 0.3 * b.kid + 0.09 * b.fem * (1 - b.kid), R = 0.0125 * ek, open = lerp(0.36, 0.27, Math.max(0, c.smile - 0.5) * 2) + 0.10 * b.kid + 0.05 * b.fem - 0.06 * S.old;
      for (const s of [-1, 1]) { const E = [s * EYE.x, EYE.y, EYE.z]; B.add(eyeW, ball(R, 1, 1, 1, 30, 22), E); const disc = (r0, lift) => { const Q = []; for (let i = 0; i <= 5; i++) for (let j = 0; j <= 28; j++) { const rr = r0 * i / 5, a = j / 28 * 6.2832; Q.push(V(Math.cos(a) * rr, Math.sin(a) * rr, Math.sqrt(R * R - rr * rr) + lift)); } return gridGeo(Q, 6, 29, true, true); }; iris.side = pupil.side = THREE.DoubleSide; B.add(iris, disc(0.0064 * ek, 0.00025), E); B.add(pupil, disc(0.0027 * ek, 0.0005), E);
        const lid = (e0, e1, k) => { const Q = [], nu = low ? 10 : 26, nv = low ? 4 : 10; for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { const a = lerp(-1.5, 1.5, j / nu), w = Math.max(0, 1 - (a / 1.42) ** 2) ** 0.55, el = lerp(e0 * w + 0.02 * a * s, e1, i / nv), r = R * k; Q.push(V(Math.sin(a) * Math.cos(el) * r * 1.16, Math.sin(el) * r, Math.cos(a) * Math.cos(el) * r)); } return gridGeo(Q, nv + 1, nu + 1, false, e1 > e0); };
        B.add(flat, lid(-0.32, -1.5, 1.07), E); B.add(flat, new THREE.SphereGeometry(0.0034, low ? 6 : 14, low ? 4 : 10), [s * 0.0185, EYE.y - 0.0015, EYE.z + 0.0065]);
        const U = new Build(); U.add(flat, lid(open, 1.5, 1.085), [s * EYE.x, 0, 0]); const e = []; for (let j = 0; j <= 10; j++) { const a = lerp(-1.25, 1.25, j / 10), w = Math.max(0, 1 - (a / 1.42) ** 2) ** 0.55, el = open * w + 0.02 * a * s, r = R * 1.09; e.push([Math.sin(a) * Math.cos(el) * r * 1.16, Math.sin(el) * r, Math.cos(a) * Math.cos(el) * r]); } U.add(lash, sweep(e, [[0.0004, 0.0004], [0.0005 + 0.0004 * b.fem, 0.0007 + 0.0014 * b.fem], [0.0004, 0.0004]], { seg: 6 }), [s * EYE.x, 0, 0]); U.into(lids);
        const ear = [s * (S.at(1.62, 0.55).x * 0 + 0.0735), 0.006, -0.012], er = [0.08, s * 0.42, s * -0.1]; B.add(flat, ball(0.0158, 0.40, 1.35, 0.86, 22, 18), [ear[0] + s * 0.0015, ear[1], ear[2]], er); B.add(flat, sweep([[0, -0.0185, 0.004], [0.004 * s, -0.012, -0.007], [0.006 * s, 0.006, -0.0135], [0.0055 * s, 0.0205, -0.006], [0.003 * s, 0.021, 0.006], [0, 0.010, 0.0115]], [[0.0026, 0.0026], [0.0030, 0.0030], [0.0031, 0.0031], [0.0031, 0.0031], [0.0022, 0.0022]], { seg: 10 }), [ear[0] + s * 0.0022, ear[1], ear[2]], er); B.add(flat, ball(0.0046, 0.7, 1, 0.9, 12, 10), [ear[0] + s * 0.001, ear[1] - 0.020, ear[2] + 0.008]); }
      const nw = (0.0515 - 0.006 * b.fem - 0.010 * b.kid) * (1 + 0.22 * b.fat - 0.05 * b.thin); B.add(flat, new THREE.CylinderGeometry(nw * 0.97, nw * 1.02, 0.105, low ? 12 : 30, 1, true).rotateX(0.09), [0, -0.1, -0.011]); B.into(parts); });
    parts.children.forEach(m => m.castShadow = false); lids.children.forEach(m => m.castShadow = false);
    const Q = new Locks(), r2 = rng(9), n = low ? 14 : 80, th = c.brows; for (const s of [-1, 1]) for (let k = 0; k < n; k++) { const t = r2(), w = lerp(0.0016, 0.0052, th) * Math.sin(Math.PI * clamp(0.18 + t * 0.8, 0, 1)), x = lerp(0.0095, 0.0505, t), y = 0.0425 + 0.0052 * Math.sin(t * 2.5) - 0.005 * t * t + (r2() - 0.5) * 2 * w, z = near(s * x, y), N = V(s * x * 6, 0.25, 1).normalize(), l = lerp(0.004, 0.0115, th) * (0.7 + 0.6 * r2()), a = V(s * x, y, z + 0.0004), d = V(s * lerp(0.35, 1, t), lerp(0.9, 0.12, Math.min(1, t * 1.6)), 0).normalize(); Q.add([0, 0.5, 1].map(q => { const p = a.clone().addScaledVector(d, l * q); p.z = Math.max(p.z, near(p.x, p.y)) + 0.0006 + Math.sin(q * 2.6) * 0.0016 * (0.5 + th); return p; }), N, lerp(0.0007, 0.0011, th) * (low ? 2 : 1), 0.8 + 0.4 * r2()); }
    set(browO, Q.geo());
  }
  function near(x, y) { // front surface depth at a point of the face
    let lo = 0.12, hi = 0.8; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; row(m)[0] < y ? lo = m : hi = m; } const [, W, , , n] = row(lo), t = Math.min(0.99, Math.abs(x) / W); return S.at(Math.sign(x) * Math.asin(Math.min(0.999, t ** (n / 2))), lo).z; }
  const nrm = (az, v) => { const a = S.at(az - 0.02, v, true), b = S.at(az + 0.02, v, true), c = S.at(az, v - 0.008, true), d = S.at(az, v + 0.008, true); return b.sub(a).cross(d.sub(c)).normalize(); };
  // push a point out of the skull, along the line from its middle
  const TAB = Array.from({ length: 400 }, (_, i) => row(0.14 + 0.86 * i / 399)), LV = Array.from({ length: 129 }, (_, i) => { const y = lerp(-0.08, 0.1235, i / 128); return TAB.find(t => t[0] >= y) || TAB[399]; }), inside = (x, y, z) => { if (y < -0.08 || y > 0.1234) return false; const [, W, f, b, n] = LV[((y + 0.08) / 0.2035 * 128) | 0]; return (Math.abs(x) / W) ** n + (Math.abs(z) / (z > 0 ? f : -b)) ** n < 1; };
  const out = (p, k = 1) => { if (p.y < -0.05) return p; const x = p.x, y = p.y - 0.03, z = p.z, d = Math.hypot(x, y, z) || 1e-6; if (!inside(x / k, y / k + 0.03, z / k)) return p; let a = 1, b = 0.2 / d; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; inside(x * m / k, y * m / k + 0.03, z * m / k) ? a = m : b = m; } return p.set(x * b, y * b + 0.03, z * b); };

  function hairs(c) {
    const h = c.hair, Q = new Locks(), r = rng(31), T = low ? 5 : 8, hatOn = h >= 7, n = (h < 2 ? 0 : hatOn ? 420 : h === 4 ? 1500 : 1300) * (low ? h === 5 ? 0.3 : 0.16 : 1) | 0; let made = 0;
    for (let k = 0; k < n * 3 && made < n; k++) { const az = (r() * 2 - 1) * Math.PI, v = lerp(0.3, 0.975, Math.sqrt(r()) * 0.75 + r() * 0.25), R1 = r(), R2 = r(), R3 = r(), p = S.at(az, v, true); if (scalp(az, p.y) < 0.5 || Math.abs(Math.abs(az) - 1.72) < 0.3 && p.y < 0.034 || hatOn && p.y > 0.055) continue; made++; const N = nrm(az, v), sx = Math.sign(p.x || 1), P = [];
      const back = V(0, -0.1, -1), side = V(sx * 0.9, -0.5, -0.35), d = V(0, 0, 0); let len, puff, grav, w = 0.0042, tail = 0; const top = smooth(0.06, 0.11, p.y);
      if (h === 2 || hatOn) { len = lerp(0.016, 0.046, top) * (0.7 + 0.6 * R1); puff = 0.5; grav = 0.25; d.copy(back).lerp(V(0.55, 0.15, -0.55), top).add(V((R2 - 0.5) * 0.5, 0, 0)); if (!top) d.set(sx * 0.1, -0.75, -0.6); }
      else if (h === 3) { len = 0.05 * (0.7 + 0.8 * R1); puff = 1.15; grav = 0.35; d.set((R2 - 0.5) * 2, 0.1, (R3 - 0.45) * 2); if (p.z > 0.02) { len *= 0.62; grav = 0.12; d.y = 0.5; d.z = Math.abs(d.z) * 0.5; } if (p.y < 0.055) { len *= 0.55; d.set((R2 - 0.5) * 0.4, -0.8, -0.7); puff = 0.6; } }
      else if (h === 4) { len = 0.075 * (0.8 + 0.4 * R1); puff = 2.2; grav = 0.1; d.set(R2 - 0.5, 0.1, R3 - 0.5); w = 0.0046; }
      else if (h === 5) { len = 0.27 * (0.8 + 0.3 * R1); puff = 0.38; grav = 1.5; d.copy(side); w = 0.0056; if (p.z > 0.02) d.set(sx * 1.2, 0.0, -0.75); else if (p.z < -0.045) d.set(p.x * 4 + (R2 - 0.5) * 0.3, -0.7, -0.45); }
      else { len = 0.17; puff = 0.12; grav = 0; tail = 1; w = 0.005; }
      const q = p.clone(); let D = N.clone().multiplyScalar(puff).add(d.normalize()).normalize(); const st = len / (T - 1);
      if (tail) { const e = V((R2 - 0.5) * 0.02, 0.05 + (R3 - 0.5) * 0.02, -0.112); for (let i = 0; i < T; i++) { const t = i / (T - 1); const m = p.clone().lerp(e, t); P.push(out(m, 1.035 + 0.02 * R1 * Math.sin(Math.PI * t))); } }
      else for (let i = 0; i < T; i++) { const t = i / (T - 1); if (h === 4) { const a = t * 11 + R1 * 6.28, rr = 0.0085 * Math.min(1, t * 3); P.push(p.clone().addScaledVector(N, len * 0.62 * t).add(V(Math.cos(a) * rr, Math.sin(a) * rr, Math.sin(a + 1) * rr))); continue; } P.push(out(q.clone(), 1.02 + 0.05 * R1 * (h === 5 ? 1.6 : 1) * Math.min(1, t * 4))); q.addScaledVector(D, st); out(q, 1.02 + 0.05 * R1); D.y -= grav * st * 22; if (h === 5) { const f = p.z > -0.02 ? 1 : 0; D.x += (Math.sin(t * 7 + R2 * 6) * 0.12); if (q.y < 0.05 && Math.abs(q.x) < 0.072 && q.z > 0.0) q.x = sx * 0.074; if (q.y < 0.0) D.z += (q.z > 0.02 ? -0.5 : 0) * f; } D.normalize(); }
      Q.add(P, N, w * (low ? 2.6 : 1), 0.62 + 0.42 * R3, 0.2); }
    if (h === 6) for (let k = 0; k < (low ? 26 : 150); k++) { const a = r() * 6.283, q = Math.sqrt(r()), P = []; for (let i = 0; i < T; i++) { const t = i / (T - 1), rr = (0.010 + 0.022 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05))) * q; P.push(V(Math.cos(a) * rr + Math.sin(t * 5) * 0.006, 0.056 + 0.035 * Math.sin(t * 2.2) - 0.24 * t * t + Math.sin(a) * rr * (1 - t), -0.108 - 0.055 * Math.sin(Math.min(1, t * 1.8) * 1.57) + Math.sin(a) * rr)); } Q.add(P, V(Math.cos(a) * 0.8, 0.3, Math.sin(a) - 0.4).normalize(), 0.0052 * (low ? 2.4 : 1), 0.72 + 0.5 * r(), 0.2); }
    if (on) squeeze(Q); set(hairO, Q.geo()); wipe(hat);
    if (hatOn) build(() => { const B = new Build(), cap = (k, lo, fr) => { const P = [], ne = 14, na = 40; for (let i = 0; i <= ne; i++) for (let j = 0; j <= na; j++) { const az = -Math.PI + j / na * 6.2832, f = smooth(0.3, 0.85, Math.cos(az)), el = lerp(lerp(lo, fr, f), 1.5706, i / ne), e = Math.cos(el); P.push(V(0.086 * k * e * Math.sin(az), 0.024 + 0.099 * k * Math.sin(el), -0.004 + (Math.cos(az) > 0 ? 0.1 : 0.1) * k * e * Math.cos(az))); } return gridGeo(P, ne + 1, na + 1, true, false); };
      if (h === 7) { B.add(cloth, cap(1.075, 0.12, 0.36)); B.add(cloth, surf([[[-0.07, 0.060, 0.058], [0, 0.066, 0.096], [0.07, 0.060, 0.058]], [[-0.066, 0.052, 0.11], [0, 0.061, 0.168], [0.066, 0.052, 0.11]]], 20, 8)); B.add(cloth, ball(0.006, 1, 0.6, 1), [0, 0.131, -0.004]); } else { B.add(cloth, cap(1.11, 0.1, 0.34)); const R = []; for (let j = 0; j < 40; j++) { const a = j / 40 * 6.2832, f = smooth(0.3, 0.85, Math.cos(a)); R.push(V(0.0945 * Math.sin(a), lerp(0.040, 0.064, f), -0.004 + 0.107 * Math.cos(a))); } B.add(cloth, sweep(R, [0.015, 0.0055], { closed: true, steps: 90, seg: 10, ref: V(0, 1, 0) })); } B.into(hat); });
  }
  // Under a helmet everything inside the shell is pressed in, and the rest hangs out below it
  function squeeze(Q) { if (!cover) return; const p = V(0, 0, 0); for (let i = 0; i < Q.p.length; i += 3) { p.set(Q.p[i], Q.p[i + 1], Q.p[i + 2]); const k = cover(p); if (k < 1) { Q.p[i] *= k; Q.p[i + 1] *= k; Q.p[i + 2] *= k; } } }

  function beard(c) {
    const b = c.beard, Q = new Locks(), style = c.beardStyle, g = clamp((b - 0.1) / 0.9, 0, 1); if (g > 0) { const r = rng(77), T = low ? 5 : 7, n = low ? 190 : lerp(1300, 2400, g) | 0, Lc = 0.0035 + 0.055 * g ** 1.3 + 0.27 * g ** 3.2, Ls = 0.003 + 0.035 * g ** 1.2 + 0.085 * g ** 3, Th = 0.0015 + 0.022 * g + 0.045 * g ** 3, wd = lerp(0.0016, 0.0062, Math.sqrt(g)) * (1 + 0.5 * g ** 3) * (low ? 2.3 : 1); let made = 0;
      if (g > 0.3 && style < 2) { const P = [], q = smooth(0.3, 0.7, g), len = Lc * 0.86, sx = (style ? 0.018 : 0.036) + Th * (style ? 0.2 : 0.42), ne = low ? 8 : 16, na = low ? 12 : 24; for (let i = 0; i <= ne; i++) for (let j = 0; j <= na; j++) { const t = i / ne, a = j / na * 6.2832, e = Math.sin(Math.PI * Math.min(1, 0.14 + 0.86 * t)) ** 0.6 * lerp(1, 0.72, t); P.push(V(Math.cos(a) * sx * e * q, -0.058 - len * t, 0.050 + 0.03 * t * g + Math.sin(a) * (0.022 + Th * 0.36) * e * q)); } Q.grid(P, ne + 1, na + 1, 0.3, p => Math.max(0, -0.075 - p.y)); }
      for (let k = 0; k < 40000 && made < n; k++) { const m = r() < (style === 2 ? 1 : 0.17), az = (r() * 2 - 1) * (m ? 0.48 : 1.6), v = m ? lerp(0.36, 0.5, r()) : lerp(0.055, 0.6, r()), R1 = r(), R2 = r(), R3 = r(), p = S.at(az, v), mo = stache(p.x, p.y, S); if (m ? mo < 0.5 : mo > 0.3 || beardAt(az, p.x, p.y, S, style) < 0.5) continue; made++; const N = nrm(az, v), sx = Math.sign(p.x || 1), P = [], a = Math.abs(az);
        if (m) { const l = (0.006 + 0.030 * g + 0.055 * g ** 3) * (0.75 + 0.5 * R1), th = 0.002 + 0.007 * g + 0.011 * g ** 3, curl = 0.045 * g ** 3; for (let i = 0; i < T; i++) { const t = i / (T - 1), o = lerp(0.35, 1, Math.min(1, Math.abs(p.x) / 0.02)); P.push(V(p.x + sx * l * t * lerp(0.75, 1, g) * o, p.y - l * (0.55 * t - 0.15 * t * t) * lerp(1.1, 0.75, g) + curl * t * t * t, p.z + th * Math.sin(Math.min(1, t * 1.6 + 0.15) * 2.2) * (0.6 + 0.7 * R2) + l * 0.12 * t - Math.max(0, Math.abs(p.x) + l * t * o - 0.03) * 0.55)); } Q.add(P, V(sx * 0.3, 0.35, 1).normalize(), wd * 0.8, 0.6 + 0.4 * R3, 0.1); continue; }
        const f = smooth(1.25, 0.45, a), l = lerp(Ls, Lc, f * f) * (0.72 + 0.4 * R1), thick = Th * lerp(0.55, 1, f) * (0.35 + 0.8 * R2), under = Math.max(0, -N.y); let x0 = p.x;
        for (let i = 0; i < T; i++) { const t = i / (T - 1), s = l * t, o = thick * (1 - Math.exp(-s / (thick * 0.9 + 0.002))), wav = g * 0.011 * Math.sin(t * lerp(3, 12, g) + R3 * 6.28) * t, dn = Math.max(0, s - o * 0.5); P.push(V(p.x + N.x * o * 1.1 + wav - x0 * t * t * 0.4 * g * (1 - g) * f + x0 * 1.5 * g ** 3 * Math.sin(2.5 * t) * f * (0.6 + 0.6 * R1), p.y + Math.min(0, N.y) * o * 0.4 - dn, p.z + Math.max(-0.01, N.z) * o + under * o * 0.7 + dn * 0.10 + g * 0.007 * Math.cos(t * lerp(3, 11, g) + R1 * 6.28) * t)); }
        Q.add(P, N.y < -0.6 ? V(N.x, 0, 1).normalize() : N, wd * (0.8 + 0.4 * R3), 0.58 + 0.42 * R3, 0.14); }
      if (on) squeeze(Q); }
    set(beardO, Q.geo());
  }
  let blink = 2, bt = 0; const sw = V(0, 0, 0), sv = V(0, 0, 0), want = V(0, 0, 0), qi = new THREE.Quaternion(), wq = new THREE.Quaternion();
  return {
    soil: mud => { muddy(skin, mud, { k: 0.42 }); muddy(flat, mud, { k: 0.42 }); muddy(hairM, mud, { k: 0.3 }); muddy(beardM, mud, { k: 0.55 }); muddy(cloth, mud, { k: 0.6 }); },
    flow, group: head, get mask() { return !C || C.beard < 0.2; },
    // helmetOn: null for a bare head, otherwise a function that says how far a point must shrink to stay inside the shell
    apply(c, shell, key, soft) {
      C = c; cover = shell; on = !!shell; const f = ['skin', 'gender', 'height', 'weight', 'nose', 'jaw', 'smile', 'age', 'brows', 'hair', 'hairColor', 'beardColor', 'beardStyle'].map(k => c[k]).join() + '|' + Math.min(c.beard, 0.15).toFixed(3), sh = ['gender', 'height', 'weight', 'jaw', 'nose', 'smile'].map(k => c[k]).join() + key;
      if (f !== kF) { kF = f; face(c); } const hk = c.hair + sh; if (hk !== kH) { kH = hk; hairs(c); } const bk = [c.beard, c.beardStyle, sh].join(); if (bk !== kB) { kB = bk; beard(c); }
      hairM.color.set(c.hairColor); browM.color.set(c.hairColor).multiplyScalar(0.62); beardM.color.set(c.beardColor); for (const m of [hairM, browM, beardM]) m.color.multiplyScalar(1 - 0.5 * (m.color.r * 0.3 + m.color.g * 0.6 + m.color.b * 0.1)); for (const m of [hairM, browM, beardM]) m.sheenColor.copy(m.color).lerp(new THREE.Color(1, 1, 1), 0.35); iris.color.set(c.eyes); cloth.color.set(c.buff);
      const { kid, fem } = bodyOf(c), sy = 1 - 0.15 * kid - 0.03 * fem * (1 - kid); head.scale.set(1 + 0.07 * kid - 0.02 * fem * (1 - kid), sy, 1); head.position.y = 0.024 * (1 - sy);
      hairO.visible = !on || soft || c.hair === 5 || c.hair === 6; hat.visible = !on;
    },
    tick(dt, speed) { bt += dt; flow.uT.value = bt % 1000; blink -= dt; if (blink < 0) blink = 1.8 + Math.random() * 4; const k = blink < 0.16 ? Math.sin(blink / 0.16 * Math.PI) : 0; lids.rotation.x = k * 0.98;
      // gravity and wind on long hair and beard, in the head's own space, with a little spring
      head.getWorldQuaternion(wq); qi.copy(wq).invert(); want.set(0, -1, 0).applyQuaternion(qi); want.y += 1; want.multiplyScalar(0.8); if (want.y > 0.6) want.z += 0.45; const w = smooth(2, 26, Math.abs(speed || 0)); want.y += 0.42 * w; want.z -= 0.16 * w; dt = Math.min(dt, 0.04); sv.addScaledVector(want.sub(sw), 90 * dt).multiplyScalar(Math.exp(-7 * dt)); sw.addScaledVector(sv, dt); if (sw.lengthSq() > 9) sw.setLength(3); flow.uFlow.value.copy(sw); flow.uPart.value = w; },
  };
}
