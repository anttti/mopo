// Luggage that opens: cuts a closed shell into a base and a hinged lid, lines it, and packs riding gear inside.
import * as THREE from 'three';
import { V, Build, loft, sweep, rod, turn, rbox, ball, ring, gridGeo, mirror, DETAIL } from './geo.js';

// Splits a geometry by the plane through o with normal n: [above, below, points along the cut]
function cut(g, o, n) {
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.index, out = [[], []], rim = [], D = o.dot(n);
  const vert = i => { const p = [P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), U.getX(i), U.getY(i)]; p.d = p[0] * n.x + p[1] * n.y + p[2] * n.z - D; return p; };
  const mix = (a, b) => { const t = a.d / (a.d - b.d); return a.map((v, i) => v + (b[i] - v) * t); };
  const ix = i => I ? I.getX(i) : i; for (let i = 0; i < (I || P).count; i += 3) {
    const T = [vert(ix(i)), vert(ix(i + 1)), vert(ix(i + 2))];
    for (const s of [0, 1]) { const poly = []; for (let k = 0; k < 3; k++) { const a = T[k], b = T[(k + 1) % 3], ia = s ? a.d < 0 : a.d >= 0, ib = s ? b.d < 0 : b.d >= 0; if (ia) poly.push(a); if (ia !== ib) { const m = mix(a, b); poly.push(m); if (!s) rim.push(V(m[0], m[1], m[2])); } } for (let k = 2; k < poly.length; k++) out[s].push(poly[0], poly[k - 1], poly[k]); }
  }
  const geo = v => { const q = new THREE.BufferGeometry(), f = (a, b) => new THREE.BufferAttribute(new Float32Array(v.flatMap(p => p.slice(a, b))), b - a); q.setAttribute('position', f(0, 3)); q.setAttribute('normal', f(3, 6)); q.setAttribute('uv', f(6, 8)); return q; };
  return [geo(out[0]), geo(out[1]), rim];
}
// The cut edge as an evenly spaced loop around the centre c
function loop(rim, c, n, count) {
  const x = Math.abs(n.x) < 0.9 ? V(1, 0, 0) : V(0, 0, 1); x.addScaledVector(n, -x.dot(n)).normalize(); const y = V(0, 0, 0).crossVectors(n, x), a = rim.map(p => { const d = p.clone().sub(c); return [Math.atan2(d.dot(y), d.dot(x)), p]; }).sort((p, q) => p[0] - q[0]), L = [];
  for (const [, p] of a) if (!L.length || L[L.length - 1].distanceTo(p) > 0.004) L.push(p); if (L[0].distanceTo(L[L.length - 1]) < 0.004) L.pop();
  const s = [0]; for (let i = 0; i < L.length; i++) s.push(s[i] + L[i].distanceTo(L[(i + 1) % L.length])); const len = s[L.length], R = []; for (let i = 0, k = 0; i < count; i++) { const t = i / count * len; while (s[k + 1] < t) k++; R.push(L[k].clone().lerp(L[(k + 1) % L.length], (t - s[k]) / (s[k + 1] - s[k]))); } return R;
}
const about = (g, c, k) => g.translate(-c.x, -c.y, -c.z).scale(k, k, k).translate(c.x, c.y, c.z);

// Fills base, lid, inside of the base and inside of the lid
function box(L, geo, o, n, c, k, { base, lid, inside, lidIn }) {
  const [up, down, rim] = cut(geo, o, n), low = DETAIL.k < 1, R = loop(rim, c, n, low ? 26 : 72), S = R.map(p => p.clone().sub(c).multiplyScalar(k).add(c));
  base.add(L.paint, down.clone()); lid.add(L.paint, up.clone()); inside.add(L.lining, about(down, c, k)); lidIn.add(L.lining, about(up, c, k));
  const lip = () => gridGeo([...R, R[0], ...S, S[0]].map(p => p.clone()), 2, R.length + 1, false); inside.add(L.black, lip()); lidIn.add(L.black, lip());
  const at = (q, h) => R.map(p => p.clone().sub(c).multiplyScalar(q).add(c).addScaledVector(n, h)), every = (a, m) => a.filter((_, i) => i % m === 0);
  base.add(L.chrome, sweep(every(at(1.004, -0.009), 2), [0.0055, 0.0035], { closed: true, ref: n, n: 3, seg: 10, steps: low ? 26 : 110 }));
  inside.add(L.rubber, sweep(every(at((1 + k) / 2, 0.002), 2), 0.0042, { closed: true, ref: n, seg: 8, steps: low ? 20 : 90 }));
  return { board(m, B, q = 0.9, h = 0.004) { const e = at(q, h), P = []; for (let i = 0; i <= e.length; i++) P.push(e[i % e.length]); B.add(m, gridGeo([...P, ...P.map(() => c.clone().addScaledVector(n, h))], 2, P.length, false)); } };
}

// ---- riding gear
const cyl = (r, h, bev = 0.003, seg = 28) => turn([[0, 0], [r - bev, 0], [r, bev], [r, h - bev], [r - bev, h], [0, h]], seg).rotateZ(Math.PI / 2); // upright, standing on y = 0
function place(from, m) { const t = new Build(); from(t); return B => { for (const [mat, gs] of t.m) for (const g of gs) { g.applyMatrix4(m); B.add(mat, g); } }; }
const mat4 = (p, r = [0, 0, 0]) => new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(1, 1, 1));

function spareHelmet(L, B) { // faces -z
  const a = 0.122, b = 0.128, d = 0.146, shell = ball(1, a, b, d, 44, 32); const [top] = cut(shell, V(0, -0.088, 0), V(0, 1, 0)); B.add(L.paint, top);
  const eye = new THREE.SphereGeometry(1, 30, 12, Math.PI * 1.5 - 1.05, 2.1, 1.3, 0.62).scale(a * 1.012, b * 1.012, d * 1.012); B.add(L.black, eye); B.add(L.gloss, new THREE.SphereGeometry(1, 34, 14, Math.PI * 1.5 - 1.2, 2.4, 1.2, 0.76).scale(a * 1.03, b * 1.03, d * 1.03));
  for (const s of [-1, 1]) B.add(L.chrome, turn([[0, 0.006], [0.016, 0.005], [0.019, 0]], 20), [s * a * 1.0, 0.012, 0.01], null, [s, 1, 1]);
  const band = []; for (let i = 0; i <= 14; i++) { const t = -0.42 + i / 14 * 2.7; band.push([0, Math.cos(t) * b * 1.002, -Math.sin(t) * -d * 1.002]); } B.add(L.white, sweep(band, [0.0022, 0.013], { ref: V(1, 0, 0), n: 4, seg: 8 }));
  B.add(L.rubber, new THREE.TorusGeometry(1, 0.05, 10, 44).rotateX(Math.PI / 2).scale(a * 0.727, 0.13, d * 0.727), [0, -0.088, 0]); B.add(L.black, rbox(0.035, 0.007, 0.02, 0.003), [0, -0.055, -d * 0.915], [-0.45, 0, 0]);
}
function glove(L, B) { // palm down, fingers along -z
  B.add(L.gearBlack, loft([{ z: 0.09, y: 0, w: 0.046, h: 0.017, n: 2.6 }, { z: 0.045, y: 0, w: 0.033, h: 0.015, n: 2.6 }, { z: 0, y: 0, w: 0.042, h: 0.016, n: 2.8 }, { z: -0.045, y: 0, w: 0.043, h: 0.014, n: 2.8 }, { z: -0.058, y: 0, w: 0.036, h: 0.008, n: 2.6 }], { steps: 22, seg: 20 }));
  for (let i = 0; i < 4; i++) { const x = -0.032 + i * 0.0213, l = [0.062, 0.076, 0.07, 0.052][i]; B.add(L.gearBlack, sweep([[x, 0, -0.045], [x * 1.12, 0.003, -0.045 - l * 0.6], [x * 1.16, -0.006, -0.045 - l]], [[0.0105, 0.0105], [0.0105, 0.0105], [0.0075, 0.0075]], { seg: 10 })); B.add(L.gearRed, rbox(0.014, 0.006, 0.018, 0.003), [x, 0.0135, -0.04]); }
  B.add(L.gearBlack, sweep([[-0.034, 0, 0.022], [-0.057, -0.001, -0.004], [-0.062, -0.004, -0.036]], [[0.014, 0.012], [0.012, 0.011], [0.008, 0.008]], { seg: 10 })); B.add(L.white, rbox(0.07, 0.004, 0.012, 0.0015), [0, 0.0165, 0.062]);
}
function wrench(L, B, x, y, l, w) { // flat in the xy plane, standing along y
  B.add(L.chrome, rbox(w * 0.62, l, 0.0045, 0.002), [x, y, 0]); const r = new THREE.Shape(); r.absarc(0, 0, w * 0.78, 0, 6.2832); const h = new THREE.Path(); h.absarc(0, 0, w * 0.42, 0, 6.2832); r.holes.push(h); B.add(L.chrome, new THREE.ExtrudeGeometry(r, { depth: 0.006, bevelEnabled: false, curveSegments: 18 }), [x, y - l / 2 - w * 0.5, -0.003]);
  const c = new THREE.Shape(); c.absarc(0, 0, w * 0.92, 2.1, 7.32, false); c.lineTo(w * 0.36, -w * 0.12); c.lineTo(-w * 0.36, -w * 0.12); c.closePath(); B.add(L.chrome, new THREE.ExtrudeGeometry(c, { depth: 0.006, bevelEnabled: false, curveSegments: 18 }), [x, y + l / 2 + w * 0.5, -0.003]);
}
function driver(L, B, x, y, mat) { B.add(L.chrome, rod([x, y, 0.003], [x, y + 0.1, 0.003], 0.003)); B.add(mat, turn([[0, 0], [0.008, 0.001], [0.0115, 0.012], [0.0105, 0.03], [0.0118, 0.055], [0.008, 0.07], [0, 0.072]], 10).rotateZ(-Math.PI / 2), [x, y, 0.003]); }
const jerry = (L, B, mat, x, y, z, w, h, d) => { B.add(mat, rbox(w, h, d, 0.012, 4), [x, y + h / 2, z]); B.add(L.black, cyl(0.013, 0.022), [x, y + h, z + d * 0.2]); B.add(L.white, rbox(w + 0.002, h * 0.45, d * 0.7, 0.002), [x, y + h * 0.48, z]); };

function packTop(L, B, I) {
  B.add(L.carpet, rbox(0.52, 0.012, 0.36, 0.005), [0, 0.934, -1.175]);
  place(t => spareHelmet(L, t), mat4([-0.132, 1.036, -1.185], [0.06, 0.3, 0]))(B);
  // folded leather jacket
  for (let i = 0; i < 3; i++) B.add(L.gearBrown, loft([{ z: -0.105, w: 0.09, h: 0.006, n: 3 }, { z: -0.1, w: 0.108 - i * 0.004, h: 0.0125, n: 3.4 }, { z: 0.085, w: 0.11 - i * 0.004, h: 0.013, n: 3.4 }, { z: 0.098 - i * 0.012, w: 0.1, h: 0.006, n: 3 }], { steps: 18, seg: 30 }), [0.146, 0.955 + i * 0.024, -1.2 + i * 0.004], [0, 0.03 * (i - 1), 0]);
  B.add(L.chrome, rod([0.146, 1.0165, -1.29], [0.15, 1.0165, -1.12], 0.0022)); B.add(L.gearBrown, sweep([[0.09, 1.018, -1.1], [0.146, 1.026, -1.088], [0.2, 1.018, -1.1]], [[0.01, 0.018], [0.014, 0.024], [0.01, 0.018]], { seg: 12 }));
  place(t => glove(L, t), mat4([0.112, 1.036, -1.215], [0, 0.28, 0]))(B); place(t => glove(L, t), mat4([0.19, 1.04, -1.2], [0, -0.22, 0.06]))(B);
  // thermos and a road map
  B.add(L.alu, cyl(0.034, 0.15), [0.05, 0.94, -1.035]); B.add(L.gearRed, cyl(0.0355, 0.045), [0.05, 1.0, -1.035]); B.add(L.black, cyl(0.03, 0.045), [0.05, 1.09, -1.035]); B.add(L.gearMap, rbox(0.115, 0.15, 0.012, 0.002), [0.17, 1.02, -1.02], [0.16, 0, 0]);
  I.add(L.lamp, rbox(0.16, 0.006, 0.014, 0.003), [0, 1.189, -1.03], [-0.29, 0, 0]);
}
// Flat frame on a side lid: x along the bike, y from the hinge towards the seat, z out of the lid
function lidFrame(c, n) { const e = V(-n.y, n.x, 0), z = n.clone().negate(), x = V(0, 0, 0).crossVectors(e, z); return new THREE.Matrix4().makeBasis(x, e, z).setPosition(c); }
function packTools(L, B, I, c, n) { // left side: tools and fluids
  B.add(L.carpet, rbox(0.17, 0.01, 0.52, 0.004), [0.325, 0.426, -0.92]);
  B.add(L.gearRed, rbox(0.12, 0.13, 0.23, 0.012, 4), [0.31, 0.497, -0.755]); B.add(L.black, rbox(0.123, 0.006, 0.233, 0.002), [0.31, 0.535, -0.755]); B.add(L.chrome, sweep([[0.31, 0.56, -0.82], [0.31, 0.592, -0.8], [0.31, 0.592, -0.71], [0.31, 0.56, -0.69]], 0.005, { seg: 10 })); for (const z of [-0.81, -0.7]) B.add(L.chrome, rbox(0.006, 0.03, 0.024, 0.002), [0.371, 0.535, z]);
  jerry(L, B, L.gearYel, 0.3, 0.431, -0.925, 0.1, 0.16, 0.055); B.add(L.gearBlue, cyl(0.03, 0.17), [0.35, 0.431, -1.005]); B.add(L.white, cyl(0.022, 0.028), [0.35, 0.601, -1.005]); B.add(L.gearRed, cyl(0.027, 0.15), [0.275, 0.431, -1.005]); B.add(L.black, cyl(0.02, 0.026), [0.275, 0.581, -1.005]);
  // tyre pump with a coiled hose
  B.add(L.gearYel, rbox(0.12, 0.085, 0.1, 0.014, 4), [0.31, 0.474, -1.105]); B.add(L.dial, new THREE.CircleGeometry(0.022, 24).rotateX(-Math.PI / 2), [0.33, 0.518, -1.085]); for (let i = 0; i < 4; i++) B.add(L.rubber, ring(0.036 - i * 0.001, 0.0055, 26, 8).rotateX(Math.PI / 2), [0.3, 0.525 + i * 0.0095, -1.12]);
  place(t => { [[-0.165, 0.13, 0.021], [-0.118, 0.115, 0.019], [-0.074, 0.1, 0.017], [-0.034, 0.085, 0.015]].forEach(([x, l, w]) => wrench(L, t, x, 0.004, l, w)); driver(L, t, 0.02, -0.08, L.gearRed); driver(L, t, 0.055, -0.08, L.gearYel); driver(L, t, 0.09, -0.08, L.gearBlue); for (const s of [-1, 1]) t.add(L.black, sweep([[0.15, -0.075, 0.004], [0.15 + s * 0.012, -0.02, 0.004], [0.15 + s * 0.007, 0.03, 0.004], [0.15 - s * 0.012, 0.075, 0.004]], [[0.007, 0.005], [0.007, 0.005], [0.006, 0.004]], { seg: 8 })); // pliers
    for (const s of [-1, 1]) t.add(L.gearRed, sweep([[0.15, -0.077, 0.004], [0.15 + s * 0.0125, -0.02, 0.004], [0.15 + s * 0.0095, 0.012, 0.004]], [[0.0085, 0.0065], [0.0085, 0.0065]], { seg: 8 }));
    for (const y of [-0.035, 0.03]) t.add(L.black, rbox(0.4, 0.015, 0.003, 0.001), [0, y, 0.0125]); for (const y of [-0.035, 0.03]) for (const x of [-0.198, 0, 0.12, 0.185]) t.add(L.chrome, ball(0.004, 1, 1, 0.5), [x, y, 0.0145]); }, lidFrame(c, n).multiply(mat4([0, 0, 0.005])))(I);
}
function packRain(L, B, I, c, n) { // right side: first aid, rainwear, lock (built on the left, mirrored afterwards)
  B.add(L.carpet, rbox(0.17, 0.01, 0.52, 0.004), [0.325, 0.426, -0.92]);
  B.add(L.gearGreen, rbox(0.125, 0.15, 0.19, 0.016, 4), [0.31, 0.507, -0.735]); B.add(L.black, rbox(0.128, 0.007, 0.193, 0.002), [0.31, 0.545, -0.735]); for (const q of [[0.022, 0.066], [0.066, 0.022]]) { B.add(L.white, rbox(q[0], 0.002, q[1], 0.0008), [0.31, 0.5825, -0.735]); B.add(L.white, rbox(0.002, q[0], q[1], 0.0008), [0.373, 0.507, -0.735]); }
  // rain suit, rolled up and strapped
  const roll = (m, x, y, z, r, l) => { B.add(m, turn([[0, -l / 2], [r * 0.9, -l / 2], [r, -l / 2 + 0.008], [r * 1.02, 0], [r, l / 2 - 0.008], [r * 0.9, l / 2], [0, l / 2]], 34).rotateY(Math.PI / 2), [x, y, z]); for (const s of [-1, 1]) { for (let i = 1; i < 5; i++) B.add(L.black, ring(r * i * 0.2, 0.0011, 26, 5), [x, y, z + s * (l / 2 + 0.0005)]); B.add(L.black, turn([[r * 1.025, -0.009], [r * 1.04, -0.007], [r * 1.04, 0.007], [r * 1.025, 0.009]], 34).rotateY(Math.PI / 2), [x, y, z + s * l * 0.3]); B.add(L.chrome, rbox(0.018, 0.004, 0.022, 0.0015), [x + 0.035, y + r * 1.0, z + s * l * 0.3], [0, 0, -0.5]); } };
  roll(L.gearYel, 0.318, 0.5, -1.0, 0.066, 0.29); B.add(L.gearReflect, turn([[0.0668, -0.024], [0.0685, -0.022], [0.0685, 0.022], [0.0668, 0.024]], 34).rotateY(Math.PI / 2), [0.318, 0.5, -1.0]);
  // chain lock on top of the roll
  for (let i = 0; i < 2; i++) B.add(L.gearOrange, new THREE.TorusGeometry(0.052, 0.0095, 12, 40).rotateX(Math.PI / 2), [0.272 + i * 0.012, 0.582 + i * 0.016, -0.94 - i * 0.012], [0.05, 0, -0.32]); B.add(L.alu, rbox(0.03, 0.028, 0.05, 0.007), [0.318, 0.577, -0.94], [0, 0, -0.32]);
  place(t => { const q = [[-0.155, -0.062], [0.005, -0.062], [-0.075, 0.077]]; for (let i = 0; i < 3; i++) { const a = q[i], b = q[(i + 1) % 3], k = 1.0; t.add(L.gearRed, rbox(Math.hypot(b[0] - a[0], b[1] - a[1]) * k, 0.02, 0.006, 0.002), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.003], [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])]); t.add(L.gearRed, rod([a[0], a[1], 0], [a[0], a[1], 0.0062], 0.0125)); } // warning triangle
    t.add(L.gearMap, rbox(0.085, 0.125, 0.006, 0.0015), [0.075, 0, 0.003], [0, 0, 0.06]); t.add(L.dark, rod([0.15, -0.065, 0.01], [0.15, 0.035, 0.01], 0.0105)); t.add(L.dark, rod([0.15, 0.03, 0.01], [0.15, 0.06, 0.01], 0.011, 0.0165)); t.add(L.lens, rod([0.15, 0.06, 0.01], [0.15, 0.062, 0.01], 0.015)); t.add(L.gearYel, rod([0.15, -0.02, 0.01], [0.15, -0.012, 0.01], 0.0112));
    t.add(L.black, rbox(0.4, 0.015, 0.003, 0.001), [0, -0.025, 0.0215]); for (const x of [-0.199, 0.199]) t.add(L.black, rbox(0.004, 0.015, 0.022, 0.001), [x, -0.025, 0.0115]); }, lidFrame(c, n).multiply(mat4([0, 0, 0.004])))(I);
}

// Builds all three boxes. The caller gives closed shells and any trim that belongs to the lids.
export function luggage(L, c, top, side, trim) {
  const B = { xb: new Build() }; for (let i = 0; i < 3; i++) { B['l' + i] = new Build(); B['i' + i] = new Build(); }
  const n0 = V(0, 1, -0.3).normalize(), o0 = V(0, 1.187, -0.96), c0 = V(0, 1.187 - 0.3 * 0.22, -1.18); // plane falls towards the tail
  const t = box(L, top, o0, n0, c0, 0.945, { base: c, lid: B.l0, inside: B.xb, lidIn: B.i0 }); void t; trim.top(B.l0); packTop(L, B.xb, B.i0);
  const n1 = V(0.82, 1, 0).normalize(), o1 = V(0.452, 0.56, -0.9), c1 = V(0.335, 0.56 + 0.82 * (0.452 - 0.335), -0.92);
  const rear = cut(cut(cut(side(), o1, n1)[1], V(0, 0, -1.245), V(0, 0, -1))[0], V(0, 0.53, 0), V(0, 1, 0))[0], lamp = about(rear, V(0.31, 0.57, -1.1), 1.012);
  for (const s of [1, -1]) { const i = s > 0 ? 1 : 2, q = { base: new Build(), lid: new Build(), inside: new Build(), lidIn: new Build() }; const b = box(L, side(), o1, n1, c1, 0.925, q); b.board(s > 0 ? L.gearBrown : L.carpet, q.lidIn); q.base.add(L.tailBig, lamp.clone()); trim.side(q.lid); (s > 0 ? packTools : packRain)(L, q.inside, q.lidIn, c1, n1);
    for (const [k, to] of [['base', c], ['lid', B['l' + i]], ['inside', B.xb], ['lidIn', B['i' + i]]]) for (const [m, gs] of q[k].m) for (const g of gs) to.add(m, s > 0 ? g : mirror(g)); }
  return B;
}
export const LIDS = [{ h: [0, 1.187, -0.958], ax: 'x', a: 1.13 }, { h: [0.45, 0.562, 0], ax: 'z', a: -1.72 }, { h: [-0.45, 0.562, 0], ax: 'z', a: 1.72 }];

// Hinges, springs and visibility for one bike. Nothing inside is drawn while the boxes are shut.
export function hinges(chassis, into) {
  const xb = into.xb = new THREE.Group(); chassis.add(xb); const S = LIDS.map((d, i) => { const g = new THREE.Group(), o = into['l' + i] = new THREE.Group(), n = into['i' + i] = new THREE.Group(); g.position.set(...d.h); o.position.set(...d.h).negate(); o.add(n); g.add(o); chassis.add(g); return { d, g, n, v: 0, s: 0, t: 0, on: false }; });
  const show = () => { let any = false; for (const l of S) { l.g.rotation[l.d.ax] = l.v * l.d.a; l.n.visible = l.v > 0.001; any ||= l.n.visible; } xb.visible = any; }; show();
  const api = { open: false, hold: false, set(v, now) { api.open = v; S.forEach((l, i) => { l.t = i * 0.13; if (now) { l.v = v ? 1 : 0; l.s = 0; l.on = v; l.t = 0; } }); if (now) show(); },
    step(dt, snd) { let move = false; S.forEach((l, i) => { const want = api.open && !(api.hold && i === 0); if (l.on !== want) { l.t -= dt; if (l.t <= 0) { l.on = want; l.t = 0; if (want) snd?.(0.07, 420); } } const to = l.on ? 1 : 0; if (l.v === to && !l.s) return; move = true; l.s += ((to - l.v) * (to ? 46 : 38) - l.s * (to ? 8.6 : 6.5)) * dt; l.v += l.s * dt; if (l.v <= 0) { if (l.s < -0.5) snd?.(0.2, 170); l.v = l.s = 0; } if (to && Math.abs(l.v - 1) < 0.0005 && Math.abs(l.s) < 0.004) { l.v = 1; l.s = 0; } }); if (move) show(); } };
  return api;
}
