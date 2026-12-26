// Santa's hat and the fur trims of his suit
import * as THREE from 'three';
import { V, gridGeo, sweep, clamp, lerp, smooth } from './geo.js';
import { Locks, sway } from './face.js';

export const RED = '#a30d16';
export const furMaterial = () => new THREE.MeshPhysicalMaterial({ color: 0xb4b1aa, vertexColors: true, roughness: 0.96, side: THREE.DoubleSide, sheen: 0.3, sheenRoughness: 0.6, sheenColor: new THREE.Color(1, 1, 1) });
const seeded = s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

// A soft roll of fur along a closed ring. at(a) gives the middle of the roll, rx its thickness outwards and ry its half height.
export function furRing(at, rx, ry, low, seed = 7, Q = new Locks()) {
  const r = seeded(seed), n = low ? 90 : 1700, rows = low ? 20 : 110, cols = low ? 7 : 16, P = [], mid = V(0, 0, 0); for (let i = 0; i < 8; i++) mid.add(at(i / 8 * 6.2832)); mid.multiplyScalar(1 / 8);
  const out = a => { const c = at(a), t = at(a + 0.02).sub(at(a - 0.02)).normalize(), u = V(0, 1, 0), o = V(0, 0, 0).crossVectors(u, t).normalize(); if (o.dot(c.clone().sub(mid)) < 0) o.negate(); return { c, t, u, o }; }, spot = (a, f, k) => { const { c, o, u } = out(a), l = k * (1 + 0.09 * Math.sin(a * 9 + f * 2) + 0.07 * Math.sin(a * 17 - f) + 0.06 * Math.sin(a * 41 + f * 3) * Math.sin(f * 5 + a * 13)); return c.addScaledVector(o, Math.cos(f) * rx * l).addScaledVector(u, Math.sin(f) * ry * l); };
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) P.push(spot(i / rows * 6.2832, j / cols * 6.2832, 0.95)); Q.grid(P, rows + 1, cols + 1, 0.82, () => 0);
  for (let k = 0; k < n; k++) { const a = r() * 6.2832, f = lerp(-2.1, 2.1, r()), { o, t, u } = out(a), N = o.clone().multiplyScalar(Math.cos(f)).addScaledVector(u, Math.sin(f)).normalize(), p = spot(a, f, 0.88), l = lerp(0.005, 0.0095, r()), d = t.clone().multiplyScalar(r() * 2 - 1).addScaledVector(u, (r() - 0.6) * 1.4); Q.add([0, 0.5, 1].map(q => p.clone().addScaledVector(N, l * 0.75 * Math.sin(q * 2)).addScaledVector(d, l * q * q * 0.9)), N, low ? 0.006 : 0.0030, 0.98 + 0.2 * r(), 0.2); }
  return Q;
}
export const circle = (r, y = 0, kz = 1) => a => V(Math.cos(a) * r, y, Math.sin(a) * r * kz);

// Hat: a wide crown that folds over to the side and ends in a pompom, all in helmet space
const SPINE = [[0, 0.046, -0.004, 0.0905, 0.1040], [0, 0.092, -0.008, 0.0865, 0.0995], [-0.003, 0.132, -0.013, 0.0700, 0.0790], [-0.018, 0.166, -0.026, 0.0500, 0.0550], [-0.050, 0.186, -0.048, 0.0355, 0.0380], [-0.090, 0.174, -0.070, 0.0275, 0.0285], [-0.119, 0.136, -0.084, 0.0215, 0.0215], [-0.132, 0.090, -0.090, 0.0150, 0.0150], [-0.135, 0.052, -0.091, 0.0070, 0.0070]];
export function makeHat(flow) {
  const cloth = new THREE.MeshPhysicalMaterial({ roughness: 0.92, sheen: 0.3, sheenRoughness: 0.5, side: THREE.DoubleSide }), fur = furMaterial(); sway(cloth, flow); sway(fur, flow);
  return { cloth, fur, build(g, low) {
    const curve = [0, 1, 2].map(() => 0), at = (t, m) => { const N = SPINE.length - 1, u = clamp(t, 0, 1) * N, i = Math.min(N - 1, u | 0), f = u - i, q = k => SPINE[clamp(k, 0, N)][m], a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2); return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); }, pos = t => V(at(t, 0), at(t, 1), at(t, 2));
    const rows = low ? 26 : 90, cols = low ? 20 : 64, P = [], S = []; let X = V(1, 0, 0), len = 0, prev = pos(0);
    for (let i = 0; i <= rows; i++) { const t = i / rows, c = pos(t), T = pos(Math.min(1, t + 0.01)).sub(pos(Math.max(0, t - 0.01))).normalize(); X.addScaledVector(T, -X.dot(T)).normalize(); const Z = V(0, 0, 0).crossVectors(X, T).normalize(), w = at(t, 3), d = at(t, 4), fold = smooth(0.18, 0.4, t) * smooth(1, 0.8, t); if (t > 0.36) len += c.distanceTo(prev); prev = c; S.push(len);
      for (let j = 0; j <= cols; j++) { const a = j / cols * 6.2832, s = Math.sin(a), k = Math.cos(a), wr = 1 + fold * (0.055 * Math.sin(t * 46 + 2.2 * Math.sin(a + 1)) + 0.035 * Math.sin(a * 3 + t * 22)) + 0.012 * Math.sin(a * 5 + t * 9) * smooth(0.05, 0.2, t), up = 0.027 * smooth(0.3, 0.85, k) * smooth(0.22, 0, t); P.push(c.clone().addScaledVector(X, s * w * wr).addScaledVector(Z, k * d * wr).add(V(0, up, 0))); } }
    const G = gridGeo(P, rows + 1, cols + 1, true, false), uv = G.attributes.uv; for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) uv.setY(i * (cols + 1) + j, S[i]);
    const Q = furRing(a => { const f = smooth(0.3, 0.85, Math.cos(a)); return V(0.0915 * Math.sin(a), lerp(0.046, 0.0735, f), -0.004 + 0.1045 * Math.cos(a)); }, 0.0135, 0.0205, low, 11); for (let i = 1; i < Q.u.length; i += 2) Q.u[i] = 0;
    const from = Q.u.length, r = seeded(5), C = pos(1).add(V(-0.001, -0.022, 0)), R = 0.021, B = []; for (let i = 0; i <= 10; i++) for (let j = 0; j <= 16; j++) { const e = (i / 10 - 0.5) * Math.PI, a = j / 16 * 6.2832; B.push(V(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)).multiplyScalar(R).add(C)); } Q.grid(B, 11, 17, 0.82, () => 0);
    for (let k = 0; k < (low ? 60 : 900); k++) { const y = r() * 2 - 1, a = r() * 6.2832, h = Math.sqrt(1 - y * y), N = V(h * Math.sin(a), y, h * Math.cos(a)), d = V(r() - 0.5, r() - 0.6, r() - 0.5), l = lerp(0.007, 0.012, r()); Q.add([0, 0.5, 1].map(q => C.clone().addScaledVector(N, R * 0.92 + l * 0.8 * Math.sin(q * 2)).addScaledVector(d, l * q * q * 1.4)), N, low ? 0.006 : 0.0030, 0.98 + 0.2 * r(), 0.2); }
    for (let i = from + 1; i < Q.u.length; i += 2) Q.u[i] = len + 0.02;
    for (const [q, m] of [[G, cloth], [Q.geo(), fur]]) { const o = new THREE.Mesh(q, m); o.castShadow = true; o.receiveShadow = m === cloth; o.frustumCulled = false; g.add(o); }
  } };
}
// how far hair must be pulled in to stay inside the hat
export const insideHat = p => { const line = lerp(0.046, 0.073, smooth(0.3, 0.85, p.z / (Math.hypot(p.x, p.z) || 1))) - 0.008; if (p.y < line) return 1; const y = Math.max(0, p.y - 0.046), hw = 0.084 * Math.sqrt(Math.max(0.05, 1 - (y / 0.105) ** 2.4)), hd = hw * 1.15, e = Math.hypot(p.x / hw, (p.z + 0.006) / hd, 0); return Math.min(1, 1 / Math.max(e, 1e-6), 0.128 / Math.max(p.y, 1e-6)); };
