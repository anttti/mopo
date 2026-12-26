// The moto meet: parked row, riders mingling on foot, mounting up, and the crew that follows the leader.
import * as THREE from 'three';
import { V, clamp, lerp, damp, smooth } from './geo.js';
import { BIKES, makeBike, paintBike } from './bikes.js';
import { makeRider, standPose, walkPose, lerpPose, toBike, POSES } from './rider.js';
import { decalTexture } from './paint.js';
import { height, solid } from './world.js';

const ROW = -14.2, STEP = 1.8, ang = a => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + Math.random() * (b - a);
const Y = V(0, 1, 0), X = V(1, 0, 0), Z = V(0, 0, 1);

export function makeMeet({ lib, audio, smoke }) {
  const pool = {}, crewPool = []; let M = [], lead = null, scene = null, state = 'off', clock = 0, groups = [], trail = [], tLen = 0, tBase = 0;
  const q1 = new THREE.Quaternion(), Qa = new THREE.Quaternion(), Q = new THREE.Quaternion(), a = V(0, 0, 0), b = V(0, 0, 0);
  const plateOf = e => e.bike === 'mx' ? decalTexture(e.helmet.text, '#14151a', '#f4f2ec', '#f4f2ec') : null;

  function setup(entries, sel, leadBike, leadRider, town) { // the selected entry is the player's and keeps the full-detail models
    scene = town; clear(); const used = {}; let k = 0; const n = entries.length, order = entries.map((_, i) => i);
    M = order.map(i => { const e = entries[i], me = i === sel; let bike, rider; if (me) { bike = leadBike; rider = leadRider; } else { const u = used[e.bike] = (used[e.bike] || 0) + 1, list = pool[e.bike] || (pool[e.bike] = []); bike = list[u - 1] || (list[u - 1] = makeBike(e.bike, lib, true)); paintBike(bike, e.paint, plateOf(e)); bike.boxes?.set(false, true); rider = crewPool[k] || (crewPool[k] = makeRider(lib, true)); k++; rider.apply({ ...e.rider, number: e.helmet.text }, e.helmet); }
      const seed = i * 7.3 + 1; const m = { i, e, me, bike, rider, seed, spec: BIKES.find(q => q.id === e.bike), slot: V((i - (n - 1) / 2) * -STEP, 0, ROW), x: 0, z: 0, yaw: 0, sp: 0, ph: Math.random(), w: 0, arms: (i * 2 + 1) % 3, talk: 0, look: 0, crouch: 0, act: 'stand', next: rnd(5, 14), on: 0, hel: 0 }; return m; });
    lead = M[sel]; for (const m of M) { park(m); scene.add(m.bike.root); } mingle();
  }
  function clear() { for (const m of M) { m.bike.root.parent?.remove(m.bike.root); m.rider.group.parent?.remove(m.rider.group); m.rider.wear(true); m.rider.group.position.set(0, 0, 0); m.rider.group.rotation.set(0, 0, 0); } M = []; trail = []; tLen = tBase = 0; audio.crew(0); state = 'off'; }
  function park(m) { Object.assign(m, { px: m.slot.x, pz: m.slot.z, head: 0, v: 0, lean: -0, stand: 1, p: 0, wf: 0, wr: 0, steer: 0.32, s: 0, run: 0, rpm: 0, acc: 0, foot: 1, kick: 0, wait: 0 }); placeBike(m, 0); }
  function placeBike(m, dt) { // rear wheel stays planted; side stand leans the bike to the left
    const B = m.bike, half = B.wb / 2, sx = Math.sin(m.head), cz = Math.cos(m.head), rx = m.px - sx * half, rz = m.pz - cz * half, lean = m.lean + m.stand * 0.13; m.gy = damp(m.gy ?? 0, height(rx, rz), 18, dt || 1); Qa.setFromAxisAngle(Y, m.head).multiply(q1.setFromAxisAngle(Z, -lean)); Q.copy(Qa).multiply(q1.setFromAxisAngle(X, -m.p));
    a.set(rx, m.gy, rz).add(b.set(0, B.Rr, 0).applyQuaternion(Qa)).sub(b.set(0, B.Rr, B.zr).applyQuaternion(Q)); B.root.position.copy(a); B.root.quaternion.copy(Q); const sf = clamp(0.012 - m.acc * 0.03 + (m.p > 0.1 ? -0.045 : 0), -0.045, 0.06), sr = clamp(0.012 + m.acc * 0.025, -0.03, 0.05); m.sf = damp(m.sf ?? sf, sf, 9, dt || 1); m.sr = damp(m.sr ?? sr, sr, 9, dt || 1); B.chassis.position.y = -(m.sf + m.sr) / 2; B.chassis.rotation.x = (m.sf - m.sr) / B.wb * 0.9; B.pose(m.steer, m.sf, m.sr, m.wf, m.wr); B.root.updateMatrixWorld(true);
  }

  // ---- mingling
  function mingle() {
    state = 'mingle'; const spots = [[-4.5, 1.5], [4.2, -2.2], [-10.5, -3.5], [10.5, 3], [0.5, 8], [-9, 8.5], [14, -5.5]].map(p => [p[0] + rnd(-0.8, 0.8), p[1] + rnd(-0.8, 0.8)]), n = M.length, g = Math.max(1, Math.round(n / 3.1)); for (let i = spots.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[spots[i], spots[j]] = [spots[j], spots[i]]; }
    groups = Array.from({ length: g }, (_, i) => ({ x: spots[i][0], z: spots[i][1], m: [], talker: 0, t: rnd(1, 4) })); [...M].sort(() => Math.random() - 0.5).forEach((m, i) => join(m, groups[i % g], true)); for (const m of M) { const t = seat(m); m.x = t.x; m.z = t.z; m.yaw = Math.atan2(m.g.x - m.x, m.g.z - m.z) + rnd(-0.2, 0.2); m.act = 'stand'; offHelmet(m); scene.add(m.rider.group); }
  }
  const join = (m, g) => { if (m.g) m.g.m = m.g.m.filter(q => q !== m); m.g = g; g.m.push(m); };
  const seat = m => { const n = m.g.m.length, k = m.g.m.indexOf(m), r = n < 2 ? 0 : 0.62 + n * 0.13, t = k / n * 6.283 + m.g.x; return { x: m.g.x + Math.sin(t) * r, z: m.g.z + Math.cos(t) * r }; };
  function offHelmet(m) { if (m.rider.soft) { m.rider.wear(true); return; } const h = m.rider.helmet.group, t = m.bike.rest || m.bike.tank; m.rider.wear(false); m.bike.chassis.add(h); h.scale.setScalar(m.rider.body.hs); h.position.set(0.0, t.y + 0.118 * m.rider.body.hs, t.z + (m.bike.id === 'cruiser' ? -0.05 : -0.02)); h.rotation.set(0.06, 0.35 + Math.sin(m.seed) * 0.4, 0); }

  function moveTo(m, tx, tz, sp, dt, others = true) { // walk towards a point, stepping around people and parked bikes
    let dx = tx - m.x, dz = tz - m.z; const d = Math.hypot(dx, dz); if (d < 0.06) { m.sp = damp(m.sp, 0, 12, dt); return true; } dx /= d; dz /= d;
    if (others) for (const o of M) if (o !== m) { const ox = m.x - o.x, oz = m.z - o.z, r = Math.hypot(ox, oz) || 1; if (r < 1.25 && o.on < 0.5) { const k = (1.25 - r) * 1.7; dx += (ox / r - oz / r * 0.7) * k; dz += (oz / r + ox / r * 0.7) * k; } }
    const want = Math.atan2(dx, dz); m.yaw += clamp(ang(want - m.yaw), -1, 1) * (1 - Math.exp(-dt * 9)); const go = sp * Math.min(1, d / 0.45 + 0.12) * Math.max(0.15, Math.cos(ang(want - m.yaw))); m.sp = damp(m.sp, go, 7, dt); m.x += Math.sin(m.yaw) * m.sp * dt; m.z += Math.cos(m.yaw) * m.sp * dt; if (d < 0.35) { const k = 1 - Math.exp(-dt * 5); m.x += (tx - m.x) * k; m.z += (tz - m.z) * k; } return d < 0.12;
  }
  function chat(m, dt) {
    const g = m.g, talker = g.m[g.talker % g.m.length], n = g.m.length; m.talk = damp(m.talk, n > 1 && talker === m ? 1 : 0, 4, dt); const fx = talker === m || !talker ? g.x : talker.x, fz = talker === m || !talker ? g.z : talker.z; const face = Math.atan2(g.x - m.x, g.z - m.z); if (n > 1) m.yaw += ang(face - m.yaw) * (1 - Math.exp(-dt * 4)); m.look = damp(m.look, n > 1 ? clamp(ang(Math.atan2(fx - m.x, fz - m.z) - m.yaw), -0.9, 0.9) : Math.sin(clock * 0.3 + m.seed) * 0.6, 4, dt); m.nod = talker !== m && Math.sin(clock * 0.8 + m.seed * 3) > 0.75; m.sp = damp(m.sp, 0, 9, dt);
  }
  function person(m, dt) {
    m.ph += m.sp / m.rider.body.K / (0.75 + 0.45 * Math.max(m.sp, 0.4)) * dt; m.w = damp(m.w, m.sp > 0.12 ? smooth(0.05, 0.5, m.sp) : 0, 10, dt); const s = m.w < 0.99 ? standPose(clock, m) : null, w = m.w > 0.01 ? walkPose(m.ph, Math.max(0.5, m.sp), m) : null; return m.rider.onFoot(s && w ? lerpPose(s, w, m.w) : s || w);
  }
  const ground = m => { m.fy = damp(m.fy ?? 0, height(m.x, m.z), 14, 1 / 60); m.rider.group.position.set(m.x, m.fy, m.z); m.rider.group.rotation.set(0, m.yaw, 0); };

  function step(dt, ctl) {
    clock += dt; if (state === 'off') return; if (state === 'mingle') for (const g of groups) { g.t -= dt; if (g.t < 0) { g.t = rnd(2.2, 5.5); g.talker = Math.random() * Math.max(1, g.m.length) | 0; } }
    for (const m of M) {
      if (!m.me && m.bike.boxes) { m.bike.boxes.hold = m.on && ['super', 'lay'].includes(POSES[m.rider.target].id); m.bike.boxes.step(dt, state === 'mingle' ? (k, f) => audio.hit(k * 0.7, f) : null); }
      if (state === 'mingle') {
        if (m.me) { if (m.g && ctl.move > 0.1) { join(m, { x: m.x, z: m.z, m: [], talker: 0, t: 1e9 }); m.free = true; } if (ctl.move > 0.1) { m.look = damp(m.look, 0, 5, dt); m.talk = 0; const sp = (ctl.fast ? 3.1 : 1.65) * ctl.move; m.yaw += ang(ctl.yaw - m.yaw) * (1 - Math.exp(-dt * 8)); m.sp = damp(m.sp, sp, 8, dt); m.x += Math.sin(m.yaw) * m.sp * dt; m.z += Math.cos(m.yaw) * m.sp * dt; keepOut(m); } else if (m.free) { m.sp = damp(m.sp, 0, 10, dt); let n = null, best = 2.6; for (const o of M) if (o !== m) { const d = Math.hypot(o.x - m.x, o.z - m.z); if (d < best) { best = d; n = o; } } m.look = damp(m.look, n ? clamp(ang(Math.atan2(n.x - m.x, n.z - m.z) - m.yaw), -1, 1) : 0, 4, dt); } else chat(m, dt); }
        else { m.next -= dt; if (m.act === 'stand') { const t = seat(m), d = Math.hypot(t.x - m.x, t.z - m.z); if (d > 0.35 || m.shift) { m.shift = d > 0.1; moveTo(m, t.x, t.z, 0.9, dt); } else chat(m, dt); if (m.next < 0) { const o = groups.filter(g => g !== m.g && g.m.length < 5); if (o.length && Math.random() < 0.5) { join(m, o[Math.random() * o.length | 0]); m.act = 'go'; } else { const c = M[Math.random() * M.length | 0]; if (!M.some(q => q.view === c)) { m.view = c; m.act = 'look'; m.stay = rnd(4, 8); } } m.next = rnd(9, 22); } }
          else if (m.act === 'go') { m.talk = damp(m.talk, 0, 6, dt); m.look = damp(m.look, 0, 4, dt); const t = seat(m); if (moveTo(m, t.x, t.z, 1.35, dt)) m.act = 'stand'; }
          else if (m.act === 'look') { m.talk = damp(m.talk, 0, 6, dt); const t = m.view.slot; if (moveTo(m, t.x + 0.25, t.z + 1.95, 1.35, dt)) { m.yaw += ang(Math.PI - m.yaw) * (1 - Math.exp(-dt * 5)); m.look = Math.sin(clock * 0.9 + m.seed) * 0.35; m.stay -= dt; m.crouch = damp(m.crouch, m.seed % 2 > 1 && m.stay > 1 ? 1 : 0.15, 2.5, dt); if (m.stay < 0) { m.act = 'go'; m.view = null; } } if (m.act === 'go') m.crouch = 0; } if (m.act !== 'look') m.crouch = damp(m.crouch, 0, 5, dt); }
        m.rider.foot(dt, person(m, dt), { speed: 0 }); ground(m);
      } else if (m.phase !== 'ride') muster(m, dt); else if (state === 'ride') { if (!m.me) follow(m, dt); } else idle(m, dt);
    }
    if (state === 'muster' && M.every(m => m.phase === 'ride')) { state = 'ride'; trailStart(lead); } // nobody is left behind
  }
  function keepOut(m) { for (const o of M) { if (o !== m) { const dx = m.x - o.x, dz = m.z - o.z, d = Math.hypot(dx, dz); if (d < 0.55 && d > 0) { m.x = o.x + dx / d * 0.55; m.z = o.z + dz / d * 0.55; } } const s = o.slot, bz = clamp(m.z, s.z - 0.85, s.z + 0.85), dx = m.x - s.x, dz = m.z - bz, d = Math.hypot(dx, dz) || 1; if (d < 0.62) { m.x = s.x + dx / d * 0.62; m.z = bz + dz / d * 0.62; } } if (solid(m.x, m.z)) { m.x = m.ox ?? m.x; m.z = m.oz ?? m.z; m.sp = 0; } else { m.ox = m.x; m.oz = m.z; } }

  // ---- everyone back to the bikes
  function muster(m, dt) {
    const sl = m.slot; m.talk = damp(m.talk, 0, 6, dt); m.look = damp(m.look, 0, 4, dt); m.crouch = damp(m.crouch, 0, 6, dt); m.t += dt;
    if (m.phase === 'walk') { if (m.t < m.delay) { m.sp = damp(m.sp, 0, 9, dt); } else { const w = m.way[0], last = m.way.length === 1; if (moveTo(m, w[0], w[1], last ? 1.3 : m.pace, dt, !last && m.z > ROW + 3) || (!last && Math.hypot(w[0] - m.x, w[1] - m.z) < 0.5)) { m.way.shift(); if (!m.way.length) { m.phase = 'helmet'; m.t = 0; } } } m.rider.foot(dt, person(m, dt), { speed: 0 }); ground(m); }
    else if (m.phase === 'helmet') { // pick the helmet up from the tank and put it on
      if (m.rider.soft) m.t = 9; /* a hat stays on */ const k = clamp(m.t / 1.05, 0, 1); m.sp = damp(m.sp, 0, 12, dt); m.yaw += ang(-0.35 * (1 - smooth(0.5, 1, k)) - m.yaw) * (1 - Math.exp(-dt * 7)); const T = 1 - Math.exp(-dt * 6); m.x += (sl.x + 0.64 - m.x) * T; m.z += (sl.z - 0.12 - m.z) * T; ground(m); m.rider.group.updateMatrixWorld(true); const pose = person(m, dt), h = m.rider.helmet.group;
      if (!m.lift) { m.lift = 1; m.rider.group.attach(h); m.h0 = h.position.clone(); m.hq = h.quaternion.clone(); } const kk = smooth(0.22, 0.8, k), hp = m.rider.head.position; h.position.lerpVectors(m.h0, b.set(hp.x, hp.y, hp.z), kk); h.position.y += Math.sin(Math.PI * kk) * 0.12; h.position.z += Math.sin(Math.PI * kk) * 0.16; h.quaternion.copy(m.hq).slerp(m.rider.head.quaternion, kk); const g = Math.min(smooth(0, 0.22, k), smooth(1, 0.84, k)); pose.hands = pose.hands.map((x, i) => { const s = i ? -1 : 1, p = h.position.clone().add(V(s * 0.17, -0.06, 0.02)); return { p: x.p.clone().lerp(p, g), q: x.q.clone().slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.9, -0.3 * s, 1.35 * s, 'YXZ')), g), open: 1 }; }); m.rider.foot(dt, pose, { speed: 0 }); if (k >= 1) { m.rider.wear(true); m.phase = 'mount'; m.t = 0; const r = m.rider.group; r.updateMatrixWorld(true); m.bike.root.updateMatrixWorld(true); m.from = toBike(m.rider.onFoot(standPose(clock, { ...m, talk: 0 })), m.bike.chassis.matrixWorld.clone().invert().multiply(r.matrixWorld)); r.position.set(0, 0, 0); r.rotation.set(0, 0, 0); m.bike.chassis.add(r); } }
    else if (m.phase === 'mount') { const k = clamp(m.t / 1.4, 0, 1); m.rider.mount(dt, m.from, m.bike, k); if (k >= 1) { m.phase = 'start'; m.t = 0; m.rider.setPose(0, true); m.on = 1; m.wait = m.me ? 0.25 : rnd(0.1, 0.8); } }
    else if (m.phase === 'start') { // starter, a blip of throttle, stand up
      if (m.t > m.wait && !m.run) { m.run = 1; m.rpm = 0.55; if (m.me) audio.start(m.bike.id); audio.hit(0.12, 150); puff(m, 5); } if (m.run) { m.rpm = damp(m.rpm, m.t > m.wait + 0.55 && m.t < m.wait + 0.85 ? 0.75 : 0.12, 6, dt); m.stand = damp(m.stand, 0, 4.5, dt); m.steer = damp(m.steer, 0, 5, dt); } m.lean = damp(m.lean, 0.07, 4, dt); placeBike(m, dt); m.rider.update(dt, m.bike, { pitch: 0, lean: m.lean, acc: 0, foot: 1, ground: m.bike.chassis.position.y, speed: 0 }); if (m.run && m.t > m.wait + (m.me ? 1.0 : 0.9)) { m.phase = 'ride'; m.t = 0; } }
  }
  function idle(m, dt) { m.rpm = damp(m.rpm, 0.12 + (Math.sin(clock * 1.3 + m.seed * 5) > 0.93 ? 0.5 : 0), 7, dt); m.stand = damp(m.stand, 0, 5, dt); m.steer = damp(m.steer, 0, 5, dt); placeBike(m, dt); m.rider.update(dt, m.bike, { pitch: 0, lean: m.lean, acc: 0, foot: 1, ground: m.bike.chassis.position.y, speed: 0 }); }
  function puff(m, n) { a.copy(m.bike.exhaust).applyMatrix4(m.bike.root.matrixWorld); for (let i = 0; i < n; i++) smoke.emit(a, V(-Math.sin(m.head) * 0.8, 0.15, -Math.cos(m.head) * 0.8), { spread: 0.25, r: 0.05, grow: 0.35, life: 1.1, a: 0.2 }); }

  // ---- the leader leaves a trail; everyone rides along it at a distance
  function trailStart(m) { trail = []; tLen = 0; tBase = 0; add({ x: m.slot.x, z: m.slot.z, p: 0, pose: 0 }); const list = M.filter(q => q !== m).sort((p, q) => Math.abs(p.slot.x - m.slot.x) - Math.abs(q.slot.x - m.slot.x)); let prev = null; list.forEach((q, i) => { q.ahead = prev; prev = q; q.s = -Math.max((i + 1) * 3.1, Math.abs(q.slot.x - m.slot.x) + 1); q.side = i % 2 ? 0.62 : -0.62; q.no = i + 1; }); }
  function add(p) { const l = trail[trail.length - 1]; if (l) tLen += Math.hypot(p.x - l.x, p.z - l.z); p.s = tLen; trail.push(p); if (trail.length > 1500) { trail.splice(0, 200); } }
  const at = (s, o) => { let lo = 0, hi = trail.length - 1; if (s >= trail[hi].s) return Object.assign(o, trail[hi], { end: true }); if (s <= trail[0].s) { const q = trail[1] || trail[0]; o.dx = q.x - trail[0].x; o.dz = q.z - trail[0].z; const l = Math.hypot(o.dx, o.dz) || 1; o.dx /= l; o.dz /= l; return Object.assign(o, trail[0], { end: false }); } while (hi - lo > 1) { const m = (lo + hi) >> 1; trail[m].s <= s ? lo = m : hi = m; } const p = trail[lo], q = trail[hi], t = (s - p.s) / (q.s - p.s || 1); o.x = lerp(p.x, q.x, t); o.z = lerp(p.z, q.z, t); o.dx = q.x - p.x; o.dz = q.z - p.z; const l = Math.hypot(o.dx, o.dz) || 1; o.dx /= l; o.dz /= l; o.p = p.p; o.pose = p.pose; o.end = false; return o; };
  const T1 = {}, T2 = {};
  function record(S, pose) { // called every frame with the player's state
    if (!lead || !trail.length) return; lead.px = S.x; lead.pz = S.z; lead.v = S.v; const l = trail[trail.length - 1]; if ((S.x - l.x) * Math.sin(S.head) + (S.z - l.z) * Math.cos(S.head) > 0.3) add({ x: S.x, z: S.z, p: S.air ? 0 : S.p, pose });
  }
  function follow(m, dt) {
    m.t += dt; const lp = m.ahead, aheadS = lp ? lp.s : tLen, av = lp ? lp.v : Math.abs(lead.v), gap = 2.9 + Math.abs(av) * 0.27 * smooth(-4, 25, m.s) + (m.bike.wb - 1.4), B = m.bike; at(m.s, T1); // progress along the trail
    if (m.s < 0) m.s += m.v * dt; else if (T1.dx !== undefined && !T1.end && !m.rail) { const along = (m.px - T1.x) * T1.dx + (m.pz - T1.z) * T1.dz; if (along > 0) m.s = Math.min(tLen, m.s + Math.min(along, m.v * dt * 2.5 + 0.05)); }
    const look = 2.0 + m.v * lerp(0.2, 0.32, m.tight ?? 1), tp = at(m.s < 1 ? Math.max(m.s + look, Math.min(7, tLen)) : m.s + look, T2), side = (m.tight = damp(m.tight ?? 1, solid(m.px + Math.cos(m.head) * 1.7, m.pz - Math.sin(m.head) * 1.7) || solid(m.px - Math.cos(m.head) * 1.7, m.pz + Math.sin(m.head) * 1.7) ? 0 : 1, 4, dt)) * m.side * smooth(1.5, 7, m.v) * (1 - smooth(16, 30, m.v) * 0.4), tx = tp.x + (tp.dz || 0) * side, tz = tp.z - (tp.dx || 0) * side, dx = tx - m.px, dz = tz - m.pz, d = Math.hypot(dx, dz), al = d > 0.3 ? ang(Math.atan2(dx, dz) - m.head) : 0;
    let room = aheadS - m.s - gap, want = room > 0 || m.v > 0.3 ? Math.max(0, av + room * 1.15) : 0; if (room < 0.25 && av < 0.4) want = 0;  if (Math.abs(al) > 0.5) want = Math.min(want, 7.5 - Math.min(3.8, Math.abs(al) * 2)); at(m.s + m.v * 0.8 + 3, T1); if (T1.dx !== undefined && !T1.end) { const c = Math.abs(ang(Math.atan2(T1.dx, T1.dz) - m.head)); want = Math.min(want, 6 + 6 * smooth(12, 45, room) + 34 * Math.pow(Math.max(0, 1 - c / 1.4), 1.6)); }
    m.stall = room > 7 && m.v < 1.2 && m.s > 0 ? (m.stall || 0) + dt : 0; if (m.stall > 0.9) { m.rail = 2; m.rails = (m.rails || 0) + 1; m.stall = 0; } m.rail = Math.max(0, (m.rail || 0) - dt); // held up: glide back onto the leader's own line, which is always clear
    if (!m.rail) for (const o of M) if (o !== m) { const ox = o.px - m.px, oz = o.pz - m.pz, fz = ox * Math.sin(m.head) + oz * Math.cos(m.head), fx = ox * Math.cos(m.head) - oz * Math.sin(m.head); if ((o.me || o.no < m.no) && fz > 0 && fz < 2.4 + m.v * 0.3 && Math.abs(fx) < 0.75 && Math.abs(ang(o.head - m.head)) < 2) want = Math.min(want, Math.max(0, (o.me ? Math.abs(lead.v) : o.v) + (fz - 2.3) * 1.5)); if (Math.hypot(ox, oz) < 1.15 && (o.me || o.no < m.no)) { const s = fx > 0 ? -1 : 1; const ex = Math.cos(m.head) * s * dt * 1.4, ez = -Math.sin(m.head) * s * dt * 1.4; if (!solid(m.px + ex, m.pz + ez)) { m.px += ex; m.pz += ez; } } }
    const v0 = m.v, up = m.spec.acc * 0.95 * (room > 25 ? 1.6 : 1), dv = clamp((want - m.v) * 4, -13, up); m.v = Math.max(0, m.v + dv * dt); if (m.v < 0.08 && want < 0.1) m.v = 0; m.acc = damp(m.acc, clamp((m.v - v0) / dt / 10, -1.1, 1.1), 6, dt);
    const rate = clamp(2 * m.v * Math.sin(clamp(al, -1.5, 1.5)) / Math.max(1.6, Math.min(d, look)), -m.v / 1.9, m.v / 1.9), lim = 11 / Math.max(m.v, 1), r = clamp(rate, -lim, lim); m.rate = damp(m.rate || 0, r, 10, dt); m.head += m.rate * dt; m.px += Math.sin(m.head) * m.v * dt; m.pz += Math.cos(m.head) * m.v * dt; if (m.rail) { m.s = Math.min(tLen, m.s + m.v * dt * 0.9); at(m.s, T1); const k = 1 - Math.exp(-dt * 4); m.px += (T1.x - m.px) * k; m.pz += (T1.z - m.pz) * k; if (!T1.end) m.head += ang(Math.atan2(T1.dx, T1.dz) - m.head) * k; } else for (let i = 0; i < 12 && solid(m.px, m.pz) && m.s > 0; i++) { at(m.s, T1); const ex = T1.x - m.px, ez = T1.z - m.pz, el = Math.hypot(ex, ez) || 1; m.px += ex / el * Math.min(el, 0.12); m.pz += ez / el * Math.min(el, 0.12); }
    m.foot = damp(m.foot, m.v < 0.35 ? 1 : 0, 7, dt); m.lean = damp(m.lean, clamp(Math.atan(m.v * m.rate / 9.8), -0.8, 0.8) + m.foot * (m.spec.tall ? 0.15 : 0.06), 8, dt); m.steer = damp(m.steer, clamp(m.rate / Math.max(m.v, 0.8) * 1.2, -0.45, 0.45), 9, dt); m.stand = 0;
    at(m.s, T1); const tp0 = m.v > 3 && T1.p > 0.25 ? clamp(T1.p, 0, 1.1) * 0.92 : m.v > 3 && T1.p < -0.25 ? 0 : 0; m.p = damp(m.p, tp0, tp0 ? 4.5 : 7, dt); if (Math.abs(m.p) < 0.004) m.p = 0; if (T1.pose !== undefined && m.v > 2.5 && T1.pose !== m.pose && m.rider.settled) { m.pose = T1.pose; m.rider.setPose(m.pose); } else if (m.v < 1.2 && m.pose && m.rider.settled) { m.pose = 0; m.rider.setPose(0); }
    m.wr += m.v / B.Rr * dt; m.wf += (m.p > 0.1 ? m.v * 0.9 : m.v) / B.Rf * dt; const gears = [0.18, 0.32, 0.48, 0.66, 0.84, 1.05], q = m.v / m.spec.top, gi = Math.max(0, gears.findIndex(g => q < g)), rt = 0.12 + 0.75 * clamp(q / gears[gi], 0, 1) * (m.acc > 0.05 ? 1 : 0.75); m.rpm = damp(m.rpm, rt, 7, dt); placeBike(m, dt);
    m.skip = !m.skip; const far = Math.hypot(m.px - cam.x, m.pz - cam.z) > 38; m.ut = (m.ut || 0) + dt; if (!far || m.skip) { m.rider.update(m.ut, B, { pitch: m.p, lean: m.lean, acc: m.acc, foot: m.foot, ground: B.chassis.position.y, speed: m.v, wave: 0 }); m.ut = 0; }
  }
  const cam = V(0, 0, 0);
  function sound(cp, right) { // the nearest few engines are heard around the player
    cam.copy(cp); const L = M.filter(m => !m.me && m.run).map(m => ({ m, d: Math.hypot(m.px - cp.x, m.pz - cp.z) })).sort((p, q) => p.d - q.d).slice(0, 5); audio.crew(L.length); L.forEach(({ m, d }, i) => audio.crewSet(i, m.bike.id, m.spec.idle + (m.spec.redline - m.spec.idle) * m.rpm, clamp(m.acc + 0.15, 0, 1), 1 / (1 + (d / 6) ** 2), clamp(((m.px - cp.x) * right.x + (m.pz - cp.z) * right.z) / Math.max(4, d), -0.8, 0.8)));
  }
  return {
    setup, clear, step, record, sound, get state() { return state; }, get lead() { return lead; }, get M() { return M; }, get trail() { return trail; }, get groups() { return groups; },
    go() { if (state !== 'mingle') return; state = 'muster'; for (const m of M) { m.bike.boxes?.set(false); m.phase = 'walk'; m.t = 0; m.shift = false; m.view = null; m.delay = m.me ? 0 : rnd(0.05, 0.5); const s = m.slot, path = [[s.x + 0.85, s.z + 2.0], [s.x + 0.66, s.z - 0.1]], L = Math.hypot(path[0][0] - m.x, path[0][1] - m.z); m.way = path; m.pace = clamp(L / 3.7, 1.6, 3.4); m.lift = 0; m.run = 0; m.on = 0; } },
    skip() { if (state !== 'muster') return; for (const m of M) { if (m.phase === 'ride') continue; const r = m.rider; r.wear(true); r.group.position.set(0, 0, 0); r.group.rotation.set(0, 0, 0); m.bike.chassis.add(r.group); r.setPose(0, true); m.on = 1; m.phase = 'start'; m.t = 0; m.wait = m.me ? 0.05 : rnd(0.05, 0.5); } },
    regroup(x, z, head) { // everyone lined up behind the leader
      trail = []; tLen = 0; const n = M.length * 3.4 + 4; for (let s = n; s >= 0; s -= 0.5) add({ x: x - Math.sin(head) * s, z: z - Math.cos(head) * s, p: 0, pose: 0 }); let prev = null, s = tLen; for (const m of M.filter(q => !q.me).sort((p, q) => (p.no || 0) - (q.no || 0))) { s -= 3.2; at(s, T1); Object.assign(m, { px: T1.x, pz: T1.z, head, v: 0, s, ahead: prev, lean: 0.06, stand: 0, steer: 0, p: 0, rate: 0, run: 1, phase: 'ride', rpm: 0.12, on: 1 }); if (m.rider.group.parent !== m.bike.chassis) { m.rider.wear(true); m.rider.group.position.set(0, 0, 0); m.rider.group.rotation.set(0, 0, 0); m.bike.chassis.add(m.rider.group); } m.rider.setPose(0, true); m.pose = 0; prev = m; placeBike(m, 0); } lead.phase = 'ride'; state = 'ride'; },
  };
}
