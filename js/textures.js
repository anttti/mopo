// Procedural textures and the shared material library.
import * as THREE from 'three';
let seed = 7; export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const rr = (a, b) => a + (b - a) * rnd();

export function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
export function tex(c, { srgb = true, rep, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(...rep); t.anisotropy = aniso; return t;
}
// Tileable value noise, several octaves
export function noise(n, base = 4, oct = 5, gain = 0.5) {
  const out = new Float32Array(n * n); let amp = 1, tot = 0;
  for (let o = 0, f = base; o < oct; o++, f *= 2, amp *= gain) {
    const g = new Float32Array(f * f).map(rnd); tot += amp;
    for (let y = 0; y < n; y++) { const v = y / n * f, y0 = v | 0, a = v - y0, ty = a * a * (3 - 2 * a), y1 = (y0 + 1) % f;
      for (let x = 0; x < n; x++) { const u = x / n * f, x0 = u | 0, b = u - x0, tx = b * b * (3 - 2 * b), x1 = (x0 + 1) % f;
        const p = g[y0 * f + x0], q = g[y0 * f + x1], r = g[y1 * f + x0], s = g[y1 * f + x1];
        out[y * n + x] += amp * (p + (q - p) * tx + (r - p) * ty + (p - q - r + s) * tx * ty); } }
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot; return out;
}
export function normalFrom(H, n, k = 2) {
  return canvas(n, n, c => { const im = c.createImageData(n, n), d = im.data;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = (H[y * n + (x + 1) % n] - H[y * n + (x + n - 1) % n]) * k, dy = (H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x]) * k, l = 1 / Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
      d[i] = 127.5 - dx * l * 127.5; d[i + 1] = 127.5 + dy * l * 127.5; d[i + 2] = 127.5 + l * 127.5; d[i + 3] = 255; }
    c.putImageData(im, 0, 0); });
}
export function gray(H, n, a = 0, b = 255) { return canvas(n, n, c => { const im = c.createImageData(n, n); for (let i = 0; i < n * n; i++) { const v = a + (b - a) * H[i]; im.data.set([v, v, v, 255], i * 4); } c.putImageData(im, 0, 0); }); }
export function heightFromCanvas(c) { const n = c.width, d = c.getContext('2d').getImageData(0, 0, n, n).data, H = new Float32Array(n * n); for (let i = 0; i < n * n; i++) H[i] = d[i * 4] / 255; return H; }

export function asphaltMaps(n = 1024) {
  const H = noise(n, 8, 4).map(v => v * 0.25), S = new Float32Array(n * n);
  for (let k = 0; k < n * n / 62; k++) { // aggregate stones
    const cx = rnd() * n, cy = rnd() * n, r = 1.6 + rnd() * rnd() * 5.5, h = 0.35 + rnd() * 0.5, t = rnd(), ax = rr(0.75, 1.3);
    for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) { const q = Math.hypot(x * ax, y / ax) / r; if (q < 1) { const i = (((cy | 0) + y + n) % n) * n + ((cx | 0) + x + n) % n, v = h * Math.min(1, (1 - q * q) * 1.7); if (v > H[i]) { H[i] = v; S[i] = t; } } }
  }
  const N = noise(n, 6, 4), col = canvas(n, n, c => { const im = c.createImageData(n, n), d = im.data; for (let i = 0; i < n * n; i++) { const v = 40 + H[i] * 44 + (S[i] - 0.4) * H[i] * 58 + (N[i] - 0.5) * 22; d[i * 4] = v * 1.02; d[i * 4 + 1] = v; d[i * 4 + 2] = v * 0.98; d[i * 4 + 3] = 255; } c.putImageData(im, 0, 0); });
  return { map: tex(col, { aniso: 16 }), normalMap: tex(normalFrom(H, n, 1.7), { srgb: false, aniso: 16 }), roughnessMap: tex(gray(H, n, 248, 178), { srgb: false }) };
}
function tread(style) {
  const n = 512, c = canvas(n, n, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); g.strokeStyle = g.fillStyle = '#000'; g.lineCap = 'round';
    const wrap = f => { for (const o of [-n, 0, n]) { g.save(); g.translate(o, 0); f(); g.restore(); } };
    if (style === 'block') { for (let i = 0; i < 4; i++) for (const s of [-1, 1]) wrap(() => { g.lineWidth = 15; g.beginPath(); g.moveTo(i * 128 + (s > 0 ? 64 : 0), 256); g.lineTo(i * 128 + 34 + (s > 0 ? 64 : 0), 256 + s * 62); g.lineTo(i * 128 + 20 + (s > 0 ? 64 : 0), 256 + s * 150); g.stroke(); }); g.lineWidth = 11; g.beginPath(); g.moveTo(0, 256); for (let x = 0; x <= n; x += 32) g.lineTo(x, 256 + (x / 32 % 2 ? 9 : -9)); g.stroke(); }
    else if (style === 'cruise') { g.lineWidth = 9; for (const y of [214, 298]) { g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= n; x += 16) g.lineTo(x, y + Math.sin(x / n * Math.PI * 8) * 7); g.stroke(); } g.lineWidth = 8; for (let i = 0; i < 8; i++) for (const s of [-1, 1]) wrap(() => { g.beginPath(); g.moveTo(i * 64, 256 + s * 62); g.lineTo(i * 64 + 26, 256 + s * 120); g.stroke(); }); }
    else { g.lineWidth = 9; for (let i = 0; i < 3; i++) for (const s of [-1, 1]) wrap(() => { const x = i * 171 + (s > 0 ? 85 : 0); g.beginPath(); g.moveTo(x, 256 + s * 10); g.quadraticCurveTo(x + 70, 256 + s * 50, x + 92, 256 + s * 128); g.stroke(); g.beginPath(); g.moveTo(x + 105, 256 + s * 58); g.lineTo(x + 126, 256 + s * 112); g.stroke(); }); } });
  const H = heightFromCanvas(c), N = noise(n, 32, 3); for (let i = 0; i < H.length; i++) H[i] = H[i] * 1.2 + N[i] * 0.2;
  return tex(normalFrom(H, n, 2.4), { srgb: false, rep: [9, 1] });
}
export function fabric(kind) {
  const n = 512, N = noise(n, 5, 5); let H;
  if (kind === 'leather') { H = new Float32Array(n * n); const pts = []; const g = 40; for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) pts.push([(x + rnd()) * n / g, (y + rnd()) * n / g]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const cx = x / n * g | 0, cy = y / n * g | 0; let a = 1e9, b = 1e9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = pts[((cy + j + g) % g) * g + (cx + i + g) % g]; let dx = Math.abs(p[0] - x), dy = Math.abs(p[1] - y); dx = Math.min(dx, n - dx); dy = Math.min(dy, n - dy); const q = Math.hypot(dx, dy); if (q < a) { b = a; a = q; } else if (q < b) b = q; } H[y * n + x] = Math.min(1, (b - a) / 5) * 0.4 + N[y * n + x] * 2.4; } }
  else { H = new Float32Array(n * n); const p = kind === 'denim' ? 4 : 8; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) H[y * n + x] = (kind === 'denim' ? 0.5 + 0.5 * Math.sin((x + y * 0.5) / p * 6.283) : 0.5 + 0.5 * Math.sin(x / p * 6.283) * Math.sin(y / p * 6.283)) * 0.35 + N[y * n + x] * 2.6; }
  return tex(normalFrom(H, n, 1.5), { srgb: false, rep: [3, 3] });
}
export function softDot(n = 128) { return tex(canvas(n, n, c => { const g = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(0.45, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, n, n); })); }

const std = o => new THREE.MeshStandardMaterial(o), phy = o => new THREE.MeshPhysicalMaterial(o);
export function library() {
  const brushed = canvas(256, 256, c => { c.fillStyle = '#999'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 1500; i++) { c.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},.07)`; c.fillRect(rnd() * 256, rnd() * 256, 40 + rnd() * 120, 1); } });
  const leather = fabric('leather'), g = noise(256, 16, 4), cast = tex(normalFrom(g, 256, 1.2), { srgb: false, rep: [6, 6] });
  const seatN = fabric('leather'); seatN.repeat.set(5, 5);
  const D = THREE.DoubleSide;
  return {
    chrome: std({ color: 0xe9ebee, metalness: 1, roughness: 0.06, side: D }),
    alu: std({ color: 0xb9bcc0, metalness: 1, roughness: 0.42, roughnessMap: tex(brushed, { srgb: false }), side: D }),
    cast: std({ color: 0x8f9194, metalness: 0.9, roughness: 0.52, normalMap: cast, side: D }),
    dark: std({ color: 0x1d1e20, metalness: 0.75, roughness: 0.42, normalMap: cast, normalScale: new THREE.Vector2(0.5, 0.5), side: D }),
    black: std({ color: 0x121314, metalness: 0, roughness: 0.55, side: D }),
    gloss: phy({ color: 0x08090a, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, side: D }),
    rubber: std({ color: 0x141414, roughness: 0.88, side: D }),
    tireBlock: std({ color: 0x191919, roughness: 0.9, normalMap: tread('block'), side: D }),
    tireCruise: std({ color: 0x191919, roughness: 0.86, normalMap: tread('cruise'), side: D }),
    tireSport: std({ color: 0x191919, roughness: 0.8, normalMap: tread('sport'), side: D }),
    tireKnob: std({ color: 0x1b1a19, roughness: 0.94, side: D }),
    white: std({ color: 0xe8e4da, roughness: 0.7, side: D }),
    seat: std({ color: 0x1a1817, roughness: 0.62, normalMap: seatN, side: D }),
    gold: std({ color: 0xc9983a, metalness: 1, roughness: 0.28, side: D }),
    copper: std({ color: 0xa97a55, metalness: 1, roughness: 0.3, side: D }),
    titan: std({ color: 0x9a8f88, metalness: 1, roughness: 0.3, side: D }),
    lens: phy({ color: 0xffffff, roughness: 0.03, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.28, side: D }),
    lamp: std({ color: 0xffffff, emissive: 0xfff1d6, emissiveIntensity: 2.6, roughness: 0.3 }),
    tail: std({ color: 0x7a0508, emissive: 0xff1a12, emissiveIntensity: 1.1, roughness: 0.2, side: D }),
    tailBig: phy({ color: 0x8a0a0c, emissive: 0xd01208, emissiveIntensity: 0.32, roughness: 0.12, clearcoat: 1, side: D }),
    amber: std({ color: 0xd8740e, emissive: 0xb04a00, emissiveIntensity: 0.25, roughness: 0.2 }),
    smokeGlass: phy({ color: 0x14181c, roughness: 0.03, clearcoat: 1, transparent: true, opacity: 0.5, side: D }),
    dial: std({ map: tex(canvas(256, 256, c => { c.fillStyle = '#0b0c0e'; c.fillRect(0, 0, 256, 256); c.translate(128, 128); c.strokeStyle = c.fillStyle = '#fff'; c.font = '700 22px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 0; i <= 24; i++) { const a = (-215 + i * 250 / 24) * Math.PI / 180; c.lineWidth = i % 3 ? 2 : 5; c.beginPath(); c.moveTo(Math.cos(a) * 116, Math.sin(a) * 116); c.lineTo(Math.cos(a) * (i % 3 ? 104 : 96), Math.sin(a) * (i % 3 ? 104 : 96)); c.stroke(); if (!(i % 3)) c.fillText(i / 3 * 2, Math.cos(a) * 78, Math.sin(a) * 78); } c.strokeStyle = '#e0301e'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 0); c.lineTo(-70, 44); c.stroke(); })), roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0.05 }),
    lining: std({ color: 0x3a3d42, roughness: 0.96, side: D }), carpet: std({ color: 0x24262a, roughness: 1, side: D }),
    gearRed: std({ color: 0xb3161b, roughness: 0.42, side: D }), gearYel: std({ color: 0xe6c414, roughness: 0.5, side: D }), gearGreen: std({ color: 0x1f7a45, roughness: 0.6, side: D }), gearBlue: std({ color: 0x1d58b8, roughness: 0.35, side: D }), gearOrange: std({ color: 0xe0610f, roughness: 0.8, side: D }), gearReflect: std({ color: 0xd9dee2, metalness: 0.6, roughness: 0.35, side: D }),
    gearBrown: std({ color: 0x5a3520, roughness: 0.55, normalMap: seatN, side: D }), gearBlack: std({ color: 0x1b1b1d, roughness: 0.7, normalMap: leather, side: D }),
    gearMap: std({ roughness: 0.75, side: D, map: tex(canvas(256, 256, c => { c.fillStyle = '#dfe6cf'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#a9cfe0'; c.beginPath(); c.ellipse(190, 70, 60, 34, 0.5, 0, 7); c.fill(); c.fillStyle = '#b9d3a0'; for (const q of [[50, 60, 40], [90, 200, 46], [210, 190, 34]]) { c.beginPath(); c.arc(...q, 0, 7); c.fill(); } for (const [w, k] of [[9, '#c4501c'], [5, '#f2c14b']]) { c.strokeStyle = k; c.lineWidth = w; c.beginPath(); c.moveTo(0, 140); c.bezierCurveTo(80, 60, 130, 220, 256, 120); c.moveTo(110, 0); c.bezierCurveTo(90, 90, 170, 130, 140, 256); c.stroke(); } })) }),
    leather, cast_n: cast,
  };
}
