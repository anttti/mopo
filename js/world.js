// The stunt lot (72 x 108 m of asphalt), its ramps and surroundings, the sky, and the garage.
import * as THREE from 'three';
import { V, Build, loft, sweep, rod, turn, rbox, ball, clamp, lerp, smooth, gridGeo } from './geo.js';
import { MIR, MIR_PARS, mirrorLight } from './mirror.js';
import { canvas, tex, noise, normalFrom, gray, asphaltMaps, heightFromCanvas, rnd, rr } from './textures.js';

export let HX = 35, HZ = 53; // half size of the place being ridden
const LOT = { hx: 35, hz: 53, height: lotHeight, solid: () => 0 };
let place = LOT;
export const ground = () => place; // extras such as trails and tree trunks, where a place has them
export function setPlace(p) { place = p || LOT; HX = place.hx; HZ = place.hz; }
export const height = (x, z) => place.height(x, z), solid = (x, z) => place.solid(x, z); // ground height; 1 inside a building, 2 inside something low such as a parked car
export const SUN = V(0.80, 0.43, 0.34).normalize();
// Haze takes the colour of the sky behind it: warm towards the sun, blue away from it
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogP;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogP=mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying vec3 vFogP;\n#ifdef FOG_EXP2\n uniform float fogDensity;\n#else\n uniform float fogNear; uniform float fogFar;\n#endif\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
#ifdef FOG_EXP2
 float fogD=length(vFogP); vec3 fogW=(vec4(vFogP/fogD,0.)*viewMatrix).xyz; float fogS=pow(max(dot(fogW,vec3(${SUN.toArray().map(v => v.toFixed(4)).join()})),0.),4.);
 float fogFactor=1.-exp(-fogD*fogDensity*(1.+fogS*1.5)); gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(fogColor,vec3(1.15,.80,.48),fogS),fogFactor);
#else
 float fogFactor=smoothstep(fogNear,fogFar,-vFogP.z); gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fogFactor);
#endif
#endif`;

// ---- ramps: height profile along local z in [0,L]
const RAMPS = [
  { x: -17, z: -4, yaw: 0, L: 5.98, B: 2.2, W: 3.4, H: 1.05, t: 'kick' }, { x: -17, z: 11.5, yaw: Math.PI, L: 7.4, W: 4.2, H: 1.0, t: 'land' },
  { x: 16, z: 6, yaw: 0, L: 11, W: 4.6, H: 1.35, t: 'table' },
  { x: 19, z: -26, yaw: Math.PI, L: 4.2, B: 1.5, W: 2.8, H: 0.62, t: 'kick' }, { x: -4, z: 33, yaw: Math.PI / 2, L: 4.2, B: 1.5, W: 2.8, H: 0.62, t: 'kick' },
  { x: -21, z: -34, yaw: Math.PI / 2, L: 8.06, B: 3.2, W: 4, H: 1.75, t: 'kick' },
  { x: 6, z: -43, yaw: Math.PI / 2, L: 13.5, W: 3.6, H: 0.3, t: 'roll' },
].map(r => ({ ...r, c: Math.cos(r.yaw), s: Math.sin(r.yaw) }));
const prof = (r, u) => { // u in metres from the entry edge
  const { L, H, t } = r; if (u <= 0 || u >= L) return 0;
  if (t === 'kick') { const b = L - r.B; return u < b ? H * (0.35 * u / b + 0.65 * (u / b) ** 2) : H * (1 - (u - b) / (L - b)); }
  if (t === 'land') { const b = L * 0.7; return u < b ? H * 2 * smooth(0, 1, u / b * 0.5) : H * (1 - (u - b) / (L - b)); }
  if (t === 'table') { const a = L * 0.33, b = L * 0.62; return u < a ? H * smooth(0, 1, u / a) : u < b ? H : H * (1 - smooth(0, 1, (u - b) / (L - b))); }
  return H * Math.sin(u / L * Math.PI * 4) ** 2;
};
// The low rollers have bevelled edges so they can be crossed from any side
const edge = (r, x) => r.t === 'roll' ? smooth(0, 0.8, r.W / 2 - Math.abs(x)) : 1;
function lotHeight(x, z) {
  let h = 0; for (const r of RAMPS) { const dx = x - r.x, dz = z - r.z, lx = dx * r.c - dz * r.s, lz = dx * r.s + dz * r.c; if (Math.abs(lx) < r.W / 2 && lz > 0 && lz < r.L) h = Math.max(h, prof(r, lz) * edge(r, lx)); }
  return h;
}

export function skyDome() {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uS: { value: SUN } }, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: /* glsl */`varying vec3 d;uniform vec3 uS;
    float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=p*2.03+vec2(17.3,9.1);a*=.5;}return s;}
    void main(){vec3 r=normalize(d);float y=max(r.y,0.),c=max(dot(r,uS),0.);
     vec3 hz=mix(vec3(.60,.72,.88),vec3(1.25,.86,.52),pow(c,2.5));
     vec3 sky=mix(hz,vec3(.22,.45,.86),smoothstep(0.,.26,y));sky=mix(sky,vec3(.045,.16,.50),smoothstep(.12,.85,y));
     sky+=vec3(1.,.56,.22)*pow(c,7.)*.55*(1.-y*.5)+vec3(1.,.80,.5)*pow(c,60.)*1.1;
     vec2 q=r.xz/(r.y+.16);vec2 wp=vec2(fb(q*1.1+9.),fb(q*1.1+31.))-.5;vec2 cq=q*.62+wp*.75;float f=fb(cq+3.),g=fb(cq+3.+uS.xz*.16);
     float cl=smoothstep(.505,.66,f)*smoothstep(.02,.13,r.y),th=smoothstep(.52,.80,f);
     float lit=clamp(.55+(f-g)*4.6,0.,1.);vec3 cc=mix(mix(vec3(.50,.55,.68),vec3(.30,.34,.45),th),vec3(1.55,1.34,1.08),lit*(1.-th*.35));cc+=vec3(1.4,.8,.36)*pow(c,6.)*(1.-th*.7)*1.1;
     float ci=smoothstep(.50,.85,fb(q*vec2(.35,1.9)+wp*.5+40.))*.42*smoothstep(.06,.35,r.y);sky=mix(sky,vec3(1.1,1.0,.92)+vec3(.8,.4,.1)*pow(c,5.),ci);sky=mix(sky,mix(cc,hz,smoothstep(.16,.02,r.y)*.7),cl*.94);
     sky+=vec3(1.,.84,.55)*(smoothstep(.99965,.9998,c)*34.+pow(c,900.)*7.)*(1.-cl*.75);
     if(r.y<0.) sky=mix(hz,vec3(.20,.21,.17),smoothstep(0.,-.06,r.y));
     gl_FragColor=vec4(sky,1.);}` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 32), m); s.frustumCulled = false; s.renderOrder = -10; return s;
}

function lotOverlay(big) { // R rubber and stains, G white paint, B yellow paint
  const k = big ? 38 : 20, W = 72 * k, H = 108 * k;
  const c = canvas(W, H, g => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; const X = x => (36 - x) * k, Y = z => (54 - z) * k; // looking down, +z up, +x left
    const wl = (a, b, c, d, w = 0.12, col = '#0f0') => { g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); g.moveTo(X(a), Y(b)); g.lineTo(X(c), Y(d)); g.stroke(); };
    g.strokeStyle = '#0f0'; g.lineWidth = 0.15 * k; g.strokeRect(X(33.5), Y(51.5), 67 * k, 103 * k); wl(-33.5, 0, 33.5, 0);
    for (const r of [9, 0.35]) { g.beginPath(); g.arc(X(0), Y(0), r * k, 0, 7); g.stroke(); }
    for (const s of [-1, 1]) for (let i = 0; i < 17; i++) { const z = 8 + i * 2.6; wl(s * 33.4, s * z, s * 28.4, s * z, 0.1); }
    for (let i = 0; i < 12; i++) { const z = -48 + i * 0.9; wl(-3, z, 3, z, 0.42); } // zebra
    g.strokeStyle = '#00f'; g.lineWidth = 0.14 * k; g.beginPath(); g.arc(X(0), Y(0), 15 * k, 0, 7); g.stroke(); for (const r of RAMPS) { g.save(); g.translate(X(r.x), Y(r.z)); g.rotate(-r.yaw); for (let i = 0; i < 3; i++) { g.strokeStyle = '#00f'; g.lineWidth = 0.2 * k; g.beginPath(); g.moveTo(-0.7 * k, (2.6 + i * 1.3) * k); g.lineTo(0, (1.9 + i * 1.3) * k); g.lineTo(0.7 * k, (2.6 + i * 1.3) * k); g.stroke(); } g.restore(); }
    for (let i = 0; i < 9; i++) wl(-10 + i * 2.5, 20, -8 + i * 2.5, 20, 0.14, '#00f'), wl(-10 + i * 2.5, -20, -8 + i * 2.5, -20, 0.14, '#00f');
    g.fillStyle = '#0f0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${6.4 * k}px "Big Shoulders Display","Arial Narrow",Impact,sans-serif`; g.fillText('STUNT', X(0), Y(47.5)); g.fillText('LOT', X(0), Y(42));
    // old tyre marks
    g.lineCap = 'round'; for (let i = 0; i < 46; i++) { const x = rr(-27, 27), z = rr(-44, 44), r = rr(1.2, 5), a = rnd() * 6.3, l = rr(1.5, i < 16 ? 12 : 3.5); for (let j = 0; j < (i < 16 ? 3 : 1); j++) { g.strokeStyle = `rgba(255,0,0,${rr(0.1, 0.34)})`; g.lineWidth = rr(0.1, 0.19) * k; g.beginPath(); g.arc(X(x + rr(-0.3, 0.3)), Y(z + rr(-0.3, 0.3)), (r + rr(-0.35, 0.35)) * k, a + rr(-0.4, 0.4), a + l); g.stroke(); } }
    for (let i = 0; i < 26; i++) { const x = rr(-28, 28), z = rr(-46, 46), a = rr(-0.5, 0.5) + (rnd() > 0.5 ? 0 : 3.14), L = rr(4, 22); g.strokeStyle = `rgba(255,0,0,${rr(0.12, 0.3)})`; g.lineWidth = rr(0.1, 0.17) * k; g.beginPath(); g.moveTo(X(x), Y(z)); g.quadraticCurveTo(X(x + Math.sin(a) * L * 0.5 + rr(-1, 1)), Y(z + Math.cos(a) * L * 0.5), X(x + Math.sin(a) * L), Y(z + Math.cos(a) * L)); g.stroke(); }
    for (let i = 0; i < 110; i++) { const x = X(rr(-35, 35)), y = Y(rr(-53, 53)), r = rr(0.1, i < 14 ? 1.6 : 0.4) * k, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,0,0,${rr(0.1, 0.4)})`); q.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    // sealed cracks
    for (let i = 0; i < 26; i++) { let x = rr(-35, 35), z = rr(-53, 53), a = rnd() * 6.3; g.strokeStyle = 'rgba(255,0,0,.75)'; g.lineWidth = rr(0.03, 0.07) * k; g.beginPath(); g.moveTo(X(x), Y(z)); for (let j = 0; j < 34; j++) { a += rr(-0.5, 0.5); x += Math.sin(a) * 0.4; z += Math.cos(a) * 0.4; g.lineTo(X(x), Y(z)); } g.stroke(); }
  }); const t = tex(c, { srgb: false, aniso: 16 }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

// Shade from buildings beyond the reach of the live shadow map, baked once per town
export const FAR = /* glsl */`
 { float outer=1.;
 #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
 vec3 sc=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w; outer=smoothstep(.46,.495,max(abs(sc.x-.5),abs(sc.y-.5)));
 #endif
 diffuseColor.rgb*=1.-.62*outer*texture2D(uFar,vec2(.5+vW.x/FARW,.5+vW.z/FARD)).r; }`;
export function asphalt(lib, big, ov, W, D, far, FW = W, FD = D) {
  const am = lib.asphalt || (lib.asphalt = asphaltMaps(big ? 1024 : 512)), as = new THREE.MeshStandardMaterial({ ...am, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1 }), mac = lib.macro || (lib.macro = tex(gray(noise(512, 6, 6, 0.55), 512), { srgb: false }));
  as.onBeforeCompile = s => { Object.assign(s.uniforms, MIR); s.uniforms.uO = { value: ov }; s.uniforms.uM = { value: mac }; if (far) s.uniforms.uFar = { value: far };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D uO,uM; float gW,gP,gR,gD,gQ;\n' + MIR_PARS + (far ? '\nuniform sampler2D uFar;' : ''))
      .replace('#include <map_fragment>', /* glsl */`
        vec2 w=vW.xz; vec4 t1=texture2D(map,w*.86),t2=texture2D(map,vec2(w.y,-w.x)*.61+.37); float mb=texture2D(uM,w*.031).r; vec4 t=mix(t1,t2,smoothstep(.42,.58,mb));
        float m1=texture2D(uM,w*.0125).r,m2=texture2D(uM,w*.09+.3).r; float far=smoothstep(6.,34.,length(vViewPosition)); t.rgb=mix(t.rgb,vec3(.060),far*.6); vec3 a=t.rgb*vec3(.88,.98,1.14)*(.80+.85*m1)*(.90+.22*m2);
        float pd=texture2D(uM,w*.0215+.13).r*.8+texture2D(uM,w*.11+.6).r*.2; gQ=smoothstep(PUD,PUD+.022,pd-t.r*.03); gD=smoothstep(PUD-.075,PUD+.01,pd+(m2-.5)*.08);
        vec3 o=texture2D(uO,vec2(.5-w.x/${W.toFixed(1)},.5+w.y/${D.toFixed(1)})).rgb; float inL=step(abs(w.x),${(W / 2).toFixed(1)})*step(abs(w.y),${(D / 2).toFixed(1)}); o*=inL; float wear=t.r*1.5+(m2-.5)*1.1;
        gR=o.r*(.65+.5*m2); a*=1.-.82*clamp(gR,0.,1.);
        float pw=smoothstep(.42,.60,o.g-wear*.32+.16),py=smoothstep(.42,.60,o.b-wear*.34+.16); gP=max(pw,py)*.88;
        a=mix(a,vec3(.62,.60,.56)*(.7+t.r),pw*.86); a=mix(a,vec3(.72,.42,.05)*(.7+t.r),py*.86); gW=smoothstep(.63,.74,m1);
        a*=1.-.52*gD; a=mix(a,vec3(.012,.013,.014),gQ*.55); diffuseColor.rgb*=a;`.replaceAll('PUD', far ? '.595' : '.60') + (far ? FAR.replace('FARW', FW.toFixed(1)).replace('FARD', FD.toFixed(1)) : ''))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness*texture2D(roughnessMap,w*.86).g; roughnessFactor=mix(roughnessFactor,.55,gP*.5); roughnessFactor-=clamp(gR,0.,1.)*.22+gW*.14; roughnessFactor=mix(roughnessFactor,.42,gD*.7); roughnessFactor=mix(roughnessFactor,.05,gQ);')
      .replace('#include <normal_fragment_maps>', `vec3 mapN=texture2D(normalMap,w*.86).xyz*2.-1.; vec3 mapN2=texture2D(normalMap,vec2(w.y,-w.x)*.61+.37).xyz*2.-1.; mapN=mix(mapN,vec3(-mapN2.y,mapN2.x,mapN2.z),smoothstep(.42,.58,mb)); mapN.xy*=normalScale*(1.-.45*gP)*(1.-.35*gD)*(1.-gQ*.985); vec3 wn=normalize(vec3(mapN.x,mapN.z,-mapN.y)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); vec2 gN=wn.xz;`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + mirrorLight('max(gQ,gD*.55)', 'mix(3.2,0.,gQ)', 'gN*vec2(.05,.09)*(1.-gQ)', 'mix(.012,.035,gQ)')); };
  as.customProgramCacheKey = () => 'asphalt2' + W + (far ? 'far' : ''); return as;
}
export const instancer = scene => (g, m, list, f) => { const I = new THREE.InstancedMesh(g, m, list.length), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); list.forEach((l, i) => { const [p, r, s, c] = f(l, i); M4.compose(p, q.setFromEuler(e.set(...r)), s); I.setMatrixAt(i, M4); if (c) I.setColorAt(i, c); }); I.castShadow = I.receiveShadow = true; I.computeBoundingSphere(); scene.add(I); return I; };
function green(lib) {
  if (lib.green) return lib.green;
  const branch = canvas(512, 512, c => { c.clearRect(0, 0, 512, 512); let k = 5; const Q = (a = 0, b = 1) => { k = (k * 16807) % 2147483647; return a + (k % 9973) / 9973 * (b - a); }; // spruce bough: many thin needles on drooping side twigs
    const tw = (x, y, a, l, w, bend) => { const at = t => [x + Math.cos(a + bend * t) * l * t, y + Math.sin(a + bend * t) * l * t]; c.strokeStyle = '#3a2c1e'; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); for (let t = 0.2; t <= 1; t += 0.2) c.lineTo(...at(t)); c.stroke(); for (let i = 0; i < l * 0.95; i++) { const t = i / (l * 0.95), [px, py] = at(t), g = Q(38, 84) * (0.75 + 0.45 * t); c.strokeStyle = `rgb(${g * 0.6},${g},${g * 0.52})`; c.lineWidth = Q(1.6, 2.7); for (const s of [-1, 1]) { const b = a + bend * t + s * Q(0.5, 1.15), q = Q(11, 24) * (1 - t * 0.35); c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(b) * q, py + Math.sin(b) * q); c.stroke(); } } };
    tw(256, 505, -1.571, 480, 9, 0); for (let i = 0; i < 12; i++) { const y = 486 - i * 37, l = 212 * Math.pow(1 - i / 13.5, 0.85) * Q(0.8, 1.08); tw(256, y, -1.571 + Q(0.85, 1.12), l, 4, 0.35); tw(256, y - Q(0, 14), -1.571 - Q(0.85, 1.12), l * Q(0.85, 1.1), 4, -0.35); } });
  const leaf = canvas(512, 512, c => { c.clearRect(0, 0, 512, 512); let k = 7; const R = (a = 0, b = 1) => { k = (k * 16807) % 2147483647; return a + (k % 9973) / 9973 * (b - a); }; // a few twigs with separate leaves, so the outline breaks up
    for (let t = 0; t < 15; t++) { const a = R(0, 6.28), l = R(120, 236), bend = R(-0.7, 0.7); c.strokeStyle = '#4a3a28'; c.lineWidth = 3; c.beginPath(); c.moveTo(256, 256); const P = q => [256 + Math.cos(a + bend * q) * l * q, 256 + Math.sin(a + bend * q) * l * q]; for (let q = 0.1; q <= 1; q += 0.1) c.lineTo(...P(q)); c.stroke();
      for (let i = 0; i < 34; i++) { const q = R(0.12, 1.03), [x, y] = P(q), v = R(0.55, 1.2), w = R(-0.12, 0.2), b = R(0, 6.28), d = R(3, 24); c.fillStyle = `rgb(${(104 + 60 * w) * v},${(118 + 14 * w) * v},${(38 - 20 * w) * v})`; c.save(); c.translate(x + Math.cos(b) * d, y + Math.sin(b) * d); c.rotate(b); c.beginPath(); c.moveTo(-10, 0); c.quadraticCurveTo(-2, -8.5, 11, 0); c.quadraticCurveTo(-2, 8.5, -10, 0); c.fill(); c.restore(); } } });
  const std = o => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o }), foliage = m => { m.onBeforeCompile = s => { seeThrough(s, '2.6,5.2'); /* branches close to the camera fade away */ s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <opaque_fragment>', `{ vec3 vd=(vec4(normalize(vViewPosition),0.)*viewMatrix).xyz; float bk=pow(max(dot(-vd,vec3(${SUN.toArray().map(v => v.toFixed(4)).join()})),0.),2.5); outgoingLight+=diffuseColor.rgb*vec3(1.,.80,.40)*(.28+1.9*bk); }
#include <opaque_fragment>`); }; return m; };
  const setN = (g, n) => { const a = g.attributes.normal; for (let i = 0; i < a.count; i++) a.setXYZ(i, n.x, n.y, n.z); return g; };
  return lib.green = { branch, leaf, foliage, setN, std };
}
// Trees between the camera and the rider turn see-through (screen-door pattern). xyz: the rider in the world, w: on or off.
export const SEE = { uSee: { value: new THREE.Vector4(0, 0, 0, 0) } };
const SEE_CUT = near => `{ float dz=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))+.004, keep=smoothstep(${near},length(vViewPosition));
  if(uSee.w>.5){ vec3 q=-vViewPosition,T=(viewMatrix*vec4(uSee.xyz,1.)).xyz; float t=dot(q,T)/dot(T,T),r=mix(.55,1.45,clamp(t,0.,1.)),o=smoothstep(r*.72,r*1.3,length(q-T*t)); keep=min(keep,max(o,smoothstep(1.08,1.3,t))); }
  if(keep<dz) discard; }`;
const seeThrough = (s, near) => { Object.assign(s.uniforms, SEE); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uSee;').replace('#include <map_fragment>', '#include <map_fragment>\n' + SEE_CUT(near)); };
const trunk = m => { m.onBeforeCompile = s => seeThrough(s, '.5,1.6'); return m; };
export function spruces(lib, inst, list) {
  if (!lib.spruces) { const { branch, leaf, foliage, setN, std } = green(lib);
    const b = new Build(), bark = trunk(std({ color: 0x4a3828, roughness: 1 })), needle = foliage(std({ map: tex(branch), alphaTest: 0.3, roughness: 0.95 })), G = new THREE.Group(); b.add(bark, rod([0, 0, 0], [0, 11.5, 0], 0.17, 0.02, 7)); for (let t = 0; t < 24; t++) { const y0 = 0.9 + t * 0.45, n = 8; for (let i = 0; i < n; i++) { const y = y0 + rr(-0.22, 0.22), r = (2.5 * (1 - t / 25.5) + 0.2) * rr(0.8, 1.12), a = (i + rnd() * 0.6 + (t % 2) * 0.5) / n * 6.283, q = new THREE.PlaneGeometry(r * 1.15, r).translate(0, r / 2, 0).rotateX(Math.PI / 2 + rr(0.35, 0.85)).rotateY(a).translate(0, y, 0); setN(q, V(Math.sin(a) * 0.8, 0.6, Math.cos(a) * 0.8).normalize()); b.add(needle, q); } } b.into(G);
    lib.spruces = G; }
  const G = lib.spruces; G.children.forEach(m => { const I = inst(m.geometry, m.material, list, (p, i) => [V(p[0], -0.1, p[1]), [0, p[3], 0], V(p[2] * 0.95, p[2], p[2] * 0.95), new THREE.Color().setScalar(0.75 + (i * 37 % 10) / 25)]); I.receiveShadow = false; });
}
export function birches(lib, inst, list) {
  if (!lib.birches) { const { branch, leaf, foliage, setN, std } = green(lib);
    const b = new Build(), bark = trunk(std({ roughness: 0.9, map: tex(canvas(64, 256, c => { c.fillStyle = '#d9d4ca'; c.fillRect(0, 0, 64, 256); for (let i = 0; i < 46; i++) { c.fillStyle = `rgba(25,22,20,${rr(0.4, 0.9)})`; c.fillRect(rnd() * 64, rnd() * 256, rr(5, 26), rr(1.5, 5)); } }), { rep: [1, 3] }) })), lv = foliage(std({ map: tex(leaf), alphaTest: 0.4, roughness: 0.9 })), G = new THREE.Group(); b.add(bark, sweep([[0, 0, 0], [0.1, 3, 0.05], [0, 6, 0.1], [0.1, 9.5, 0]], [[0.15, 0.15], [0.1, 0.1], [0.03, 0.03]], { seg: 8 })); for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 3 + i * 0.65; b.add(bark, rod([0, y, 0], [Math.sin(a) * 1.3, y + 1.3, Math.cos(a) * 1.3], 0.035, 0.012, 5)); } for (let i = 0; i < 170; i++) { const t = rnd(), a = rnd() * 6.3, y = 3.2 + t * 6.8, R = Math.sin(Math.PI * Math.pow(t, 0.7)) * 2.1 + 0.25, r = Math.sqrt(rnd()) * R, s = rr(1.1, 1.9), c = V(Math.sin(a) * r, y, Math.cos(a) * r); const q = new THREE.PlaneGeometry(s, s).rotateX(rnd() * 3).rotateY(rnd() * 6.3).translate(c.x, c.y, c.z); setN(q, V(c.x, (y - 6) * 0.5 + 0.8, c.z).normalize()); b.add(lv, q); } b.into(G);
    lib.birches = G; }
  const G = lib.birches; G.children.forEach(m => { const I = inst(m.geometry, m.material, list, (p, i) => [V(p[0], -0.1, p[1]), [0, p[3], 0], V(p[2], p[2], p[2]), new THREE.Color(i % 3 ? 0xffffff : 0xffd9a0)]); I.receiveShadow = false; });
}
const hsh = i => { const v = Math.sin(i * 91.7 + 3.3) * 24634.6345; return v - Math.floor(v); };
export function tufts(inst, n, at) { // clumps of long grass
  const blade = canvas(256, 128, c => { c.clearRect(0, 0, 256, 128); for (let i = 0; i < 120; i++) { const x = 10 + hsh(i) * 236, h = 40 + hsh(i + 500) * 84, l = (hsh(i + 900) - 0.5) * 60, v = 0.55 + hsh(i + 70) * 0.7, y = hsh(i + 1300); c.fillStyle = `rgb(${(92 + y * 74) * v},${(104 + y * 26) * v},${(38 + y * 22) * v})`; c.beginPath(); c.moveTo(x - 2.6, 128); c.quadraticCurveTo(x, 128 - h * 0.6, x + l, 128 - h); c.quadraticCurveTo(x + 3, 128 - h * 0.5, x + 2.6, 128); c.fill(); } });
  const m = new THREE.MeshStandardMaterial({ map: tex(blade), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 1, color: 0xd8d8d0 }), b = new Build(); m.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);'); }; m.customProgramCacheKey = () => 'upright'; for (let i = 0; i < 3; i++) { const g = new THREE.PlaneGeometry(1.1, 0.55).translate(0, 0.26, 0.08 * i), N = g.attributes.normal; for (let k = 0; k < 4; k++) N.setXYZ(k, 0, 1, 0); b.add(m, g, null, [0, i * 1.05, 0]); }
  const I = inst(b.into(new THREE.Group()).children[0].geometry, m, Array.from({ length: n }, (_, i) => i), i => { const [x, z] = at(i), k = 0.6 + hsh(i * 1.9) * 0.9; return [V(x, -0.07, z), [0, hsh(i * 2.3) * 6.3, 0], V(k, k * (0.7 + hsh(i) * 0.6), k)]; }); I.castShadow = I.receiveShadow = false; return I;
}
export function hills(scene) { // ridges with a rough tree line, lighter and bluer the further away
  const w = (a, k, s) => Math.sin(a * k + s) * 0.5 + Math.sin(a * k * 2.31 + s * 1.7) * 0.27 + Math.sin(a * k * 5.17 + s * 2.9) * 0.13, hash = i => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };
  [[250, 15, 0x2b3d26, 0x4a5a33, 5], [330, 34, 0x3a4c3f, 0x55664a, 4], [440, 64, 0x5a6c78, 0x74848c, 0]].forEach(([r, h, lo, hi, tr], k) => {
    const N = tr ? 1100 : 420, H = 7, P = [], C = [], c0 = new THREE.Color(lo), c1 = new THREE.Color(hi), c = new THREE.Color();
    for (let i = 0; i <= H; i++) for (let j = 0; j <= N; j++) { const q = j % N, a = q / N * 6.2832, t = i / H, top = h * Math.max(0.12, 0.55 + 0.6 * w(a, 5 + k * 2, k * 3 + 1)), jag = i === H ? tr * (0.2 + hash(q + k * 999) * 0.9) : 0, rr2 = r - (1 - t) * h * 1.5; P.push(V(Math.sin(a) * rr2, -2 + top * Math.sin(t * 1.5708) + jag, Math.cos(a) * rr2)); const sl = 0.5 + 0.5 * Math.sin(a * 41 + i * 1.3 + w(a, 23, i) * 3); c.lerpColors(c0, c1, (0.25 + 0.75 * sl) * (0.35 + 0.65 * t) * (0.7 + 0.5 * hash(q * 7 + i * 131))); const s = 0.72 + 0.55 * Math.max(0, -(Math.sin(a) * SUN.x + Math.cos(a) * SUN.z)); C.push(c.r * s, c.g * s, c.b * s); }
    const g = gridGeo(P, H + 1, N + 1, false); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3)); scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))); });
}
export function sunlight(scene, big, R) {
  const sun = new THREE.DirectionalLight(0xffc684, 5.6); sun.castShadow = true; const sm = big ? 4096 : 2048; sun.shadow.mapSize.set(sm, sm); Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 130 }); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.04; sun.shadow.radius = 2.5; scene.add(sun, sun.target);
  const shadow = p => { const t = 2 * R / sm; sun.target.position.set(p.x, p.y, p.z); sun.position.copy(sun.target.position).addScaledVector(SUN, 60); sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); // snap to shadow texels
      const L = sun.shadow.camera; L.position.setFromMatrixPosition(sun.matrixWorld); L.lookAt(sun.target.position); L.updateMatrixWorld(); const r = V(1, 0, 0).applyQuaternion(L.quaternion), u = V(0, 1, 0).applyQuaternion(L.quaternion), q = sun.target.position; const a = q.dot(r), b = q.dot(u); const da = Math.round(a / t) * t - a, db = Math.round(b / t) * t - b; q.addScaledVector(r, da).addScaledVector(u, db); sun.position.addScaledVector(r, da).addScaledVector(u, db); };
  return { sun, shadow };
}
export function buildWorld(lib, big) {
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x9fb4cf, 0.0024); const sky = skyDome(); scene.add(sky);
  const R = big ? 26 : 17, { sun, shadow } = sunlight(scene, big, R);
  const hemi = new THREE.HemisphereLight(0x9dbdf0, 0x7a664c, 0.45); scene.add(hemi);
  const as = asphalt(lib, big, lotOverlay(big), 72, 108);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(76, 112).rotateX(-Math.PI / 2), as); ground.receiveShadow = true; scene.add(ground);
  // grass
  const gH = noise(512, 24, 5), gc = canvas(512, 512, c => { const im = c.createImageData(512, 512), n = noise(512, 4, 6), q = noise(512, 64, 3, 0.8); for (let i = 0; i < 512 * 512; i++) { const v = 0.45 + q[i] * 0.9, d = n[i]; im.data.set([(88 + d * 40) * v, (92 + d * 26) * v, (42 + d * 14) * v, 255], i * 4); } c.putImageData(im, 0, 0); });
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex(gc, { rep: [170, 170] }), normalMap: tex(normalFrom(gH, 512, 4), { srgb: false, rep: [170, 170] }), roughness: 1 })); grass.position.y = -0.06; grass.receiveShadow = true; scene.add(grass);
  const B = new Build(), S = new Build(), std = o => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o });
  // ramps
  const woodC = canvas(512, 512, c => { for (let i = 0; i < 4; i++) { const v = rr(150, 180); c.fillStyle = `rgb(${v},${v * 0.76},${v * 0.52})`; c.fillRect(0, i * 128, 512, 128); for (let j = 0; j < 90; j++) { c.fillStyle = `rgba(${rnd() > 0.6 ? '60,35,15' : '230,200,160'},${rr(0.05, 0.16)})`; c.fillRect(0, i * 128 + rnd() * 128, 512, rr(0.6, 2.4)); } c.fillStyle = 'rgba(25,15,8,.8)'; c.fillRect(0, i * 128, 512, 3); for (const x of [40, 256, 470]) for (const y of [24, 104]) { c.beginPath(); c.arc(x, i * 128 + y, 3.4, 0, 7); c.fillStyle = '#55504a'; c.fill(); } } for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(20,20,22,${rr(0.04, 0.15)})`; c.fillRect(rr(140, 330), rnd() * 512, rr(12, 60), rr(40, 190)); } });
  const wood = std({ map: tex(woodC), roughness: 0.78 }), steel = std({ color: 0x5b6066, metalness: 0.8, roughness: 0.5 }), side = std({ color: 0xc9381f, roughness: 0.55, metalness: 0.1 }), hazard = std({ map: tex(canvas(256, 64, c => { c.fillStyle = '#e8e6e0'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#c9281a'; for (let i = -1; i < 5; i++) { c.beginPath(); c.moveTo(i * 64, 64); c.lineTo(i * 64 + 32, 64); c.lineTo(i * 64 + 64, 0); c.lineTo(i * 64 + 32, 0); c.fill(); } })), roughness: 0.6 });
  const face = (g, d) => { // turn a panel so it faces direction d; inward-facing panels get striped shadows
    const N = g.attributes.normal, ix = g.index; let k = 0; for (let i = 0; i < N.count; i++) k += N.getX(i) * d.x + N.getY(i) * d.y + N.getZ(i) * d.z; if (k >= 0) return g;
    for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } return g; };
  for (const r of RAMPS) { const n = 64, XS = [1, 0.9, 0.8, 0.7, 0.6, 0.3, 0, -0.3, -0.6, -0.7, -0.8, -0.9, -1], P = [], g = new THREE.Group(), b = new Build(), w = r.W / 2; for (let i = 0; i <= n; i++) { const u = i / n * r.L; for (const k of XS) P.push(V(k * w, prof(r, clamp(u, 0.001, r.L - 0.001)) * edge(r, k * w) + 0.012, u)); }
    const top = gridGeo(P, n + 1, XS.length, false); { const uv = top.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (1 - XS[i % XS.length]) / 2 * r.W / 2.4, uv.getY(i) * r.L / 2.4); } b.add(wood, face(top, V(0, 1, 0)));
    for (const s of [-1, 1]) { const Q = []; for (let i = 0; i <= n; i++) { const u = i / n * r.L, h = prof(r, clamp(u, 0.001, r.L - 0.001)) * edge(r, w); Q.push(V(s * (w - 0.01), h, u), V(s * (w - 0.01), 0, u)); } b.add(side, face(gridGeo(Q, n + 1, 2, false), V(s, 0, 0))); const e = []; for (let i = 0; i <= 48; i++) { const u = lerp(0.02, r.L - 0.02, i / 48); e.push(V(s * (w - 0.012), prof(r, u) * edge(r, w) + 0.006, u)); } b.add(steel, sweep(e, 0.016, { seg: 6, steps: 48 })); }
    b.into(g); g.position.set(r.x, 0, r.z); g.rotation.y = r.yaw; scene.add(g); }
  // barriers, tyre walls, fence
  const conc = std({ color: 0xb8b2a8, roughness: 0.9, map: tex(canvas(256, 256, c => { const n = noise(256, 6, 6), im = c.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const v = 150 + n[i] * 130; im.data.set([v, v, v, 255], i * 4); } c.putImageData(im, 0, 0); })) });
  const jp = [[0.3, 0], [0.3, 0.08], [0.13, 0.32], [0.09, 0.82], [-0.09, 0.82], [-0.13, 0.32], [-0.3, 0.08], [-0.3, 0]], js = new THREE.Shape(jp.map(p => new THREE.Vector2(...p))), jg = new THREE.ExtrudeGeometry(js, { depth: 2.94, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.02, bevelSegments: 2 }).translate(0, 0, -1.47), jr = [];
  for (let z = -52.5; z <= 52.6; z += 3) for (const s of [-1, 1]) jr.push([s * (HX + 1.35), z, 0]); for (let x = -34.5; x <= 34.6; x += 3) for (const s of [-1, 1]) jr.push([x, s * (HZ + 1.5), Math.PI / 2]);
  const inst = instancer(scene);
  inst(jg, conc, jr, ([x, z, a], i) => [V(x, 0, z), [0, a + rr(-0.008, 0.008), 0], V(1, 1, 1), new THREE.Color(i % 2 ? 0xffffff : 0xe9e4dc).multiplyScalar(rr(0.86, 1))]);
  inst(new THREE.PlaneGeometry(2.7, 0.34), hazard, jr, ([x, z, a]) => { const nx = a ? 0 : -Math.sign(x), nz = a ? -Math.sign(z) : 0; return [V(x + nx * 0.128, 0.56, z + nz * 0.128), [0, Math.atan2(nx, nz), 0], V(1, 1, 1)]; }).castShadow = false;
  const ty = []; for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let i = 0; i < 9; i++) for (let y = 0; y < 4; y++) { const t = (i - 4) * 0.62; ty.push([x * (HX - 0.4 - Math.abs(t) * 0.0 - (i < 4 ? 0 : (i - 4) * 0.6)), y * 0.2 + 0.1, z * (HZ - 0.3 - (i < 4 ? (4 - i) * 0.6 : 0))]); } inst(new THREE.TorusGeometry(0.21, 0.1, 8, 20).rotateX(Math.PI / 2), lib.rubber, ty, p => [V(p[0] + rr(-0.03, 0.03), p[1], p[2] + rr(-0.03, 0.03)), [0, 0, 0], V(1, 1, 1), new THREE.Color().setScalar(rr(1, 2.4))]);
  const fc = canvas(128, 128, c => { c.clearRect(0, 0, 128, 128); c.strokeStyle = '#a9adb0'; c.lineWidth = 6; c.beginPath(); for (const o of [-128, 0, 128]) { c.moveTo(o, 0); c.lineTo(o + 128, 128); c.moveTo(o + 128, 0); c.lineTo(o, 128); } c.stroke(); }), fence = std({ map: tex(fc), alphaTest: 0.35, metalness: 0.6, roughness: 0.5, transparent: false }); fence.map.repeat.set(1, 1);
  const fp = (x, z, l, a) => { const g = new THREE.PlaneGeometry(l, 2.6), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * l / 0.16, uv.getY(i) * 2.6 / 0.16); const m = new THREE.Mesh(g, fence); m.position.set(x, 1.3, z); m.rotation.y = a; scene.add(m); }; fp(HX + 4, 0, 118, Math.PI / 2); fp(-HX - 4, 0, 118, Math.PI / 2); fp(0, HZ + 6, 78, 0); fp(0, -HZ - 6, 78, 0);
  const po = []; for (let z = -59; z <= 59; z += 3.93) po.push([HX + 4, z], [-HX - 4, z]); for (let x = -39; x <= 39; x += 3.9) po.push([x, HZ + 6], [x, -HZ - 6]); inst(new THREE.CylinderGeometry(0.035, 0.035, 2.75, 8), steel, po, p => [V(p[0], 1.37, p[1]), [0, 0, 0], V(1, 1, 1)]); for (const y of [0.05, 2.62]) { for (const s of [-1, 1]) { B.add(steel, rod([s * (HX + 4), y, -59], [s * (HX + 4), y, 59], 0.022, 0.022, 6)); B.add(steel, rod([-39, y, s * (HZ + 6)], [39, y, s * (HZ + 6)], 0.022, 0.022, 6)); } }
  // light masts
  for (const [x, z] of [[-1, -0.55], [1, -0.55], [-1, 0.55], [1, 0.55]]) { const X = x * (HX + 2.6), Z = z * HZ; B.add(steel, rod([X, 0, Z], [X, 14, Z], 0.17, 0.09, 12)); B.add(steel, rod([X, 13.6, Z - 1.5], [X, 13.6, Z + 1.5], 0.05)); for (let i = -1; i < 2; i++) { B.add(lib.dark, rbox(0.3, 0.42, 0.62, 0.04), [X - x * 0.15, 13.7, Z + i], [0, 0, x * 0.5]); B.add(lib.white, rbox(0.02, 0.36, 0.55, 0.005), [X - x * 0.31, 13.62, Z + i], [0, 0, x * 0.5]); } }
  // warehouse, containers, stand
  const corr = (col, rep) => { const c = canvas(256, 256, g => { const im = g.createImageData(256, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const v = 127 + 110 * clamp(Math.sin(x / 256 * 6.283 * 8) * 1.8, -1, 1); im.data.set([v, v, v, 255], (y * 256 + x) * 4); } g.putImageData(im, 0, 0); }); const d = canvas(256, 256, g => { const n = noise(256, 4, 6), im = g.createImageData(256, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const i = y * 256 + x, v = 205 + n[i] * 50 - Math.max(0, n[(y >> 3) * 256 + x] - 0.55) * 260; im.data.set([v, v * 0.98, v * 0.95, 255], i * 4); } g.putImageData(im, 0, 0); }); return std({ color: col, roughness: 0.6, metalness: 0.25, map: tex(d), normalMap: tex(normalFrom(heightFromCanvas(c), 256, 2), { srgb: false, rep }) }); };
  const wall = corr(0x8d9aa3, [14, 1]), roof = corr(0x4a4f55, [14, 1]), door = corr(0xb5a894, [1, 1]); door.normalMap.rotation = Math.PI / 2;
  { const x = -62, w = 26, h = 9, l = 64; B.add(wall, new THREE.BoxGeometry(w, h, l), [x, h / 2, -4]); B.add(roof, new THREE.BoxGeometry(w / 2 + 1.2, 0.25, l + 1), [x - w / 4, h + 1.0, -4], [0, 0, 0]); B.add(roof, new THREE.BoxGeometry(w / 2 + 1.2, 0.25, l + 1), [x + w / 4, h + 1.0, -4]); B.add(wall, new THREE.BoxGeometry(w * 0.98, 1, l * 0.99), [x, h + 0.5, -4]);
    for (let i = 0; i < 5; i++) { const z = -28 + i * 12; B.add(door, new THREE.BoxGeometry(0.2, 5, 5), [x + w / 2 + 0.05, 2.5, z]); B.add(lib.dark, rbox(0.3, 0.25, 5.5, 0.05), [x + w / 2 + 0.1, 5.1, z]); for (let k = 0; k < 4; k++) B.add(lib.gloss, new THREE.BoxGeometry(0.1, 1, 2), [x + w / 2 + 0.03, 7.4, z - 4.4 + k * 2.7]); } }
  const cc = [0x9c3a26, 0x24506e, 0xc7a13a, 0x49604a, 0x8a8f93]; const ccol = cc.map(c => corr(c, [3, 1])); const ct = (x, y, z, a, c) => { const m = ccol[c]; B.add(m, new THREE.BoxGeometry(2.44, 2.55, 6.06), [x, y * 2.6 + 1.3, z], [0, a, 0]); for (const u of [-1, 1]) for (const v of [-1, 1]) B.add(steel, rbox(0.14, 2.6, 0.14, 0.02), [x + (u * 1.17 * Math.cos(a) + v * 2.97 * Math.sin(a)), y * 2.6 + 1.3, z + (-u * 1.17 * Math.sin(a) + v * 2.97 * Math.cos(a))]); };
  [[45, 0, -30, 0.02, 0], [48, 0, -30, -0.01, 1], [45.2, 1, -30, 0.05, 2], [45, 0, -23, 0, 3], [51, 0, -28, 1.5, 4], [44, 0, 34, 0.1, 1], [47.5, 0, 35, 0.04, 0], [46, 1, 34.6, -0.06, 3], [20, 0, 66, 1.57, 2], [26.5, 0, 66, 1.57, 1], [23, 1, 66, 1.55, 0], [-14, 0, -67, 1.6, 3], [-20.6, 0, -67, 1.57, 0]].forEach(a => ct(...a));
  { const x0 = 42; for (let i = 0; i < 6; i++) { B.add(lib.alu, rbox(0.42, 0.05, 26, 0.01), [x0 + i * 0.75, 0.5 + i * 0.42, 6]); B.add(steel, rbox(0.3, 0.04, 26, 0.01), [x0 + 0.4 + i * 0.75, 0.12 + i * 0.42, 6]); } for (let j = 0; j < 9; j++) { const z = -7 + j * 3.25; B.add(steel, rod([x0 - 0.2, 0.3, z], [x0 + 4.2, 2.6, z], 0.04)); B.add(steel, rod([x0 + 4.1, 0, z], [x0 + 4.1, 3.7, z], 0.04)); } B.add(steel, rod([x0 + 4.1, 3.7, -7], [x0 + 4.1, 3.7, 19], 0.03)); }
  B.into(scene);
  const Ls = [], Lb = []; for (let i = 0; i < 230; i++) { const a = i / 230 * 6.283 + rr(-0.02, 0.02), r = rr(78, 128), x = Math.sin(a) * r * 0.95, z = Math.cos(a) * r * 1.02; if (x < -46 && x > -78 && Math.abs(z + 4) < 38) continue; if (Math.abs(x) < 44 && Math.abs(z) < 74) continue; Ls.push([x, z, rr(0.75, 1.5), rnd() * 6]); }
  for (let i = 0; i < 60; i++) { const s = i % 2 ? 1 : -1; if (i < 30) Lb.push([s * rr(52, 74), rr(-60, 60), rr(0.8, 1.25), rnd() * 6]); else Lb.push([rr(-45, 45), s * rr(74, 90), rr(0.8, 1.25), rnd() * 6]); }
  spruces(lib, inst, Ls); birches(lib, inst, Lb.filter(p => !(p[0] < -44 && Math.abs(p[1] + 4) < 38))); hills(scene);
  tufts(inst, big ? 3400 : 1200, i => { const e = i % 4, s = e % 2 ? 1 : -1, d = 0.5 + Math.pow(hsh(i * 3.1), 2.2) * 16; return e < 2 ? [s * (HX + 1.9 + d), (hsh(i * 7.7) - 0.5) * 124] : [(hsh(i * 5.3) - 0.5) * 84, s * (HZ + 2.1 + d)]; });
  // cones the bike can knock over
  const cone = new Build(); const om = std({ color: 0xe8480c, roughness: 0.5 }), wm = std({ color: 0xf2f0ea, roughness: 0.35 }); cone.add(om, turn([[0.0, 0.5], [0.022, 0.5], [0.028, 0.49], [0.052, 0.36]], 24).rotateZ(Math.PI / 2)); cone.add(wm, turn([[0.052, 0.36], [0.079, 0.22]], 24).rotateZ(Math.PI / 2)); cone.add(om, turn([[0.079, 0.22], [0.12, 0.03]], 24).rotateZ(Math.PI / 2)); cone.add(om, rbox(0.32, 0.03, 0.32, 0.015), [0, 0.015, 0]); const cg = cone.into(new THREE.Group()), cones = [];
  const spots = []; for (let i = 0; i < 7; i++) spots.push([4.5, -6 - i * 4 + 14]); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; spots.push([-2 + Math.sin(a) * 4, 22 + Math.cos(a) * 4]); } for (const [x, z] of spots) { const o = new THREE.Group(); cg.children.forEach(m => { const c = new THREE.Mesh(m.geometry, m.material); c.castShadow = c.receiveShadow = true; o.add(c); }); o.position.set(x, 0, z); o.userData = { home: V(x, 0, z), v: V(0, 0, 0), w: V(0, 0, 0), live: false, t: 0 }; scene.add(o); cones.push(o); }
  return { scene, sun, sky, cones, R, shadow, hide: [ground, grass], mirY: 0 };
}

// ---- garage
export function buildGarage(lib, big) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0e0f11); scene.fog = new THREE.Fog(0x0e0f11, 9, 22);
  const std = o => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o }), n = noise(512, 5, 6), n2 = noise(512, 3, 5);
  const floorC = canvas(1024, 1024, c => { const im = c.createImageData(512, 512); for (let i = 0; i < 512 * 512; i++) { const v = 92 + n[i] * 50 + (n2[i] - 0.5) * 50; im.data.set([v, v * 0.985, v * 0.96, 255], i * 4); } const t = canvas(512, 512, q => q.putImageData(im, 0, 0)); c.drawImage(t, 0, 0, 1024, 1024); c.strokeStyle = 'rgba(15,15,15,.6)'; c.lineWidth = 3; for (const p of [256, 768]) { c.beginPath(); c.moveTo(p, 0); c.lineTo(p, 1024); c.moveTo(0, p); c.lineTo(1024, p); c.stroke(); } for (let i = 0; i < 20; i++) { const x = rnd() * 1024, y = rnd() * 1024, r = rr(8, 60), g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(10,9,8,.4)'); g.addColorStop(1, 'rgba(10,9,8,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); } });
  const shiny = (m, mask, lod, off, gloss) => { m.onBeforeCompile = q => { Object.assign(q.uniforms, MIR); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\n' + MIR_PARS).replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + mirrorLight(mask, lod, off, gloss) + (m.clearcoat ? 'clearcoatSpecularIndirect*=1.-uMirOn;' : '')); }; m.customProgramCacheKey = () => 'shiny' + mask + lod; return m; };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2), shiny(new THREE.MeshPhysicalMaterial({ map: tex(floorC, { rep: [3, 3] }), roughness: 0.42, roughnessMap: tex(gray(n, 512, 130, 255), { srgb: false, rep: [3, 3] }), metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.18 }), '1.', '1.2+2.6*roughnessFactor', '(normal.xy-normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz).xy)*.03', '.10')); floor.receiveShadow = true; scene.add(floor);
  const B = new Build(), brick = canvas(1024, 1024, c => { c.fillStyle = '#4b4844'; c.fillRect(0, 0, 1024, 1024); for (let y = 0; y < 32; y++) for (let x = -1; x < 9; x++) { const v = rr(0.75, 1.1); c.fillStyle = `rgb(${132 * v},${126 * v},${118 * v})`; c.fillRect(x * 128 + (y % 2) * 64 + 3, y * 32 + 3, 122, 26); } const im = c.getImageData(0, 0, 1024, 1024); for (let i = 0; i < im.data.length; i += 4) { const k = 0.86 + rnd() * 0.26; im.data[i] *= k; im.data[i + 1] *= k; im.data[i + 2] *= k; } c.putImageData(im, 0, 0); }), bs = canvas(512, 512, c => c.drawImage(brick, 0, 0, 512, 512)), wallM = std({ map: tex(brick, { rep: [3.5, 1.6] }), normalMap: tex(normalFrom(heightFromCanvas(bs), 512, 3), { srgb: false, rep: [3.5, 1.6] }), roughness: 0.9 });
  B.add(wallM, new THREE.PlaneGeometry(17, 5), [0, 2.5, -4.6]); B.add(wallM, new THREE.PlaneGeometry(17, 5), [-7, 2.5, 0], [0, Math.PI / 2, 0]); B.add(wallM, new THREE.PlaneGeometry(17, 5), [7, 2.5, 0], [0, -Math.PI / 2, 0]); B.add(wallM, new THREE.PlaneGeometry(17, 5), [0, 2.5, 7.5], [0, Math.PI, 0]);
  const red = std({ color: 0xa8231a, roughness: 0.35, metalness: 0.2 }), dark = lib.dark, wood = std({ color: 0x7d5a3a, roughness: 0.7 }), led = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5.1, 5.4) }), warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.6, 2.2) });
  // tool chest, bench, shelves, tyres, compressor
  B.add(red, rbox(1.5, 1.0, 0.55, 0.02), [-2.9, 0.62, -4.2]); for (let i = 0; i < 5; i++) { B.add(red, rbox(1.4, 0.155, 0.03, 0.008), [-2.9, 0.25 + i * 0.18, -3.915]); B.add(lib.chrome, rbox(1.1, 0.018, 0.03, 0.006), [-2.9, 0.3 + i * 0.18, -3.89]); } B.add(dark, rbox(1.54, 0.04, 0.6, 0.01), [-2.9, 1.14, -4.2]);
  B.add(wood, rbox(2.6, 0.07, 0.75, 0.01), [1.8, 0.92, -4.15]); for (const x of [0.6, 3.0]) B.add(dark, rbox(0.07, 0.9, 0.6, 0.01), [x, 0.45, -4.15]); B.add(wood, rbox(2.5, 0.03, 0.6, 0.005), [1.8, 0.3, -4.15]); B.add(lib.dark, rbox(0.2, 0.16, 0.3, 0.02), [2.7, 1.03, -4.05]); B.add(lib.alu, rod([2.7, 1.08, -3.95], [2.7, 1.08, -3.75], 0.02)); for (let i = 0; i < 5; i++) B.add([lib.dark, red, lib.alu, lib.white, lib.gold][i], new THREE.CylinderGeometry(0.05, 0.05, 0.19, 20), [0.8 + i * 0.13, 1.05, -4.35]);
  const board = std({ color: 0x2c3036, roughness: 0.8 }); B.add(board, rbox(2.6, 1.1, 0.04, 0.01), [1.8, 1.85, -4.56]); for (let i = 0; i < 12; i++) { const x = 0.7 + i * 0.2, l = 0.2 + (i * 7 % 5) * 0.05; B.add(lib.chrome, rbox(0.022, l, 0.012, 0.005), [x, 2.15 - l / 2, -4.52]); B.add(lib.chrome, new THREE.TorusGeometry(0.02, 0.008, 8, 16), [x, 2.16, -4.52]); B.add(i % 3 ? lib.chrome : red, rbox(0.03, 0.13, 0.03, 0.01), [x, 1.52, -4.52]); }
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) B.add(lib.rubber, turn([[0.2, -0.05], [0.27, -0.06], [0.31, 0], [0.27, 0.06], [0.2, 0.05]], 40).rotateZ(Math.PI / 2), [4.6 + j * 0.66, 0.07 + i * 0.13, -4.1 + (j % 2) * 0.1]);
  const door = std({ color: 0x757b80, metalness: 0.5, roughness: 0.5 }); for (let i = 0; i < 22; i++) B.add(door, rbox(3.6, 0.125, 0.05, 0.015, 2), [-6.0 + 0.0, 0.09 + i * 0.135, 1.5], [0, Math.PI / 2, 0]);
  for (const x of [-3, 0, 3]) { B.add(led, rbox(0.1, 0.04, 6.5, 0.01), [x, 3.9, 0]); B.add(dark, rbox(0.16, 0.05, 6.6, 0.01), [x, 3.94, 0]); } B.add(warm, rbox(2.5, 0.03, 0.05, 0.01), [1.8, 2.55, -4.5]);
  const sign = std({ map: tex(canvas(1024, 256, c => { c.fillStyle = '#e8e4da'; c.fillRect(0, 0, 1024, 256); c.fillStyle = '#c9281a'; c.fillRect(0, 0, 1024, 26); c.fillRect(0, 230, 1024, 26); c.fillStyle = '#16171a'; c.font = '900 190px "Big Shoulders Display","Arial Narrow",Impact,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('STUNT LOT', 512, 134, 930); })), roughness: 0.5 }); B.add(sign, new THREE.PlaneGeometry(2.6, 0.65), [-2.7, 2.35, -4.57]);
  B.into(scene);
  // turntable-style platform ring
  const pl = new Build(); pl.add(shiny(new THREE.MeshPhysicalMaterial({ color: 0x0c0d0f, roughness: 0.3, side: THREE.DoubleSide }), '1.', '.8', 'vec2(0.)', '.16'), turn([[0, 0.02], [1.38, 0.02], [1.4, 0.012], [1.4, 0]], 96).rotateZ(Math.PI / 2)); pl.add(red, turn([[1.33, 0.0215], [1.355, 0.0215]], 96).rotateZ(Math.PI / 2)); const plG = new THREE.Group(); pl.into(plG); scene.add(plG);
  const spot = (x, y, z, i, col, a = 0.55, sh = false) => { const l = new THREE.SpotLight(col, i, 14, a, 0.7, 1.6); l.position.set(x, y, z); l.target.position.set(0, 0.6, 0); if (sh) { l.castShadow = true; l.shadow.mapSize.set(big ? 2048 : 1024, big ? 2048 : 1024); l.shadow.bias = -0.0003; l.shadow.normalBias = 0.012; l.shadow.radius = 5; l.shadow.camera.near = 1; l.shadow.camera.far = 9; } scene.add(l, l.target); };
  spot(1.6, 4.4, 2.8, 95, 0xfff2e2, 0.62, true); spot(-3.6, 3.4, 1.8, 34, 0xbfd4ff, 0.6); spot(0.5, 3.4, -3.6, 50, 0xffd2a4, 0.62); const p = new THREE.PointLight(0xffc48a, 7, 6, 1.8); p.position.set(1.8, 2.3, -3.9); scene.add(p); scene.add(new THREE.HemisphereLight(0xaab6c8, 0x35302a, 0.4));
  // light rig used only to bake reflections
  const rig = new THREE.Scene(); rig.background = new THREE.Color(0x0b0c0e); const bx = (w, h, d, x, y, z, k, c = 0xffffff) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); rig.add(m); }; bx(1.3, 0.1, 8, -2.6, 3.9, 0, 9); bx(0.5, 0.1, 8, 0, 4, 0, 11); bx(1.3, 0.1, 8, 2.6, 3.9, 0, 9); bx(0.1, 2.4, 1.0, -5.5, 1.6, 2.6, 5, 0xc4d6ff); bx(0.1, 2.4, 1.0, 5.5, 1.6, 2.6, 5, 0xffe9cf); bx(3, 0.5, 0.1, 0, 2.6, 6, 3); bx(14, 0.05, 14, 0, -0.5, 0, 0.12, 0xb9b2a8); bx(14, 5, 0.1, 0, 2, -6.5, 0.10); bx(3, 0.12, 0.1, 1.8, 2.5, -5, 6, 0xffb877); bx(14, 5, 0.1, 0, 2, 7, 0.08);
  return { scene, rig, hide: [floor, plG], mirY: 0.02 };
}
