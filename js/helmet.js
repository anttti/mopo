// Helmet builder: shell shape, eye port, visor, trim, peak and extras. The shell's port is cut in the shader.
import { muddy } from './mud.js';
import { makeHat, insideHat, RED } from './santa.js';
import * as THREE from 'three';
import { V, DETAIL, Build, gridGeo, loft, surf, sweep, rod, turn, rbox, ball, mirror, clamp, lerp, smooth } from './geo.js';
import { paintMaterial, setPaint, decalTexture } from './paint.js';

export const SHELLS = [
  { id: 'race', name: 'Race full-face', port: [1.32, 0.13, 0.36, 3.2] },
  { id: 'retro', name: 'Retro full-face', port: [1.2, 0.08, 0.43, 4.2] },
  { id: 'open', name: 'Open-face', port: [1.12, 0.36, 0.3, 4], open: 1 },
  { id: 'dirt', name: 'Dirt with peak', port: [1.12, 0.07, 0.46, 3.4] },
  { id: 'santa', name: 'Santa hat', port: [1.2, 0.1, 0.4, 3], soft: true },
];
export const VISOR_FX = ['Clear plastic', 'Mirror', 'Rainbow mirror'];
export const EXTRAS = ['None', 'Mohawk', 'Cat ears', 'Horns', 'Spikes', 'Propeller', 'Action camera', 'Race spoiler', 'Unicorn horn', 'Bunny ears'];
const S = [0.128, 0.140, 0.152];

// Point on the shell for azimuth / elevation in stretched angle space, matching port() in paint.js
function pt(id, az, el, k = 1) {
  const full = id !== 'open', ca = Math.cos(az), sa = Math.sin(az);
  let r = 1;
  const low = smooth(0, -0.95, el), front = Math.max(0, ca);
  r += low * 0.17; // straighter sides down to the neck
  if (full) { const f = Math.pow(front, id === 'dirt' ? 2.6 : 1.6), ch = smooth(-0.1, -0.5, el); r += ch * f * (id === 'race' ? 0.13 : id === 'dirt' ? 0.36 : 0.06); if (id === 'dirt') r += Math.pow(front, 9) * ch * 0.08; }
  if (id === 'race') r += Math.exp(-(((el - 0.42) / 0.3) ** 2)) * Math.pow(Math.max(0, -ca), 3) * 0.05;
  r *= k;
  const ce = Math.cos(el), se = Math.sin(el);
  return V(S[0] * ce * sa * r * 1.0, S[1] * se * r * (el < 0 ? 1.02 : 1), S[2] * ce * ca * r);
}
function patch(id, a0, a1, e0, e1, k, na, ne, flip, edge = 0) {
  const P = []; for (let i = 0; i <= ne; i++) for (let j = 0; j <= na; j++) { const u = j / na, v = i / ne, d = edge ? Math.min(1, Math.min(u, 1 - u) * 14, Math.min(v, 1 - v) * 9) : 1; P.push(pt(id, lerp(a0, a1, u), lerp(e0, e1, v), lerp(k - edge, k, Math.sqrt(d)))); }
  return gridGeo(P, ne + 1, na + 1, a1 - a0 > 6.2, flip);
}
const portPt = (id, p, t, k, g = 1) => { const c = Math.cos(t), s = Math.sin(t), n = 2 / p[3]; return pt(id, Math.sign(c) * Math.abs(c) ** n * p[0] * g, p[1] + Math.sign(s) * Math.abs(s) ** n * p[2] * g, k); };

// How far a point of hair must be pulled in to stay inside this shell (1 = leave it)
export function insideOf(shell) {
  if (SHELLS[shell].soft) return insideHat;
  const sh = SHELLS[shell], id = sh.id, bot = id === 'open' ? -0.72 : id === 'dirt' ? -0.95 : -0.98, port = sh.port;
  return p => { const az = Math.atan2(p.x / S[0], p.z / S[2]), el = Math.atan2(p.y / S[1], Math.hypot(p.x / S[0], p.z / S[2])); if (el < bot - 0.02 || sh.open && Math.abs(az) < port[0] * 0.95 && el < port[1] + port[2]) return 1; return Math.min(1, pt(id, az, el, 0.9).length() / Math.max(1e-6, p.length())); };
}

export function makeHelmet(L, low, flow) {
  const santa = makeHat(flow);
  const g = new THREE.Group(), shellMat = paintMaterial({ helmet: true, scale: 0.14, off: [0, 0, 0] });
  const visor = new THREE.MeshPhysicalMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, clearcoat: 0 });
  visor.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a=clamp(diffuseColor.a+max(max(totalSpecular.r,totalSpecular.g),totalSpecular.b)*.9*(1.-diffuseColor.a),0.,1.);\n#include <opaque_fragment>'); };
  const trim = new THREE.MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.6, side: THREE.DoubleSide }), extra = new THREE.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.3, side: THREE.DoubleSide });
  const liner = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.95, side: THREE.DoubleSide }), buff = new THREE.MeshStandardMaterial({ roughness: 0.92, side: THREE.DoubleSide, normalMap: L.leather, normalScale: new THREE.Vector2(0.6, 0.6) });
  const mask = new THREE.Group(); // neck tube pulled up over the chin
  { const b = new Build();
    b.add(buff, loft([{ z: -0.09, y: -0.075, w: 0.04, h: 0.035, d: 0.05 }, { z: -0.05, y: -0.075, w: 0.076, h: 0.05, d: 0.06, n: 2.4 }, { z: 0.05, y: -0.06, w: 0.077, h: 0.055, d: 0.07, n: 2.3 }, { z: 0.1, y: -0.045, w: 0.061, h: 0.045, d: 0.066, n: 2.2 }, { z: 0.122, y: -0.035, w: 0.03, h: 0.036, d: 0.042 }, { z: 0.13, y: -0.035, w: 0.014, h: 0.026, d: 0.026 }, { z: 0.133, y: -0.035, w: 0.003, h: 0.006, d: 0.01 }], { steps: 40, seg: 36, tilt: false }));
    b.into(mask); }
  const spinner = new THREE.Group(), visorG = new THREE.Group(); let last = '', decal = null;
  function rebuild(c) {
    for (const o of [...g.children]) { g.remove(o); o.traverse(m => m.geometry && m.geometry.dispose()); } visorG.clear(); spinner.clear(); if (SHELLS[c.shell].soft) { santa.build(g, low); return; }
    const sh = SHELLS[c.shell], id = sh.id, p = sh.port, b = new Build(), bot = id === 'open' ? -0.72 : id === 'dirt' ? -0.95 : -0.98, open = sh.open;
    // shell rides lower at the front for full-face lids
    const P = [], ne = DETAIL.k < 1 ? 26 : 64, na = DETAIL.k < 1 ? 52 : 128; for (let i = 0; i <= ne; i++) for (let j = 0; j <= na; j++) { const az = -Math.PI + j / na * 6.2832, fr = Math.max(0, Math.cos(az)), bb = bot + (open ? 0 : 0.14 * (1 - fr)); P.push(pt(id, az, lerp(bb, Math.PI / 2 - 1e-3, i / ne))); }
    const shell = gridGeo(P, ne + 1, na + 1, true, false), mesh = new THREE.Mesh(shell, shellMat); mesh.castShadow = true; g.add(mesh);
    const lin = new THREE.Mesh(gridGeo(P.map(q => q.clone().multiplyScalar(0.965)), ne + 1, na + 1, true, false), linMat); g.add(lin);
    const rim = []; for (let j = 0; j < 72; j++) { const az = j / 72 * 6.2832, fr = Math.max(0, Math.cos(az)); if (open && Math.abs(Math.atan2(Math.sin(az), Math.cos(az))) < p[0] * 0.99) continue; rim.push(pt(id, az, bot + (open ? 0 : 0.14 * (1 - fr)), 0.985)); }
    b.add(trim, sweep(rim, [0.0055, 0.0065], { closed: !open, steps: 160, seg: 10 }));
    // gasket around the port
    const gp = []; if (open) { for (let i = 0; i <= 30; i++) { const t = Math.PI * i / 30; gp.push(portPt(id, p, t, 1.0)); } for (let i = 1; i <= 12; i++) { gp.push(pt(id, -p[0], lerp(p[1], bot, i / 12), 1)); gp.unshift(pt(id, p[0], lerp(p[1], bot, i / 12), 1)); } } else for (let i = 0; i < 90; i++) gp.push(portPt(id, p, i / 90 * 6.2832, 0.998));
    b.add(trim, sweep(gp, 0.0042, { closed: !open, steps: 260, seg: 8 }));
    // cheek pads and neck roll
    for (const s of [-1, 1]) b.add(liner, ball(0.045, 0.5, 1.1, 1.1), [s * 0.09, -0.05, 0.035]); b.add(liner, new THREE.TorusGeometry(0.09, 0.024, 12, 40).rotateX(Math.PI / 2).scale(1, 1, 1.12), [0, -0.105, -0.012]);
    if (id === 'race') { // vents and chin intake
      for (let i = 0; i < 4; i++) b.add(L.black, sweep([-0.3, -0.15, 0, 0.15, 0.3].map(a => pt(id, a * (1 + i * 0.09), -0.63 + i * 0.05, 1.003)), [0.0032, 0.003], { seg: 8 })); b.add(trim, sweep([-0.33, -0.36, -0.42].map((a, i) => pt(id, a, -0.65 + i * 0.09, 1.006)), 0.003, { seg: 8 })); b.add(trim, sweep([0.33, 0.36, 0.42].map((a, i) => pt(id, a, -0.65 + i * 0.09, 1.006)), 0.003, { seg: 8 }));
      for (const s of [-1, 1]) { b.add(trim, loft([{ z: -0.03, w: 0.004, h: 0.002, d: 0.004 }, { z: -0.015, w: 0.011, h: 0.006, d: 0.006 }, { z: 0.02, w: 0.013, h: 0.008, d: 0.006 }, { z: 0.028, w: 0.012, h: 0.004, d: 0.006 }], { steps: 14, seg: 18 }), [s * 0.045, 0.121, 0.056], [0.42, 0, -s * 0.3]); b.add(L.black, rbox(0.016, 0.006, 0.004, 0.002), [s * 0.0465, 0.114, 0.083], [0.4, 0, -s * 0.3]); b.add(L.black, sweep([pt(id, s * 0.62, -0.68, 1.006), pt(id, s * 0.86, -0.6, 1.006), pt(id, s * 1.0, -0.5, 1.004)], [0.003, 0.006], { seg: 8 })); }
    }
    if (id === 'retro') for (let i = 0; i < 3; i++) b.add(L.black, sweep([pt(id, -0.2, -0.62 + i * 0.065, 1.003), pt(id, 0, -0.62 + i * 0.065, 1.004), pt(id, 0.2, -0.62 + i * 0.065, 1.003)], [0.0022, 0.0022], { seg: 8 }));
    if (id === 'open') { for (const a of [-0.55, 0, 0.55]) { const q = pt(id, a, 0.8, 1.004); b.add(L.chrome, ball(0.0055), q.toArray()); } for (const s of [-1, 1]) b.add(L.black, sweep([pt(id, s * 1.75, -0.65, 0.93), V(s * 0.085, -0.115, 0.045), V(s * 0.03, -0.128, 0.065), V(0, -0.13, 0.068)], [0.009, 0.0018], { seg: 8, ref: V(0, 1, 0.2) })); }
    if (id === 'dirt') { // peak, goggles, chin guard
      const w = 0.098; b.add(shellMatPeak, surf([[[-w, 0.095, 0.03], [-w * 0.5, 0.142, 0.035], [0, 0.152, 0.036], [w * 0.5, 0.142, 0.035], [w, 0.095, 0.03]], [[-w * 1.02, 0.112, 0.12], [-w * 0.55, 0.142, 0.13], [0, 0.15, 0.134], [w * 0.55, 0.142, 0.13], [w * 1.02, 0.112, 0.12]], [[-w * 0.86, 0.118, 0.2], [-w * 0.5, 0.134, 0.23], [0, 0.14, 0.242], [w * 0.5, 0.134, 0.23], [w * 0.86, 0.118, 0.2]]], 40, 24)); for (const s of [-1, 1]) b.add(L.dark, turn([[0, 0.012], [0.01, 0.012], [0.013, 0.006], [0.013, 0]], 16), [s * 0.108, 0.085, 0.045], [0, 0, s * 0.35], [s, 1, 1]);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.add(L.black, sweep([pt(id, s * 0.16, -0.62 + i * 0.09, 1.006), pt(id, s * 0.42, -0.6 + i * 0.09, 1.006)], [0.0035, 0.003], { seg: 8 }));
      const R = []; for (let i = 0; i < 60; i++) { const t = i / 60 * 6.2832, c = Math.cos(t), q = Math.sin(t), x = Math.sign(c) * Math.abs(c) ** 0.55 * 0.076, y = 0.02 + Math.sign(q) * Math.abs(q) ** 0.6 * 0.041 + (q < 0 ? Math.exp(-((x / 0.02) ** 2)) * 0.016 : 0); R.push(V(x, y, 0.13 - x * x * 5.2)); } b.add(trim, sweep(R, [0.0075, 0.012], { closed: true, steps: 180, seg: 12, ref: V(0, 0, 1) })); for (const s of [-1, 1]) b.add(buff, sweep([V(s * 0.08, 0.02, 0.1), V(s * 0.118, 0.018, 0.06), V(s * 0.134, 0.012, 0.0), V(s * 0.12, 0.004, -0.08), V(s * 0.05, 0.0, -0.152), V(0, 0, -0.158)], [0.016, 0.0028], { n: 4, ref: V(0, 1, 0), steps: 40 }));
      const G = []; for (let i = 0; i <= 12; i++) for (let j = 0; j <= 24; j++) { const x = lerp(-0.074, 0.074, j / 24), e = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / 0.078, 4)), 0.4), y = 0.02 + lerp(-0.039, 0.039, i / 12) * e + (i < 5 ? Math.exp(-((x / 0.02) ** 2)) * 0.016 * (1 - i / 5) : 0); G.push(V(x, y, 0.1335 - x * x * 5.2)); } visorG.add(new THREE.Mesh(gridGeo(G, 13, 25, false), visor));
    } else if (c.visorOn) {
      if (id === 'open') { const Q = []; for (let i = 0; i <= 30; i++) for (let j = 0; j <= 40; j++) { const a = lerp(-1.25, 1.25, j / 40), v = i / 30, el = lerp(0.68, -0.62, v), bulge = 1.03 + 0.2 * Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.02)) * (0.35 + 0.65 * Math.cos(a * 0.95)); Q.push(pt(id, a, el, bulge - smooth(-0.1, -0.9, el) * 0.05)); } visorG.add(new THREE.Mesh(gridGeo(Q, 31, 41, false), visor)); }
      else { const g2 = 1.09, Q = []; for (let i = 0; i <= 28; i++) for (let j = 0; j <= 48; j++) { const x = lerp(-1, 1, j / 48), y = lerp(-1, 1, i / 28), n = p[3] + 1.5, yy = y * Math.pow(Math.max(0, 1 - Math.abs(x) ** (n + 3)), 1 / n); const d = Math.min(1, (1 - Math.abs(x)) * 16 + 0.3, (1 - Math.abs(y)) * 8 + 0.3); Q.push(pt(id, x * p[0] * g2 * 1.02, p[1] + yy * p[2] * g2, 1.0 + 0.026 * Math.sqrt(d))); } const m = new THREE.Mesh(gridGeo(Q, 29, 49, false), visor); visorG.add(m); const vb = new Build(); vb.add(trim, sweep([pt(id, -0.16, p[1] - p[2] * 1.0, 1.034), pt(id, 0, p[1] - p[2] * 1.03, 1.036), pt(id, 0.16, p[1] - p[2] * 1.0, 1.034)], [0.0035, 0.0045], { seg: 8 })); vb.into(visorG); }
      const piv = new Build(); for (const s of [-1, 1]) { const q = pt(id, s * (p[0] + 0.12), 0.1, 1.022); piv.add(trim, turn([[0, 0.006], [0.014, 0.006], [0.019, 0.002], [0.02, -0.006]], 28), q.toArray(), [0, s * -0.08, 0], [s, 1, 1]); piv.add(L.chrome, turn([[0, 0.0085], [0.005, 0.008], [0.006, 0.005]], 14), q.toArray(), [0, s * -0.08, 0], [s, 1, 1]); } piv.into(g);
    }
    extras(b, c.extra); b.into(g); g.add(visorG); if (c.extra === 5) g.add(spinner);
    visorG.children.forEach(m => { m.castShadow = false; m.renderOrder = 3; });
    const u = shellMat.userData.u, lu = linMat.userData.u; for (const q of [u, lu]) { q.uPort.value.set(...p); q.uOpen.value = open ? 1 : 0; }
  }
  const linMat = liner.clone(); linMat.userData.u = { uPort: { value: new THREE.Vector4(1, 1, 1, 1) }, uOpen: { value: 0 } };
  linMat.onBeforeCompile = s => { Object.assign(s.uniforms, linMat.userData.u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;\n' + PORT2).replace('#include <clipping_planes_fragment>', 'if(port(vOP)<1.) discard;'); };
  const shellMatPeak = paintMaterial({ scale: 0.14 }); shellMatPeak.userData.u.uC1 = shellMat.userData.u.uC1; for (const k of ['uC2', 'uC3', 'uPat', 'uFin']) shellMatPeak.userData.u[k] = shellMat.userData.u[k];
  function extras(b, k) {
    const top = (z, x = 0) => 0.140 * Math.sqrt(Math.max(0, 1 - (z / 0.152) ** 2 - (x / 0.128) ** 2));
    if (k === 1) { for (let i = 0; i < 26; i++) { const t = i / 25, a = lerp(0.95, -0.75, t), q = V(0, Math.cos(a) * 0.137, Math.sin(a) * 0.149), n = V(0, Math.cos(a), Math.sin(a)), h = 0.075 + 0.02 * Math.sin(i * 2.4) + 0.02 * Math.sin(Math.PI * t); for (const x of [-0.006, 0.002, 0.007]) { const e = q.clone().addScaledVector(n, h * (1 - Math.abs(x) * 12)).add(V(x * 1.8, 0, -0.022 - 0.01 * Math.sin(i * 1.7))); b.add(extra, sweep([V(x, q.y, q.z), q.clone().lerp(e, 0.55).add(V(x, 0, 0.004)), e], [[0.0065, 0.0065], [0.0055, 0.0055], [0.0005, 0.0005]], { seg: 6, steps: 6 })); } } }
    if (k === 2) for (const s of [-1, 1]) { b.add(extra, new THREE.ConeGeometry(0.036, 0.07, 32, 6).scale(1, 1, 0.45), [s * 0.066, 0.145, 0.012], [-0.05, 0, -s * 0.36]); b.add(L.white, new THREE.ConeGeometry(0.024, 0.05, 24, 4).scale(1, 1, 0.3), [s * 0.0655, 0.14, 0.021], [-0.05, 0, -s * 0.36]); }
    if (k === 3) for (const s of [-1, 1]) { b.add(extra, sweep([[s * 0.085, 0.085, 0.03], [s * 0.14, 0.12, 0.035], [s * 0.165, 0.17, 0.05], [s * 0.15, 0.225, 0.075]], [[0.021, 0.021], [0.017, 0.017], [0.011, 0.011], [0.001, 0.001]], { seg: 18 })); for (let i = 0; i < 4; i++) b.add(trim, new THREE.TorusGeometry(0.0205 - i * 0.0012, 0.0018, 8, 24), [s * (0.095 + i * 0.012), 0.092 + i * 0.008, 0.031 + i * 0.001], [0, Math.PI / 2, s * 0.6]); }
    if (k === 4) for (let r = -1; r <= 1; r++) for (let i = 0; i < 7; i++) { const a = lerp(0.8, -1.1, i / 6), x = r * 0.045, z = Math.sin(a) * 0.145, y = top(z, x) * 0.985, n = V(x / 0.0164, y / 0.0196, z / 0.0231).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n), e = new THREE.Euler().setFromQuaternion(q); b.add(L.chrome, new THREE.ConeGeometry(0.0105, 0.034, 16), [x + n.x * 0.014, y + n.y * 0.014, z + n.z * 0.014], [e.x, e.y, e.z]); }
    if (k === 5) { b.add(L.chrome, rod([0, 0.135, 0], [0, 0.175, 0], 0.003)); const s = new Build(); for (let i = 0; i < 3; i++) { const a = i * 2.094; s.add(extra, loft([{ z: 0.005, w: 0.006, h: 0.0015 }, { z: 0.04, w: 0.019, h: 0.0015 }, { z: 0.085, w: 0.015, h: 0.0015 }, { z: 0.095, w: 0.003, h: 0.001 }], { steps: 14, seg: 14 }).rotateZ(0.35), null, [0, a, 0]); } s.add(trim, ball(0.008), null); s.into(spinner); spinner.position.y = 0.176; }
    if (k === 6) { b.add(L.black, rbox(0.03, 0.012, 0.045, 0.004), [0, 0.142, 0.01]); b.add(L.dark, rbox(0.062, 0.044, 0.026, 0.006), [0, 0.172, 0.014]); b.add(L.gloss, turn([[0, 0], [0.012, 0], [0.013, -0.006]], 28).rotateY(-Math.PI / 2), [0.014, 0.176, 0.0285]); b.add(L.tail, ball(0.0022), [-0.02, 0.184, 0.0275]); }
    if (k === 7) { b.add(extra, loft([{ z: -0.05, y: 0.128, w: 0.03, h: 0.006, d: 0.01 }, { z: -0.1, y: 0.112, w: 0.052, h: 0.011, d: 0.016, n: 2.6 }, { z: -0.155, y: 0.086, w: 0.05, h: 0.011, d: 0.018, n: 2.6 }, { z: -0.2, y: 0.074, w: 0.034, h: 0.005, d: 0.008 }], { steps: 24, seg: 30 })); }
    if (k === 8) { const pts = [], R = []; for (let i = 0; i <= 60; i++) { const t = i / 60; pts.push(V(0, 0.1 + t * 0.16, 0.105 + t * 0.085)); } b.add(extra, sweep(pts, [[0.018, 0.018], [0.001, 0.001]], { seg: 20, steps: 20 })); for (let i = 0; i <= 80; i++) { const t = i / 80 * 0.92, r = 0.0185 * (1 - t), a = i / 80 * 6.283 * 6; R.push(V(Math.cos(a) * r, 0.1 + t * 0.16 + Math.sin(a) * r * -0.45, 0.105 + t * 0.085 + Math.sin(a) * r * 0.88)); } b.add(L.gold, sweep(R, [[0.003, 0.003], [0.0008, 0.0008]], { seg: 6, steps: 220 })); }
    if (k === 9) for (const s of [-1, 1]) { b.add(extra, loft([{ z: 0, w: 0.012, h: 0.008 }, { z: 0.03, w: 0.02, h: 0.01 }, { z: 0.1, w: 0.026, h: 0.011 }, { z: 0.16, w: 0.018, h: 0.008 }, { z: 0.178, w: 0.002, h: 0.002 }], { steps: 26, seg: 22 }), [s * 0.045, 0.118, 0.0], [-1.45, 0, s * -0.2]); b.add(L.white, loft([{ z: 0.02, w: 0.006, h: 0.003 }, { z: 0.09, w: 0.016, h: 0.004 }, { z: 0.155, w: 0.004, h: 0.002 }], { steps: 14, seg: 14 }), [s * 0.0455, 0.118, 0.0095], [-1.45, 0, s * -0.2]); }
  }
  return {
    soil: mud => { muddy(shellMat, mud, { k: 1 }); muddy(shellMatPeak, mud, { k: 0.9 }); muddy(visor, mud, { k: 0.42 }); muddy(santa.cloth, mud, { k: 0.8 }); muddy(santa.fur, mud, { k: 0.7 }); for (const m of [trim, extra, buff]) muddy(m, mud, { k: 0.75 }); },
    group: g, mask, visorG, spinner, visor, up: 0,
    apply(c, colors) {
      const key = [c.shell, c.extra, c.visorOn].join(); if (key !== last) { last = key; rebuild(c); }
      setPaint(shellMat, { c1: c.c1, c2: c.c2, c3: c.c3, pattern: c.pattern, finish: c.finish });
      for (const k of ['metalness', 'roughness', 'clearcoat', 'clearcoatRoughness', 'iridescence', 'iridescenceIOR']) shellMatPeak[k] = shellMat[k]; shellMatPeak.needsUpdate = true;
      santa.cloth.color.set(c.hat || RED); santa.cloth.sheenColor.copy(santa.cloth.color); trim.color.set(c.trim); extra.color.set(c.extraColor); buff.color.set(colors.buff);
      if (decal) decal.dispose(); decal = c.text ? decalTexture(c.text, c.textColor, c.textEdge) : null; shellMat.userData.u.uDecal.value = decal; shellMat.userData.u.uDecalOn.value = decal ? 1 : 0;
      visor.color.set(c.visor); const k = c.visorFx;
      visor.opacity = k ? lerp(0.72, 0.99, c.tint) : lerp(0.05, 0.94, c.tint); visor.metalness = k ? 1 : 0; visor.roughness = k ? 0.025 : 0.02; visor.envMapIntensity = k ? 1.25 : 1; visor.iridescence = k === 2 ? 1 : 0; visor.iridescenceIOR = 2.1; visor.iridescenceThicknessRange = [260, 520]; visor.ior = 1.5; visor.needsUpdate = true;
      this.wantUp = c.visorUp && SHELLS[c.shell].id !== 'dirt' ? 1 : 0;
    },
    tick(dt, spin) { this.up = lerp(this.up, this.wantUp || 0, 1 - Math.exp(-9 * dt)); visorG.rotation.x = -this.up * 0.82; const k = 1 + this.up * 0.03; visorG.scale.set(k, k, k); spinner.rotation.y += dt * spin; },
  };
}
const PORT2 = `uniform vec4 uPort; uniform float uOpen;
float port(vec3 p){vec3 q=p/vec3(.128,.140,.152);float az=abs(atan(q.x,q.z)),el=atan(q.y,length(q.xz));float ey=el-uPort.y; if(uOpen>.5&&ey<0.) ey=0.;
 return pow(pow(az/uPort.x,uPort.w)+pow(abs(ey)/uPort.z,uPort.w),1./uPort.w);}`;
