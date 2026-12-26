// Mud that builds up on clothes, skin, helmet and bike. One amount (0 clean, 1 caked) drives every surface that shares it:
// first a film of dust, then fine spray, then splats, and in the end thick patches.
import * as THREE from 'three';
export const makeMud = (v = 0) => ({ uMud: { value: v }, uMudW: { value: 0 } }); // amount, wetness

const PARS = /* glsl */`
varying vec3 vMu; varying float vMuW; uniform float uMud,uMudW,uMudK;
float mh(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float mn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(mh(i),mh(i+vec3(1,0,0)),f.x),mix(mh(i+vec3(0,1,0)),mh(i+vec3(1,1,0)),f.x),f.y),mix(mix(mh(i+vec3(0,0,1)),mh(i+vec3(1,0,1)),f.x),mix(mh(i+vec3(0,1,1)),mh(i+vec3(1,1,1)),f.x),f.y),f.z);}
// round drops in a 3D grid; more cells get one, and they get bigger, as c grows
float md(vec3 p,float c){vec3 i=floor(p-.5),f=p-i;float r=0.;for(int x=0;x<=1;x++)for(int y=0;y<=1;y++)for(int z=0;z<=1;z++){vec3 g=vec3(x,y,z),q=i+g;float h=mh(q);if(h>c)continue;vec3 o=vec3(mh(q+7.1),mh(q+19.7),mh(q+41.3))*.44+.28;float R=(.14+.34*mh(q+63.9))*(.55+.45*smoothstep(0.,.3,c-h)),d=length(g+o-f);r=max(r,1.-smoothstep(R*.72,R,d));}return r;}
`;
// how: k = how much this surface catches, tube = the mesh is a sleeve/leg/jacket tube whose uv runs round and along it
export function muddy(m, mud, { k = 1, tube = '', chassis = false } = {}) {
  if (!m || m.userData.mud || m.isMeshBasicMaterial || m.isShaderMaterial) return m; m.userData.mud = true;
  const before = m.onBeforeCompile, own = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey : () => before.toString(), glass = m.transparent, uK = { value: k };
  const place = tube ? 'vMu=vec3(cos(uv.x*6.2832)*.13,uv.y*.55,sin(uv.x*6.2832)*.13);' : 'vMu=position;';
  const weight = { jacket: 'vMuW=.92-.26*sin(uv.x*6.2832)+.30*(1.-uv.y);', arm: 'vMuW=.8+.4*uv.y;', leg: 'vMuW=.85+.45*uv.y;' }[tube] || (chassis ? 'vMuW=1.22-.5*smoothstep(.25,1.,position.y);' : 'vMuW=1.;');
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); s.uniforms.uMud = mud.uMud; s.uniforms.uMudW = mud.uMudW; s.uniforms.uMudK = uK;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMu; varying float vMuW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + place + weight);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS).replace('#include <lights_physical_fragment>', /* glsl */`
      float mudA=0.;
      if(uMud>.004){
        float a=clamp(uMud*uMudK*vMuW,0.,1.15),n1=mn(vMu*9.+3.),n2=mn(vMu*31.),n3=mn(vMu*95.),fb=n1*.5+n2*.32+n3*.18;
        vec3 q=vMu+(vec3(n2,n3,n1)-.5)*.012;
        float film=smoothstep(0.,.62,a)*(.24+.6*smoothstep(.25,.75,fb))${glass ? '*.35' : ''};
        float spray=md(vMu*92.+n1*2.,sqrt(a)*.6),drops=md(q*34.,pow(max(0.,a-.03),.7)*.6),blobs=md(q*13.+5.,max(0.,a-.12)*.72);
        float cake=smoothstep(.0,.10,fb-(.98-a*.68))${glass ? '*.5' : ''};
        float thick=max(max(spray*.55,drops*.85),max(blobs,cake));
        float wet=clamp(uMudW*(.35+.9*n1),0.,1.);
        vec3 dry=mix(vec3(.225,.135,.07),vec3(.32,.205,.115),n3),fresh=mix(vec3(.125,.066,.029),vec3(.19,.108,.052),n3);
        vec3 mc=mix(dry*(.66+.34*n2),fresh,.25+.6*wet);
        diffuseColor.rgb=mix(diffuseColor.rgb,dry*.85,film*(1.-.3*wet)); diffuseColor.rgb=mix(diffuseColor.rgb,mc,thick*.94);
        mudA=max(film*.8,thick); ${glass ? 'diffuseColor.a=max(diffuseColor.a,max(film*.55,thick*.96));' : ''}
        roughnessFactor=mix(roughnessFactor,mix(.94,.34,wet*thick),mudA); metalnessFactor*=1.-mudA;
        float hh=(drops*.0010+blobs*.0024+cake*(.0022+.0030*n2)+thick*n3*.0009)*smoothstep(.006,.0015,length(fwidth(vMu)));
        vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),r1=cross(py,normal),r2=cross(normal,px);float dt=dot(px,r1);
        normal=normalize(abs(dt)*normal-sign(dt)*(dFdx(hh)*r1+dFdy(hh)*r2)+1e-12);
      }
      #include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat*=1.-mudA;
      #endif
      #ifdef USE_SHEEN
        material.sheenColor*=1.-mudA;
      #endif`);
  };
  m.customProgramCacheKey = () => own.call(m) + '|mud' + tube + chassis + glass; m.needsUpdate = true; return m;
}
// Everything on a bike. Parts that use materials shared between bikes get copies of their own, so only this bike gets dirty.
export function muddyBike(bike, mud, lib, copy = true) {
  const shared = new Set(Object.values(lib)), own = new Map();
  const one = (m, chassis) => { if (!m || m.isMeshBasicMaterial || m.isShaderMaterial) return m; const glow = m.emissive && m.emissiveIntensity > 0 && m.emissive.getHex() > 0; if (shared.has(m)) { if (!copy) return m; const key = m.uuid + chassis; if (!own.has(key)) { const c = m.clone(); c.userData = {}; own.set(key, muddy(c, mud, { k: glow ? 0.5 : 0.95, chassis })); } return own.get(key); } return muddy(m, mud, { k: glow ? 0.5 : 0.95, chassis }); };
  bike.root.traverse(o => { if (!o.isMesh || o.userData.rider) return; let c = true; for (let p = o.parent; p && p !== bike.chassis && p !== bike.root; p = p.parent) if (Math.abs(p.position.y) > 0.05) c = false; o.material = Array.isArray(o.material) ? o.material.map(m => one(m, c)) : one(o.material, c); });
}
