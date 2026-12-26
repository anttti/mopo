// Riding model. Arcade on purpose: every trick can be held forever and nothing can end in a crash.
import * as THREE from 'three';
import { V, clamp, lerp, damp, smooth } from './geo.js';
import { height, solid, ground, HX, HZ } from './world.js';
const TAU = Math.PI * 2, G = 14.5; // stronger than real gravity so the bikes feel heavy in the air
const soft = (v, m) => v > 0 ? m * Math.tanh(v / m) : v; // launch speed levels off, so a fast run-up goes further rather than much higher

export function makeRide(fx) {
  const S = { x: 0, z: -14, y: 0, vy: 0, head: 0, slip: 0, v: 0, p: 0, pv: 0, lean: 0, steer: 0, air: false, airT: 0, airK: 0, yawV: 0, slope: 0, wf: 0, wr: 0, rearV: 0, sf: 0, sr: 0, vf: 0, vr: 0, rpm: 1000, gear: 1, foot: 0, acc: 0, flip: 0, spin: 0, smoke: 0, squeal: 0, thr: 0, burn: false, drift: false, scrape: false, dist: 0, land: 0, events: [] };
  const fwd = V(0, 0, 1), Q = new THREE.Quaternion(), Qa = new THREE.Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), q1 = new THREE.Quaternion();
  let B, spec; const near = p => Math.round(p / TAU) * TAU;
  const rel = (oz, o) => o.set(S.x + Math.sin(S.head + S.slip) * oz, 0, S.z + Math.cos(S.head + S.slip) * oz);
  function yawAbout(oz, d) { rel(oz, a); S.head += d; rel(oz, b); S.x += a.x - b.x; S.z += a.z - b.z; }
  function slipAbout(oz, n) { rel(oz, a); S.slip = n; rel(oz, b); S.x += a.x - b.x; S.z += a.z - b.z; }

  const ga = V(0, 0, 0), grad = o => { const h = height(rel(o - 0.06, ga).x, ga.z); return (height(rel(o + 0.06, ga).x, ga.z) - h) / 0.12 * (Math.sign(S.v) || 1); }; // slope under a wheel, uphill positive

  const wrap = v => Math.atan2(Math.sin(v), Math.cos(v));
  function step(dt, I) {
    const D = ground().dirt; // loose ground: slides come by themselves, jumps carry further
    S.blocked = Math.max(0, (S.blocked || 0) - dt); // just ran into something: allow turning away on the spot
    const st0 = clamp(I.steer, -1, 1), sp = Math.abs(S.v), half = B.wb / 2; S.events.length = 0; S.dt = dt; S.thr = I.gas; S.burn = S.drift = S.scrape = false; let smoke = 0, squeal = 0, front = 0;
    S.steer = damp(S.steer, st0, I.pad ? D ? 14 : 15 : D ? 6.7 : 7, dt); const v0 = S.v;
    if (!S.air) {
      const E = I.wheelie, N = I.stoppie, up = S.p > 0.06, dn = S.p < -0.06;
      S.burn = I.burn && I.gas > 0.1 && sp < 4.2 && !E && !N; S.drift = I.burn && !S.burn && sp > 2.2 && !E && !N;
      // drive
      const top = D ? 22 : spec.top; let acc = I.gas ? spec.acc * (I.gas - Math.pow(sp / top, 1.4) ) : 0; if (I.gas) acc = I.gas >= 1 ? Math.max(0, acc) : Math.max(acc, -(0.13 * sp + 0.5)); if (acc > 0) { if (up) acc *= 0.42; if (dn) acc *= 0.15; } // full gas pulls all the way, part gas settles at a part of the top speed
      if (S.burn) { S.v = damp(S.v, 0, 5, dt); acc = 0; } else if (I.brake) { if (S.v > 0.15) { S.v = Math.max(0, S.v - (up ? 5 : 12) * I.brake * dt); if (sp > 9 && !up && !dn) { squeal = 0.25; } } else S.v = N || E || I.brake < 0.45 ? 0 : Math.max(-2.4 * I.brake, S.v - 4 * dt); acc = 0; } else if (S.v < 0 && !I.gas) S.v = Math.min(0, S.v + 5 * dt);
      S.v += acc * dt; if (!I.gas && !I.brake) S.v -= S.v * (N || E ? 0.02 : 0.13) * dt + Math.sign(S.v) * Math.min(Math.abs(S.v), 0.5 * dt) * (E || N ? 0 : 1);
      if (D) { S.v -= S.v * Math.abs(Math.sin(S.slip)) * (I.gas > 0.1 ? 0.10 : 0.55) * dt; if (S.v > 1 && Math.abs(st0) < 0.3 && S.hook > 0.45) { S.boost = Math.min(3.2, S.hook * 1.9); S.hook = 0; } if (S.boost > 0) { const g = Math.min(S.boost, 6 * dt); S.boost -= g; if (S.v < top + 2) S.v += g; } } // a slide that hooks up again shoots the bike forward
      else if (S.drift) { const keep = I.gas > 0.1 ? 11 : 0; S.v = S.v > keep ? Math.max(keep, S.v - (I.gas > 0.1 ? 2.2 : 7.5) * dt) : S.v; }
      if (E > 0.3 && S.v < 3.4 && !I.brake) S.v += 7 * dt; if (N > 0.3 && !I.brake && S.v < 2.4) S.v += 5 * dt; // tricks never run out of speed by themselves
      // gravity on slopes
      S.v -= Math.sin(S.slope) * (D ? (S.v * S.slope > 0 ? 6 : 8) : 7) * dt * (sp > 0.4 ? 1 : 0);
      // pitch: wheelie and stoppie
      let tgt = 0; if (I.pad && E) tgt = clamp(1.3 * E - I.brake * 0.42 + Math.sin(performance.now() / 420) * 0.02 * E, 0.03, 1.32); else if (I.pad && N) tgt = -clamp(0.8 * N + Math.sin(performance.now() / 380) * 0.02 * N, 0.03, 0.85); /* analog stick: the angle follows the stick */ else if (E) tgt = clamp(spec.bal + (I.gas > 0.1 ? 0.26 : -0.08) - I.brake * 0.42 + Math.sin(performance.now() / 420) * 0.035, 0.25, 1.32); else if (N) tgt = -clamp(0.62 + I.brake * 0.16 + Math.sin(performance.now() / 380) * 0.03, 0, 0.85);
      if (E || N) { const k = E ? spec.wheelie : 3.4; S.pv += ((tgt - S.p) * k * 5.5 - S.pv * Math.sqrt(k * 5.5) * 1.75) * dt; } else if (S.p) S.pv += -Math.sign(S.p) * (4.5 + 5 * Math.cos(S.p)) * dt - S.pv * 0.6 * dt;
      const pp = S.p; S.p += S.pv * dt; if (I.pad && (E && pp >= 0 && S.p < 0 || N && pp <= 0 && S.p > 0)) S.p = S.pv = 0; if (!E && !N && pp && Math.sign(S.p) !== Math.sign(pp)) { const h = Math.abs(S.pv); if (pp > 0) S.vf -= h * 0.62; else S.vr -= h * 0.62; if (h > 0.9) { S.events.push(['thud', h * 0.22]); smoke = Math.max(smoke, clamp(h * 0.12, 0, 0.4)); front = pp > 0 ? 1 : 0; S.land = 1; } S.p = S.pv = 0; }
      if (S.p > 1.2 && sp > 1) S.scrape = true;
      // turning
      const s2 = S.steer; if (S.burn) { yawAbout(half, s2 * 2.7 * dt); S.lean = damp(S.lean, s2 * 0.2 + Math.sin(performance.now() / 90) * 0.012, 6, dt); }
      else if (N && sp < 2.7) { yawAbout(half, s2 * (I.brake ? 3.1 : 1.7) * dt); S.lean = damp(S.lean, s2 * 0.12, 6, dt); }
      else { const R = spec.turn * (up ? 1.25 : 1), rate = Math.sign(S.v || 1) * Math.min(sp / R, (D ? Math.max(spec.grip, 11) * (S.drift ? 1.75 : 1.32) : spec.grip * (S.drift ? 1.15 : 1)) / Math.max(sp, 1)) * s2 + (S.blocked > 0 ? s2 * 1.5 : 0); yawAbout(dn ? half : -half, rate * dt); S.lean = damp(S.lean, clamp(Math.atan(S.v * rate / 9.8) * (S.drift ? 0.55 : 1), -0.88, 0.88), D ? 7.3 : 8, dt); }
      const sg = near(S.slip); S.slip -= sg; const loose = D && !up && !dn && sp > 3.2 ? smooth(3.2, 9, sp) : 0, wantSlip = S.drift ? s2 * (D ? I.gas > 0.1 ? 1.0 : 0.8 : I.gas > 0.1 ? 0.72 : 0.5) : loose ? s2 * loose * (0.16 + 0.42 * I.gas + 0.34 * (I.brake ? 1 : 0)) * smooth(0.25, 0.8, Math.abs(s2)) : 0, sliding = S.drift || loose, ns = sliding && Math.abs(S.slip) < 1.3 ? damp(S.slip, wantSlip, Math.abs(wantSlip) > Math.abs(S.slip) ? D ? 4.4 : 4.6 : D ? 3.3 : 3.4, dt) : Math.abs(S.slip) < 0.002 ? 0 : damp(S.slip, 0, Math.abs(S.slip) > 0.7 ? 2.6 : 5, dt); slipAbout(half, ns);
      const sl = Math.abs(Math.sin(S.slip)); if (sl > 0.08 && sp > 1.5) { smoke = Math.max(smoke, clamp(sl * 1.1 * sp / 7, 0, 1)); squeal = Math.max(squeal, clamp(sl * sp / 8, 0, 1)); if (sl > 0.75) front = 1; }
      if (S.burn) { smoke = 1; squeal = 0.85; } else if (S.drift) { smoke = Math.max(smoke, I.gas > 0.1 ? 0.75 : 0.45); squeal = Math.max(squeal, 0.6); }
      if (D) { S.slide = sl * smooth(1.5, 6, sp); S.hook = S.slide > 0.22 ? (S.hook || 0) + dt : Math.max(0, (S.hook || 0) - dt * 2); smoke = S.burn ? 1 : S.slide; squeal = 0; front = 0;
        // small help: nothing to steer for, so follow the trail's own direction
        const t = Math.abs(st0) < 0.12 && sp > 5 ? ground().dirt.trailAt(S.x, S.z) : null; if (t && t.out < 0.4) { let e = wrap(t.dir - S.head); if (Math.abs(e) > 1.57) e = wrap(e + Math.PI); if (Math.abs(e) < 0.6) yawAbout(-half, e * 0.9 * dt); } }
      if (I.gas > 0.9 && sp < 5 && !up && !S.burn && acc > 8) smoke = Math.max(smoke, 0.12);
      if (I.hop && !S.burn) { S.vy = Math.max(spec.pop, soft(Math.max(0, S.vy) + spec.pop * 0.6, spec.launch * (D ? 1.25 : 1))); S.air = true; S.airT = 0; S.y += 0.02; S.p += S.slope; S.slope = 0; S.sf = S.sr = -0.02; S.flip = S.spin = S.spinGoal = 0; S.fresh = Math.abs(st0) < 0.15; S.held = 0; S.events.push(['hop']); I.hop = false; }
    } else {
      S.airT += dt; S.vy -= G * dt; S.lean = damp(S.lean, S.steer * 0.32, D ? 3.4 : 4, dt); let tl = 0.02; for (; tl < 2; tl += 0.03) if (S.y + S.vy * tl - G * tl * tl / 2 <= height(S.x + Math.sin(S.head) * S.v * tl, S.z + Math.cos(S.head) * S.v * tl)) break; // time to landing on whatever is ahead
      const want = (I.wheelie > 0.75 ? 1 : 0) - (I.stoppie > 0.75 ? 1 : 0), trim = I.pad && tl > 0.22 ? (I.wheelie - I.stoppie) * 0.55 : 0, w = clamp(TAU / Math.max(0.35, tl) * 0.98, 6.2, 13);
      if (want && (tl > 0.48 || S.committed)) { if (!S.committed) S.goal = near(S.p) + want * TAU; S.committed = true; }
      if (S.committed) { const left = S.goal - S.p; if (Math.abs(left) < 0.14 || Math.sign(left) !== Math.sign(S.goal - (S.p - S.pv * dt))) { if (Math.abs(left) < 0.4) { S.committed = false; S.pv = left * 3; } } else S.pv = damp(S.pv, Math.sign(left) * Math.max(w, Math.abs(left) / Math.max(0.09, tl) * 0.98), 12, dt); }
      else { const dir = Math.atan2(S.vy, Math.max(4, Math.abs(S.v))) * 0.5, t = near(S.p) + clamp(dir, -0.3, 0.45) + trim; S.pv = damp(S.pv, clamp((t - S.p) * 4, -5, 5), 8, dt); }
      const d = S.pv * dt; S.p += d; S.flip += d;
      // Steering held through the take-off only whips the bike sideways a little. A fresh press held in the air commits to one full spin.
      if (Math.abs(st0) < 0.15) { S.fresh = true; S.held = 0; } else if (S.fresh && Math.abs(st0) > 0.55) S.held = (S.held || 0) + dt; if (D) S.head += st0 * 0.55 * dt; if (S.fresh && S.held > 0.08 && tl > 0.42 && !S.spinGoal && (!D || I.burn)) S.spinGoal = near(S.slip) + Math.sign(st0) * TAU;
      if (S.spinGoal) { const l = S.spinGoal - S.slip; S.yawV = damp(S.yawV, Math.abs(l) < 0.08 ? l * 6 : Math.sign(l) * clamp(Math.abs(l) / Math.max(0.08, tl * 0.92), 1, 15), 22, dt); } else S.yawV = damp(S.yawV, clamp((near(S.slip) + (tl > 0.3 ? st0 * (D ? 0.7 : 0.42) : 0) - S.slip) * 7, -6, 6), 12, dt);
      S.slip += S.yawV * dt; S.spin += S.yawV * dt;
    }
    S.acc = damp(S.acc, clamp((S.v - v0) / dt / 10, -1.2, 1.2), 6, dt);
    // move
    const ox = S.x, oz = S.z, dx = Math.sin(S.head) * S.v * dt, dz = Math.cos(S.head) * S.v * dt, dir = Math.sign(S.v) || 1, probe = (x, z) => height(x + Math.sin(S.head) * half * dir, z + Math.cos(S.head) * half * dir), run = Math.max(0.14, sp * dt), ch = probe(ox, oz), tilt = clamp(S.p - near(S.p) + S.slope, -0.75, 0.75), wheel = S.y + Math.tan(tilt) * half * dir;
    // A wall is ground ahead that is steeper than about 45 degrees and, in the air, also higher than the leading wheel.
    const wall = t => { const q = S.head + t, sx = Math.sin(q) * dir, sz = Math.cos(q) * dir, fx = ox + sx * (half + run), fz = oz + sz * (half + run), n = solid(fx, fz) ? 99 : height(fx, fz); return n - (t ? S.air ? wheel : S.y : ch) > run * 1.05 && (!S.air || n > wheel + 0.35); };
    if (D && sp > 0.01 && wall(0)) { let t = 0; for (let k = 0.1; k < 3.1 && !t; k += 0.1) for (const s of [1, -1]) if (!wall(k * s)) { t = k * s; break; } // off road the bike turns along whatever it met and keeps going
      const g = clamp(t || 3, -dt * 7, dt * 7); S.head += g; if (Math.abs(t) > 0.5) { if (sp > 4 && !(S.brush > 0)) { S.events.push(['thud', clamp(sp * 0.04, 0.1, 0.45)]); S.brush = 0.5; } S.v = dir * Math.max(Math.min(sp, 2.5), sp * Math.exp(-dt * 7)); } if (!wall(0)) { S.x += Math.sin(S.head) * S.v * dt; S.z += Math.cos(S.head) * S.v * dt; } }
    else if (sp > 0.01 && wall(0)) { let t = 0; for (let k = 0.1; k < 1.15 && !t; k += 0.1) for (const s of [1, -1]) if (!wall(k * s)) { t = k * s; break; } // glancing hits slide along, square ones stop
      if (t) { S.head += t; S.slip -= t; S.v *= Math.exp(-dt * 4); S.x += Math.sin(S.head) * S.v * dt; S.z += Math.cos(S.head) * S.v * dt; } else { S.blocked = 0.5; S.v *= -0.22; if (sp > 2) S.events.push(['thud', clamp(sp * 0.05, 0.1, 0.6)]); } } else { S.x += dx; S.z += dz; }
    if (D) { // rounded corners, and a way out if the bike ever wedges itself in somewhere
      const q = 15, cx = HX - 0.6 - q, ex = Math.abs(S.x) - cx, ez = Math.abs(S.z) - cx, r = Math.hypot(ex, ez); if (ex > 0 && ez > 0 && r > q) { const nx = ex / r * Math.sign(S.x), nz = ez / r * Math.sign(S.z); S.x -= nx * (r - q); S.z -= nz * (r - q); const vx = Math.sin(S.head) * dir, vz = Math.cos(S.head) * dir; if (vx * nx + vz * nz > -0.1) { const s = vx * nz - vz * nx >= 0 ? 1 : -1; S.head += clamp(wrap(Math.atan2(s * nz - nx * 0.12, -s * nx - nz * 0.12) + (dir < 0 ? Math.PI : 0) - S.head), -dt * 9, dt * 9); } }
      if (S.air || S.burn || !(I.gas > 0.1 || I.brake) || Math.hypot(S.x - (S.wx ?? 1e9), S.z - S.wz) > 0.6) { S.wx = S.x; S.wz = S.z; S.wt = 0; } else if ((S.wt += dt) > 0.7 && I.gas > 0.1) { let b = 1e9; for (const t of D.T) for (let i = 0; i < t.n; i += 4) { const p = t.p[i], d = (p[0] - S.x) ** 2 + (p[1] - S.z) ** 2; if (d < b) { b = d; S.out = p; } } S.free = 0.9; S.wt = 0; }
      if (S.free > 0) { S.free -= dt; S.head += clamp(wrap(Math.atan2(S.out[0] - S.x, S.out[1] - S.z) - S.head), -dt * 6, dt * 6); S.v = Math.max(S.v, 3.2); } }
    for (const [k, L, n] of [['x', HX - 0.6, 0], ['z', HZ - 0.6, 1]]) if (Math.abs(S[k]) > L) { const s = Math.sign(S[k]), u = n ? Math.cos(S.head) : Math.sin(S.head); S[k] = s * L; if (u * s * dir > 0) { const t = n ? Math.cos(S.head) : Math.sin(S.head), along = n ? Math.sin(S.head) : Math.cos(S.head), tang = n ? (along >= 0 ? Math.PI / 2 : -Math.PI / 2) : (along >= 0 ? 0 : Math.PI); let e = tang + s * (n ? (along >= 0 ? 1 : -1) : (along >= 0 ? -1 : 1)) * 0.12 - S.head; e = Math.atan2(Math.sin(e), Math.cos(e)); S.head += e * Math.min(1, dt * 9); if (Math.abs(t) > 0.5) S.v *= Math.exp(-dt * 3.2); } }
    if (D) { // trunks and rocks: look ahead and lean away, brush past, never stop dead
      const hx = Math.sin(S.head) * dir, hz = Math.cos(S.head) * dir, reach = 2.5 + sp * 0.42; for (const [px, pz, r] of ground().posts(S.x + hx * reach * 0.5, S.z + hz * reach * 0.5)) { const ex = px - S.x, ez = pz - S.z, al = ex * hx + ez * hz, la = ex * hz - ez * hx, d = Math.hypot(ex, ez), m = r + 0.36;
        if (!S.air && sp > 1.5 && al > 0 && al < reach + 1 && Math.abs(la) < m + 0.35) S.head -= (la >= 0 ? 1 : -1) * dir * dt * 2.6 * (1 - al / (reach + 1.5)) * (1 - Math.abs(la) / (m + 0.6)) * Math.min(1.4, sp / 7 + 0.3);
        if (d < m && !(S.free > 0) && S.y < height(px, pz) + 2.2) { const k = (m - d) / (d || 1); S.x -= ex * k; S.z -= ez * k; if (al > 0 && sp > 1) { S.head -= (la >= 0 ? 1 : -1) * dir * Math.min(0.9, dt * 9); S.v *= Math.exp(-dt * 2.2); if (!(S.brush > 0)) { S.events.push(['thud', clamp(sp * 0.025, 0.05, 0.3)]); S.brush = 0.5; } } } } S.brush = Math.max(0, (S.brush || 0) - dt); }
    if (solid(S.x, S.z) || solid(S.x + Math.sin(S.head + S.slip) * half, S.z + Math.cos(S.head + S.slip) * half) || solid(S.x - Math.sin(S.head + S.slip) * half, S.z - Math.cos(S.head + S.slip) * half)) { // a wheel swung into something: move the whole bike clear of it
      const fx = Math.sin(S.head + S.slip) * half, fz = Math.cos(S.head + S.slip) * half; out: for (let r = 0.08; r < 2.6; r += 0.12) for (let i = 0; i < 16; i++) { const x = S.x + Math.sin(i * 0.3927) * r, z = S.z + Math.cos(i * 0.3927) * r; if (!solid(x, z) && !solid(x + fx, z + fz) && !solid(x - fx, z - fz)) { S.x = x; S.z = z; const got = ((x - ox) * Math.sin(S.head) + (z - oz) * Math.cos(S.head)) * dir / dt; if (sp > got + 1) { S.blocked = 0.5; S.v = dir * Math.max(0, Math.min(sp, Math.max(got, 0) + 0.6)); if (sp > 3) S.events.push(['thud', clamp(sp * 0.04, 0.1, 0.5)]); } break out; } } }
    // ground contact
    const hr = height(rel(-half, a).x, a.z), hf = height(rel(half, b).x, b.z), over = !S.air && S.v > 0 && S.slope > 0.08 && hf < hr - 0.25, gy = over ? hr + Math.tan(S.slope) * half : lerp((hr + hf) / 2, S.p > 0 ? hr : hf, smooth(0.05, 0.4, Math.abs(S.p))); // front wheel already past the lip: the rear still carries the bike
    S.since = (S.since ?? 1) + dt;
    if (D && !(S.leap > 0) && S.v > 6 && (!S.air || S.y - gy < 0.45 && S.vy < 11 && !S.spinGoal)) for (const l of D.lips) { const ex = S.x - l.x, ez = S.z - l.z; if (ex * ex + ez * ez > 30) continue; const sx = Math.sin(l.dir), sz = Math.cos(l.dir), al = ex * sx + ez * sz, be = (ox - l.x) * sx + (oz - l.z) * sz, c = Math.cos(S.head - l.dir); if (be >= -0.3 || al < -0.3 || c < 0.75 || Math.abs(ex * sz - ez * sx) > l.w) continue; // jump: enough lift to come down on the far slope, a bit more when fast
      const y = Math.max(S.y, gy), t = l.d / (S.v * c), vy = clamp(Math.max((l.y - y + G * t * t / 2) / t, S.v * (0.27 + 0.85 * Math.min(0, (l.y - y) / l.d))), 1.2, Math.min(7.6, S.v * 0.6)); S.air = true; S.airT = 0; S.flip = S.spin = S.spinGoal = 0; S.fresh = Math.abs(st0) < 0.15; S.held = 0; S.committed = false; S.p += S.slope; S.pv *= 0.4; S.slope = 0; S.y = y + 0.02; S.vy = vy; S.yawV = 0; S.leap = 0.14; break; }
    S.leap = Math.max(0, (S.leap || 0) - dt); if (S.leap > 0 && S.y < gy) S.y = gy; // clear of the edge
    if (!S.air) { const bal = S.y + S.vy * dt - G * dt * dt; const drop = S.vy - (gy - S.y) / dt; const T = 0.22, fly = D && sp > 5 && gy < bal - 0.004 && S.since > 0.12 && height(S.x + Math.sin(S.head) * S.v * T, S.z + Math.cos(S.head) * S.v * T) < S.y + S.vy * T - G * T * T / 2 - 0.2; // off road: leave the ground wherever it drops away, also downhill
      if (D ? fly : S.vy > 0.7 && gy < bal - 0.012 || S.vy > 2.2 && drop > G * dt * 1.2 + 0.02) { S.air = true; S.airT = 0; S.flip = S.spin = S.spinGoal = 0; S.fresh = Math.abs(st0) < 0.15; S.held = 0; S.committed = false; S.p += S.slope; S.pv *= 0.4; S.slope = 0; S.y = bal; S.vy = soft(S.vy, spec.launch * (D ? 1.32 : 1)) - G * dt; S.yawV = 0; }
      else { const nv = clamp((gy - S.y) / dt, -12, S.since < 0.25 && !D ? 0 : sp * clamp(Math.max(grad(-half), grad(half)) + 0.04, 0, 0.62)); // never catapulted by a step or straight after a landing
         const jump = nv - S.vy; S.vy = gy <= S.y - 0.001 ? Math.max(nv, S.vy - G * dt * (D ? 1.9 : 1.5)) : nv; if (gy < S.y) S.y = Math.max(gy, S.y + S.vy * dt); else S.y = gy; if (jump > 0.8) { S.vf -= jump * 0.13; S.vr -= jump * 0.13; } const ts = over ? S.slope : Math.abs(S.p) > 0.15 ? 0 : clamp(Math.atan2(hf - hr, B.wb), -0.7, 0.7); if (D) { S.ts = damp(S.ts ?? ts, ts, 40, dt); S.slope = damp(S.slope, S.ts, 17, dt); } else S.slope = damp(S.slope, ts, 26, dt); } }
    else { S.y += S.vy * dt; const pr = S.p - near(S.p), k = Math.abs(pr) > 0.8 ? 0 : Math.tan(pr) * half; // whichever wheel touches first lands the bike
      const free = S.airT > 0.2 && S.airT * sp > 2.4 && S.vy < -1.2; // clear of the ramp it left
      const met = D && !(S.leap > 0) && S.airT > 0.05 && S.y < gy - 0.01; if (met || !(S.leap > 0) && S.vy < 1.5 && (free ? S.y - k <= hr || S.y + k <= hf : S.y <= gy)) { if (free) S.airK = 0; const hit = met ? clamp(sp * Math.tan(clamp(Math.atan2(hf - hr, B.wb), -0.7, 0.7)) - S.vy, 0, 9) : -S.vy; S.y = gy; S.air = false; S.since = 0; const t = S.airT; S.airTime = t; S.vy = 0; const s = Math.atan2(hf - hr, B.wb); S.p -= near(S.p); S.p = clamp(S.p - s, -0.7, 1); S.slope = clamp(s, -0.7, 0.7); if (D && Math.abs(S.p) < 0.14) { S.slope = clamp(S.slope + S.p, -0.7, 0.7); S.p = 0; } else if (Math.abs(S.p) < 0.05) S.p = 0; S.ts = S.slope; S.pv = clamp(S.pv, -1.5, 1.5); S.slip -= near(S.slip); S.yawV = 0; S.spinGoal = 0; S.committed = false; S.vf -= hit * 0.34; S.vr -= hit * 0.38; S.v *= 1 - clamp(hit * 0.008, 0, 0.07); S.land = 1; S.events.push(['land', hit, t, S.flip, S.spin]); if (hit > 1.4) smoke = Math.max(smoke, clamp(hit * 0.1, 0, 0.8)); } }
    S.airK = damp(S.airK, S.air ? 1 : 0, S.air ? 16 : 22, dt);
    if (D && !S.air && S.since > 0.05 && S.hf0 !== undefined) { // the suspension swallows the bumps: the wheels follow the ground, the heavy body only slowly
      const vm = damp(S.gf ?? (hf + hr - S.hf0 - S.hr0) / 2 / dt, clamp((hf + hr - S.hf0 - S.hr0) / 2 / dt, -9, 9) , 55, dt), dv = S.gf === undefined ? 0 : clamp(vm - S.gf, -1, 1) * 0.6; S.vf -= dv; S.vr -= dv; S.gf = vm; } else S.gf = undefined; S.hf0 = hf; S.hr0 = hr;
    if (D && !S.air && sp > 2) { const n = Math.sin(S.dist * 5.1) * Math.sin(S.dist * 2.3 + 1); S.vf -= n * Math.min(sp, 16) * 0.3 * dt; S.vr -= Math.sin(S.dist * 4.3 + 2) * Math.sin(S.dist * 1.9) * Math.min(sp, 16) * 0.3 * dt; } // chatter
    // springs: positive = compressed
    const load = S.air ? -0.03 : 0.012, sus = (x, v, t) => { const n = v + ((-(x - t) * (D ? 120 : 190)) - v * (D ? 15 : 13)) * dt; return n; };
    S.vf = -sus(S.sf, -S.vf, load + (S.p > 0.1 ? -0.045 : clamp(-S.acc * 0.045, -0.02, 0.05) + (S.p < -0.1 ? 0.045 : 0))); S.vr = -sus(S.sr, -S.vr, load + (S.p < -0.1 ? -0.04 : clamp(S.acc * 0.035, -0.02, 0.04) + (S.p > 0.1 ? 0.03 : 0)));
    S.sf = clamp(S.sf - S.vf * dt, -0.05, 0.095); S.sr = clamp(S.sr - S.vr * dt, -0.05, 0.085);
    // wheels and engine
    const spinV = D && !S.air && !S.burn && I.gas > 0.1 ? S.v + (2.5 + 7 * Math.abs(Math.sin(S.slip))) * I.gas * (1 - smooth(8, 26, sp) * 0.7) : S.burn ? 7 + 10 * I.gas : S.drift && I.gas > 0.1 ? Math.max(sp, 6) * 1.7 : S.drift ? sp * 0.1 : S.air ? Math.max(S.rearV - 5 * dt, S.v) + I.gas * 14 * dt : S.v; S.rearV = damp(S.rearV, spinV, S.burn ? 5 : 14, dt); S.wr += S.rearV / B.Rr * dt; const fv = S.burn || (S.p < -0.1 && sp < 0.2) ? 0 : S.p > 0.1 || S.air ? (S.fv = (S.fv ?? S.v) * Math.exp(-dt * 0.25)) : (S.fv = S.v); S.wf += fv / B.Rf * dt;
    const gears = [0.18, 0.32, 0.48, 0.66, 0.84, 1.02], r = Math.abs(S.rearV) / spec.top; if (r > gears[S.gear - 1] && S.gear < 6 && !S.burn) S.gear++; else if (S.gear > 1 && r < gears[S.gear - 2] * 0.72) S.gear--; const redl = spec.redline, idle = spec.idle; let rp = idle + (redl - idle) * clamp(r / gears[S.gear - 1], 0, 1) * 0.92; if (S.burn) rp = redl * (0.86 + 0.09 * Math.sin(performance.now() / 55)); if (S.air) rp = Math.max(rp, idle + I.gas * redl * 0.8); if (sp < 1 && I.gas && !S.burn) rp = Math.max(rp, redl * 0.4); S.rpm = damp(S.rpm, rp, S.rpm < rp ? 11 : 6, dt); S.redline = redl;
    S.foot = damp(S.foot, !S.air && sp < 0.35 && Math.abs(S.p) < 0.05 && !I.gas ? 1 : 0, 7, dt); if (S.foot > 0.05 && sp < 0.6) S.lean = damp(S.lean, (spec.tall ? 0.17 : 0.06) * S.foot, 7, dt);
    S.smoke = smoke; S.squeal = damp(S.squeal, S.air ? 0 : squeal, 12, dt); S.frontSlide = front; S.land = Math.max(0, S.land - dt * 5); S.dist += Math.abs(S.v) * dt;
  }

  function place() { // body transform from pivots
    const yaw = S.head + S.slip, th = S.slope + S.p; Q.setFromAxisAngle(Y, yaw).multiply(q1.setFromAxisAngle(Z, -S.lean)); Qa.copy(Q); Q.multiply(q1.setFromAxisAngle(X, -th));
    const half = B.wb / 2, f = S.p < 0, zA = f ? B.zf : B.zr, R = f ? B.Rf : B.Rr, hh = height(rel(zA, a).x, a.z); const tr = clamp(th - near(th), -0.75, 0.75); a.y = S.air ? S.y + Math.tan(tr) * zA : ground().dirt ? lerp(S.y + Math.tan(S.slope) * zA, hh, smooth(0.05, 0.4, Math.abs(S.p))) : hh; const sg = S.air ? tr : S.slope; a.add(b.set(0, R, 0).applyQuaternion(Qa)); if (sg) { a.x -= Math.sin(yaw) * Math.sin(sg) * R; a.z -= Math.cos(yaw) * Math.sin(sg) * R; a.y -= R * (1 - Math.cos(sg)); }
    a.sub(b.set(0, R, zA).applyQuaternion(Q)); c.set(S.x, S.y + 0.45, S.z).sub(b.set(0, 0.45, 0).applyQuaternion(Q)); B.root.position.lerpVectors(a, c, S.airK);
    if (ground().dirt) { // no visible snap when the wheels leave or meet the ground
      const y = B.root.position.y, was = S.py ?? y; if (S.air !== S.pa) S.yo = clamp((S.yo || 0) + was + S.vy * S.dt - y - (S.yo || 0), -0.07, 0.22); S.yo = (S.yo || 0) * Math.exp(-S.dt * 11); if (Math.abs(was - y) > 1) S.yo = 0; B.root.position.y = S.py = y + S.yo; S.pa = S.air; } else { S.yo = 0; S.py = undefined; } B.root.quaternion.copy(Q);
    // off road each wheel also finds the ground by itself, so the body can stay calm above it
    if (ground().dirt) { const on = (1 - S.airK) * (1 - smooth(0.03, 0.12, Math.abs(S.p))); for (const [k, z] of [['gwf', B.zf], ['gwr', B.zr]]) { b.set(0, 0, z).applyQuaternion(B.root.quaternion).add(B.root.position); S[k] = damp(S[k] || 0, on * clamp(height(b.x, b.z) - b.y, -0.09, 0.11), 38, S.dt || 0.016); } } else S.gwf = S.gwr = 0;
    B.chassis.position.y = -(S.sf + S.sr) / 2; B.chassis.rotation.x = (S.sf - S.sr) / B.wb * 0.9; B.pose(S.steer * lerp(0.42, 0.07, smooth(2, 14, Math.abs(S.v))) - (S.drift ? S.slip * 0.8 : ground().dirt && !S.air ? clamp(S.slip * 0.95, -0.6, 0.6) : 0), S.sf + S.gwf, S.sr + S.gwr, S.wf, S.wr); B.root.updateMatrixWorld(true);
  }
  return { S, step, place, rel, use(b, s) { B = b; spec = s; }, reset(x = 0, z = -14, head = 0) { Object.assign(S, { x, z, y: height(x, z), vy: 0, head, committed: false, rearV: 0, fv: 0, steer: 0, slip: 0, v: 0, p: 0, pv: 0, lean: 0, air: false, airK: 0, slide: 0, hook: 0, boost: 0, brush: 0, slope: 0, sf: 0, sr: 0, vf: 0, vr: 0, yawV: 0, committed: false }); } };
}
