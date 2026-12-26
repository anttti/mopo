// Game controller input (Gamepad API). Everything analog stays analog: triggers, steering and the nose-up / tail-up stick.
import { clamp } from './geo.js';
const NAMES = {
  xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', view: 'View', menu: 'Menu' },
  ps: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', view: 'Create', menu: 'Options' },
  nin: { a: 'B', b: 'A', x: 'Y', y: 'X', lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', view: '−', menu: '+' },
};
const BTN = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'view', 'menu', 'l3', 'r3', 'up', 'down', 'left', 'right'], ARROW = { up: '↑', down: '↓', left: '←', right: '→' };
// Tricks on the directional pad: alone, with the left shoulder button held, with the right one held
export const DPAD = { '': { up: 'pegs', left: 'nohands', right: 'super', down: 'lay' }, lb: { up: 'hand', left: 'surf', right: 'high', down: 'back' }, rb: { up: 'tank', left: 'swan', down: 'side', right: 'wave' } };

// ease off the middle of a stick: nothing inside the dead zone, then fine control, then full at the edge
const curve = (v, dead, pow) => { const m = clamp((Math.abs(v) - dead) / (0.96 - dead), 0, 1); return Math.sign(v) * Math.pow(m, pow); };
const trig = v => clamp((v - 0.04) / 0.92, 0, 1);

export function makePad() {
  const P = { on: false, steer: 0, tilt: 0, gas: 0, brake: 0, mx: 0, my: 0, rx: 0, ry: 0, held: {}, hit: {}, used: false, kind: 'xbox', name: '', time: {} };
  let was = {}, idx = -1, rested = {};
  const list = () => { try { return [...(navigator.getGamepads?.() || [])].filter(g => g && g.connected !== false); } catch { return []; } }; // throws where a page is not allowed to use controllers
  const active = g => g.buttons.some(b => b.pressed || b.value > 0.3) || g.axes.slice(0, 2).some(a => Math.abs(a) > 0.5);
  // Browsers that know the controller give one standard layout. For the rest: triggers and directional pad often arrive as axes.
  function read(g) {
    const b = {}, v = i => { const q = g.buttons[i]; return q ? typeof q === 'number' ? q : Math.max(q.value, q.pressed && !q.value ? 1 : 0) : 0; }, a = i => g.axes[i] || 0; BTN.forEach((n, i) => b[n] = v(i));
    let rx = a(2), ry = a(3);
    if (g.mapping !== 'standard') {
      const ax = i => { if (Math.abs(a(i)) > 0.02) rested[i] = true; return rested[i] ? (a(i) + 1) / 2 : 0; }; // these rest at -1, but read 0 until first touched
      if (g.axes.length === 8) { rx = a(3); ry = a(4); b.lt = ax(2); b.rt = ax(5); b.left = a(6) < -0.5 ? 1 : 0; b.right = a(6) > 0.5 ? 1 : 0; b.up = a(7) < -0.5 ? 1 : 0; b.down = a(7) > 0.5 ? 1 : 0; b.view = v(6); b.menu = v(7); b.l3 = v(9); b.r3 = v(10); }
      else if (g.axes.length >= 10) { const h = a(9), k = h > 1.05 || h === 0 ? -1 : Math.round((h + 1) * 3.5); b.up = +[7, 0, 1].includes(k); b.right = +[1, 2, 3].includes(k); b.down = +[3, 4, 5].includes(k); b.left = +[5, 6, 7].includes(k); ry = a(5); b.lt = Math.max(b.lt, ax(3)); b.rt = Math.max(b.rt, ax(4)); if (P.kind === 'ps') { b.x = v(0); b.a = v(1); b.b = v(2); } }
    }
    return { b, lx: a(0), ly: a(1), rx, ry };
  }
  P.poll = dt => {
    const L = list(); P.hit = {}; P.used = false; let g = L.find(q => q.index === idx); const other = L.find(q => q.index !== idx && active(q)); if (other && !(g && active(g))) { g = other; idx = g.index; was = {}; rested = {}; }
    P.on = !!g; if (!g) { idx = -1; was = {}; P.steer = P.tilt = P.gas = P.brake = P.mx = P.my = P.rx = P.ry = 0; P.held = {}; P.time = {}; return P; }
    P.dev = g; if (g.id !== P.name) { P.name = g.id; P.kind = /054c|sony|playstation|dualsense|dualshock|ps[345]/i.test(g.id) || /^wireless controller/i.test(g.id) ? 'ps' : /057e|nintendo|joy-?con|switch/i.test(g.id) ? 'nin' : 'xbox'; }
    const r = read(g), h = {}; for (const n of BTN) { h[n] = r.b[n] > (was[n] ? 0.35 : 0.5); if (h[n] && !was[n]) P.hit[n] = true; P.time[n] = h[n] ? (P.time[n] || 0) + dt : 0; } was = h; P.held = h;
    P.gas = trig(r.b.rt); P.brake = trig(r.b.lt); P.steer = -curve(r.lx, 0.1, 1.45);
    const look = Math.abs(r.rx) > Math.abs(r.ry); P.tilt = look && Math.abs(r.ry) < 0.35 ? 0 : curve(r.ry, 0.16, 1.15); // pull back: nose up, push away: tail up
    P.lookX = look ? curve(r.rx, 0.3, 1.3) : 0; P.mx = curve(r.lx, 0.15, 1.2); P.my = curve(r.ly, 0.15, 1.2); P.rx = curve(r.rx, 0.14, 1.5); P.ry = curve(r.ry, 0.14, 1.5);
    P.used = Object.keys(P.hit).length > 0 || P.gas > 0.2 || P.brake > 0.2 || Math.max(Math.abs(r.lx), Math.abs(r.ly), Math.abs(r.rx), Math.abs(r.ry)) > 0.45; return P;
  };
  P.label = n => NAMES[P.kind][n] || ARROW[n] || n;
  P.bank = () => P.held.lb ? 'lb' : P.held.rb ? 'rb' : '';
  P.keyOf = id => { for (const s in DPAD) for (const d in DPAD[s]) if (DPAD[s][d] === id) return (s ? P.label(s) + ' ' : '') + ARROW[d]; return ''; };
  let quiet = 0; P.rumble = (strong, weak, ms) => { const t = performance.now(), m = P.dev?.vibrationActuator; if (!P.on || !m?.playEffect || t < quiet && strong < 0.5) return; quiet = t + ms * 0.7; try { m.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) })?.catch?.(() => {}); } catch { /* no motors */ } };
  return P;
}
