// Tyre smoke, skid marks and sparks.
import * as THREE from 'three';
import { V, clamp, lerp } from './geo.js';
import { canvas, noise, rnd, rr } from './textures.js';
import { SUN, height } from './world.js';

export function makeSmoke(max = 900) {
  const n = 256, A = noise(n, 4, 6, 0.55), B = noise(n, 6, 5, 0.6), img = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; img[i * 4] = A[i] * 255; img[i * 4 + 1] = B[i] * 255; img[i * 4 + 2] = 0; img[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(img, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position);
  const P = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage), D = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', P); g.setAttribute('aD', D); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: t }, uSun: { value: SUN }, uC: { value: new THREE.Color(1, 1, 1) }, uTime: { value: 0 }, uDepth: { value: null }, uSoft: { value: 0 }, uBd: { value: 5 }, uRes: { value: new THREE.Vector2(1, 1) }, uNF: { value: new THREE.Vector2(0.08, 1200) } },
    vertexShader: /* glsl */`attribute vec4 aP,aD; varying vec2 vU; varying vec4 vD; varying vec3 vW; varying float vZ,vR,vG; varying vec3 vRight,vUp,vFwd;
      void main(){float c=cos(aD.x),s=sin(aD.x);vec2 p=position.xy;vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),U=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
       vW=aP.xyz+(R*p.x+U*p.y)*aP.w;vG=aD.w;vRight=R;vUp=U;vFwd=cross(R,U);vR=aP.w;vec4 v=viewMatrix*vec4(vW,1.);vZ=-v.z;gl_Position=projectionMatrix*v;vU=p;vD=vec4(c,s,aD.y,aD.z);}`,
    fragmentShader: /* glsl */`uniform sampler2D uDepth; uniform float uSoft,uBd; uniform vec2 uRes,uNF; uniform sampler2D uT; uniform vec3 uSun,uC; uniform float uTime; varying vec2 vU; varying vec4 vD; varying vec3 vW; varying float vZ,vR,vG; varying vec3 vRight,vUp,vFwd;
      float dens(vec2 u){vec2 r=vec2(u.x*vD.x-u.y*vD.y,u.x*vD.y+u.y*vD.x);float a=texture2D(uT,r*.20+vD.w*vec2(.71,.37)+.5).r,b=texture2D(uT,r*.47-vD.w*vec2(.33,.91)+uTime*.015).g;float n=a*.65+b*.35;float d=1.-dot(u,u);return clamp(d*1.15+(n-.53)*3.6*(.35+.65*(1.-d*.6))-.12,0.,1.)*smoothstep(0.,.45,d);}
      void main(){float r2=dot(vU,vU);if(r2>1.)discard;float d=dens(vU);if(d<.01)discard;
       float e=.13;float gx=dens(vU+vec2(e,0.))-d,gy=dens(vU+vec2(0.,e))-d;
       vec3 nl=normalize(vec3(vU*.75-vec2(gx,gy)*2.1,sqrt(max(0.,1.-r2))*.8+.12));vec3 N=normalize(vRight*nl.x+vUp*nl.y+vFwd*nl.z);
       float l=dot(N,uSun)*.5+.5;l*=l;vec3 V=normalize(vW-cameraPosition);float fw=pow(max(dot(V,uSun),0.),6.);
       float core=smoothstep(.15,.9,d)*(1.-.45*smoothstep(0.,2.6,vW.y-vG));float occ=1.-.62*core*(1.-l*.55);vec3 amb=mix(vec3(.24,.225,.22),vec3(.42,.47,.55),N.y*.5+.5);vec3 c=uC*(amb+vec3(1.0,.83,.63)*l*1.1)*occ;c+=uC*vec3(.9,.66,.42)*fw*(1.-d*.8)*.55;
       float a=smoothstep(0.,.75,d)*vD.z;a*=smoothstep(0.,min(.34,vR*.5),vW.y-vG+.03)*smoothstep(.5,3.2,vZ)*mix(.07,1.,smoothstep(uBd-1.1,uBd+1.3,vZ));
       if(uSoft>.5){float z=texture2D(uDepth,gl_FragCoord.xy/uRes).r;float sz=uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));a*=smoothstep(0.,min(.55,vR*.7),sz-vZ+nl.z*vR*.25);}
       if(a<.004)discard; gl_FragColor=vec4(c,a);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; const L = []; let time = 0;
  return { mesh, get count() { return L.length; }, clear() { L.length = 0; g.instanceCount = 0; }, color(c) { m.uniforms.uC.value.set(c); },
    emit(p, v, o = {}) { if (L.length >= max) L.splice(0, 8); const s = o.spread ?? 0.5; L.push({ x: p.x + rr(-0.06, 0.06), y: p.y + rr(0.0, 0.1), z: p.z + rr(-0.06, 0.06), vx: v.x + rr(-s, s), vy: v.y + rr(0, s * 0.8), vz: v.z + rr(-s, s), r: o.r ?? 0.13, gr: rr(0.75, 1.3) * (o.grow ?? 1), t: 0, life: rr(0.75, 1.3) * (o.life ?? 3.2), a: (o.a ?? 0.5) * rr(0.75, 1.1), rot: rnd() * 6.28, w: rr(-0.7, 0.7), s: rnd() * 40 }); },
    update(dt, cam) { time += dt; m.uniforms.uTime.value = time;
      for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; p.t += dt; if (p.t > p.life) { L[i] = L[L.length - 1]; L.pop(); continue; } const k = Math.exp(-dt * 1.75), u = p.t / p.life, c = Math.sin(p.x * 1.3 + p.s + time * 0.6) * 0.5, d = Math.cos(p.z * 1.1 - p.s + time * 0.5) * 0.5;
        p.vx = p.vx * k + (0.42 + d) * dt * 0.9; p.vz = p.vz * k + (-0.26 + c) * dt * 0.9; p.vy = p.vy * Math.exp(-dt * 1.4) + dt * (0.34 - u * 0.2); p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.g = height(p.x, p.z); const gr = p.g + p.r * 0.28; if (p.y < gr) { p.y = gr; p.vy = Math.max(0, p.vy); } p.r += dt * p.gr * (0.95 * Math.exp(-p.t * 0.7) + 0.16); p.rot += p.w * dt * Math.exp(-p.t * 0.4);
        p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2; }
      L.sort((a, b) => b.d - a.d); const N = L.length; for (let i = 0; i < N; i++) { const p = L[i], u = p.t / p.life; P.array.set([p.x, p.y, p.z, p.r], i * 4); D.array.set([p.rot, p.a * Math.min(1, p.t * 14) * Math.pow(1 - u, 1.5), p.s, p.g], i * 4); } g.instanceCount = N; P.needsUpdate = D.needsUpdate = true; } };
}

// Clods, grit and water thrown up by the tyres
export function makeClods(max = 900) {
  const g = new THREE.IcosahedronGeometry(1, 0), m = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), mesh = new THREE.InstancedMesh(g, m, max), L = [], M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = V(0, 0, 0), s = V(1, 1, 1), hide = new THREE.Matrix4().makeScale(0, 0, 0), C = new THREE.Color(); mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.setColorAt(0, C); mesh.count = 0; let owe = 0;
  const SOIL = [0x5a3b24, 0x6b4a2e, 0x46301f, 0x7a5a3c].map(c => new THREE.Color(c)), WET = new THREE.Color(0xb9cdd6);
  const add = (x, y, z, vx, vy, vz, r, water) => { if (L.length >= max) L.splice(0, 24); L.push({ x, y, z, vx, vy, vz, r, t: 0, life: water ? 0.9 : rr(1.4, 3.2), a: rnd() * 6, b: rnd() * 6, w: rr(-14, 14), rest: false, water, c: water ? WET : SOIL[rnd() * 4 | 0], sx: rr(0.7, 1.4), sy: rr(0.45, 0.9) }); };
  return { mesh, clear() { L.length = 0; mesh.count = 0; }, get count() { return L.length; },
    // from the rear tyre: yaw = where the bike points, head = where it goes
    roost(x, y, z, yaw, head, v, k, dt, rate = 1, steer = 0, water = false) { owe += k * dt * 620 * rate; const n = Math.floor(owe); owe -= n; for (let i = 0; i < n; i++) { const pw = (2.6 + 6.6 * k) * rr(0.35, 1.15), up = (1.8 + 4.9 * k) * rr(0.25, 1.15), a = yaw + rr(-0.22, 0.22) - steer * 0.35, big = rnd(); add(x + rr(-0.05, 0.05), y + 0.05, z + rr(-0.05, 0.05), Math.sin(head) * v * 0.45 - Math.sin(a) * pw, up, Math.cos(head) * v * 0.45 - Math.cos(a) * pw, water ? rr(0.008, 0.024) : big > 0.9 ? rr(0.034, 0.065) : big > 0.5 ? rr(0.017, 0.034) : rr(0.007, 0.016), water); } },
    burst(x, y, z, v, head, n, water) { for (let i = 0; i < n; i++) { const a = rnd() * 6.283, p2 = rr(0.6, 3.4); add(x + Math.sin(a) * 0.15, y + 0.04, z + Math.cos(a) * 0.15, Math.sin(a) * p2 + Math.sin(head) * v * 0.4, rr(1.0, water ? 5.5 : 3.6), Math.cos(a) * p2 + Math.cos(head) * v * 0.4, water ? rr(0.01, 0.03) : rr(0.007, 0.032), water); } },
    update(dt, cam) { for (let i = L.length - 1; i >= 0; i--) { const c = L[i]; c.t += dt; if (c.t > c.life) { L[i] = L[L.length - 1]; L.pop(); continue; } if (c.rest) continue; c.vy -= 11.5 * dt; const k = Math.exp(-dt * (c.r < 0.014 ? 1.5 : 0.35)); c.vx *= k; c.vz *= k; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.a += c.w * dt; c.b += c.w * 0.7 * dt; if (c.vy < 0) { const h = height(c.x, c.z); if (c.y < h + c.r * 0.4) { c.y = h + c.r * 0.3; if (c.water) { c.t = c.life; continue; } if (c.vy < -2.2 && c.r > 0.012) { c.vy *= -0.28; c.vx *= 0.45; c.vz *= 0.45; c.w *= 0.5; } else c.rest = true; } } }
      const n = L.length; for (let i = 0; i < n; i++) { const c = L[i], f = Math.min(1, (c.life - c.t) * 4) * c.r * clamp(Math.hypot(c.x - cam.x, c.y - cam.y, c.z - cam.z) * 0.55 - 0.45, 0, 1); M4.compose(p.set(c.x, c.y, c.z), q.setFromEuler(e.set(c.a, c.b, 0)), s.set(f * c.sx, f * c.sy, f)); mesh.setMatrixAt(i, M4); mesh.setColorAt(i, c.c); } mesh.count = n; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; void hide; } };
}

export function makeSkids(max = 3600) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(max * 12), c = new Float32Array(max * 16), uv = new Float32Array(max * 8), ix = new Uint32Array(max * 6); for (let i = 0; i < max; i++) { ix.set([0, 1, 2, 1, 3, 2].map(k => k + i * 4), i * 6); for (let k = 0; k < 4; k++) { c.set([0.012, 0.012, 0.013, 0], (i * 4 + k) * 4); } }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(c, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  const t = new THREE.CanvasTexture(canvas(64, 128, q => { const im = q.createImageData(64, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const e = Math.min(1, Math.min(x, 63 - x) / 9), v = (0.62 + rnd() * 0.38) * e * (0.85 + 0.15 * Math.cos(x / 64 * 25)); im.data.set([255, 255, 255, v * 255], (y * 64 + x) * 4); } q.putImageData(im, 0, 0); })); t.wrapT = THREE.RepeatWrapping;
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, fog: true })); mesh.frustumCulled = false; mesh.renderOrder = 1; let head = 0; const last = [null, null];
  return { mesh, clear() { c.fill(0); g.attributes.color.needsUpdate = true; last[0] = last[1] = null; },
    mark(w, x, y, z, wid, a) { // w: which wheel
      const l = last[w]; if (a < 0.02) { last[w] = null; return; } if (!l) { last[w] = { x, y, z, a, L: null, v: 0 }; return; } const dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz); if (d < 0.07) return; if (d > 2.5) { last[w] = null; return; } const nx = dz / d * wid / 2, nz = -dx / d * wid / 2, A = l.L || [l.x - nx, l.y + 0.006, l.z - nz, l.x + nx, l.y + 0.006, l.z + nz], B = [x - nx, y + 0.006, z - nz, x + nx, y + 0.006, z + nz], v = l.v + d * 0.8;
      p.set([...A, ...B], head * 12); uv.set([0, l.v, 1, l.v, 0, v, 1, v], head * 8); for (let k = 0; k < 4; k++) c[(head * 4 + k) * 4 + 3] = k < 2 ? l.a : a; for (const [n, s] of [['position', 12], ['uv', 8], ['color', 16]]) { const at = g.attributes[n]; at.addUpdateRange(head * s, s); at.needsUpdate = true; } head = (head + 1) % max; last[w] = { x, y, z, a, L: B, v }; } };
}

export function makeSparks(max = 260) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(max * 6), c = new Float32Array(max * 6), L = []; g.setAttribute('position', new THREE.BufferAttribute(p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(c, 3).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); mesh.frustumCulled = false; mesh.renderOrder = 6;
  return { mesh, emit(o, v, n) { for (let i = 0; i < n && L.length < max; i++) L.push({ p: o.clone(), v: V(v.x + rr(-1.8, 1.8), v.y + rr(0.2, 2.6), v.z + rr(-1.8, 1.8)), t: 0, l: rr(0.15, 0.6) }); },
    update(dt) { for (let i = L.length - 1; i >= 0; i--) { const s = L[i]; s.t += dt; if (s.t > s.l) { L[i] = L[L.length - 1]; L.pop(); continue; } s.v.y -= 9 * dt; s.p.addScaledVector(s.v, dt); if (s.p.y < 0.01) { s.p.y = 0.01; s.v.y *= -0.45; } } L.forEach((s, i) => { p.set([s.p.x, s.p.y, s.p.z, s.p.x - s.v.x * 0.022, s.p.y - s.v.y * 0.022, s.p.z - s.v.z * 0.022], i * 6); const k = 1 - s.t / s.l; c.set([9 * k, 5 * k * k, 1.8 * k * k, 4 * k, 1.5 * k * k, 0.2], i * 6); }); g.setDrawRange(0, L.length * 2); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; } };
}
