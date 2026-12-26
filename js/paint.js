// Paint shader shared by helmets and bikes: patterns, finishes, flakes, carbon weave and number decals,
// all evaluated per pixel in object space so edges stay sharp at any zoom.
import * as THREE from 'three';
import { canvas, tex } from './textures.js';

export const PATTERNS = ['Solid', 'Centre stripe', 'Twin stripes', 'Half and half', 'Two-tone', 'Checkers', 'Flames', 'Lightning', 'Camo', 'Dots', 'Sunburst', 'Scales', 'Drips'];
export const FINISHES = ['Gloss', 'Matte', 'Metal flake', 'Candy pearl', 'Carbon', 'Chrome'];

const GLSL = /* glsl */`
uniform vec3 uC1,uC2,uC3; uniform int uPat,uFin; uniform float uK,uScale; uniform vec3 uOff; uniform sampler2D uDecal; uniform float uDecalOn;
varying vec3 vOP; varying vec3 vON;
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float ed(float d){float w=fwidth(d)*.75+1e-5;return smoothstep(-w,w,d);}
float tri(float x){return abs(fract(x)-.5)*2.;}
vec3 paint(vec3 p){
 float a=0.,b=0.; float ax=abs(p.x);
 #ifdef HELMET
 vec2 q=vec2(atan(p.x,p.z)*1.2,p.y*1.15);
 #else
 vec2 q=vec2(p.z,p.y);
 #endif
 if(uPat==1){a=ed(.26-ax);b=ed(.34-ax)*(1.-ed(.29-ax));}
 else if(uPat==2){a=ed(.27-ax)*ed(ax-.07);b=ed(.33-ax)*(1.-ed(.30-ax));}
 else if(uPat==3){a=ed(p.x);b=ed(.035-ax);}
 else if(uPat==4){float d=p.y+.12-.28*p.z+.10*sin(p.z*3.);a=ed(-d);b=ed(.03-abs(d-.05));}
 else if(uPat==5){vec2 g=q*3.6;float s=sin(g.x*3.14159)*sin(g.y*3.14159);a=ed(s);}
 else if(uPat==6){float y=p.y*4.2;float t=pow(tri(y*.5+.22*sin(p.z*5.+y)),.75)*1.05+.35*vn(vec3(p.x*2.,y*.7,p.z*2.));float d=p.z*1.0+t-1.0;a=ed(d-.09);b=ed(d)*(1.-ed(d-.09));}
 else if(uPat==7){float d=p.y-.08+.34*(tri(p.z*1.15+.2)-.5)+.12*(tri(p.z*3.45)-.5);a=ed(.17-abs(d));b=ed(.225-abs(d))*(1.-a);}
 else if(uPat==8){float n=vn(p*3.1)*.6+vn(p*6.7+9.)*.4,m=vn(p*3.3+40.)*.6+vn(p*7.1+20.)*.4;a=ed(n-.52);b=ed(m-.6);}
 else if(uPat==9){vec2 g=q*4.2;g.x+=.5*mod(floor(g.y),2.);vec2 f=fract(g)-.5;a=ed(.27-length(f));b=ed(.34-length(f))*(1.-a);}
 else if(uPat==10){float t=atan(p.y-.05,p.x);a=ed(sin(t*9.));b=ed(.42-length(p.xy-vec2(0.,.05)))*ed(-p.z);}
 else if(uPat==11){vec2 g=q*5.;float r=floor(g.y);float bb=0.;for(int k=0;k<2;k++){float y=r+float(k);vec2 c=vec2(floor(g.x-.5*mod(y,2.))+.5+.5*mod(y,2.),y+.0);float d=length((g-c)*vec2(1.,.75));if(k==0||d<.72){bb=d;}}a=ed(sin(bb*8.)-.1);b=ed(.18-bb);}
 else if(uPat==12){float c=q.x*3.2;float n=vn(vec3(floor(c)*3.7,1.3,2.));float w=abs(fract(c)-.5);float d=p.y-.35+n*.75+pow(w*2.,3.)*.55;a=ed(d);b=ed(d+.06)*(1.-a);}
 vec3 c=mix(uC1,uC2,a);c=mix(c,uC3,b);
 return c;}
`;
export function paintMaterial({ helmet = false, scale = 1, off = [0, 0, 0] } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ clearcoat: 1, side: THREE.DoubleSide });
  const u = m.userData.u = {
    uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uC3: { value: new THREE.Color() }, uPat: { value: 0 }, uFin: { value: 0 }, uK: { value: 1 },
    uScale: { value: scale }, uOff: { value: new THREE.Vector3(...off) }, uDecal: { value: null }, uDecalOn: { value: 0 }, uPort: { value: new THREE.Vector4(1.2, 0.15, 0.35, 3) }, uOpen: { value: 0 },
  };
  if (helmet) m.defines = { ...m.defines, HELMET: 1 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP=position;vON=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL + (helmet ? PORT : ''))
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + (helmet ? 'if(port(vOP)<1.) discard;' : ''))
      .replace('#include <color_fragment>', /* glsl */`
        vec3 pp=(vOP-uOff)/uScale; vec3 pc=paint(pp);
        if(uDecalOn>.5){
          #ifdef HELMET
          vec2 du=vec2(-sign(vOP.x)*(pp.z+.36),pp.y-.04)/vec2(.62,.62)+.5; float dm=step(.55,abs(vOP.x/.128));
          #else
          vec2 du=vec2(-sign(vOP.x)*pp.z,pp.y)/.8+.5; float dm=step(.6,abs(normalize(vON).x));
          #endif
          if(du.x>0.&&du.x<1.&&du.y>0.&&du.y<1.){vec4 dc=texture2D(uDecal,du);pc=mix(pc,dc.rgb,dc.a*dm);}
        }
        float weave=0.;
        if(uFin==4){vec2 w=vec2(vOP.x+vOP.z,vOP.y+vOP.z*.35)*260.;vec2 c=floor(w);float o=mod(c.x+floor(c.y*.5)*1.,4.)<2.?0.:1.;weave=o;vec2 f=fract(w);pc*=mix(.16,.42,o)*(.75+.25*sin((o>.5?f.x:f.y)*6.283));}
        diffuseColor.rgb=pc;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(uFin==4) roughnessFactor=mix(.28,.6,weave);')
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        if(uFin==2){vec3 c=floor(vOP*1500.);vec3 r=vec3(h31(c),h31(c+17.),h31(c+43.))-.5;float fd=1.-smoothstep(.0004,.0025,length(fwidth(vOP)));normal=normalize(normal+r*.62*fd);}`);
  };
  m.customProgramCacheKey = () => 'paint' + helmet;
  return m;
}
export const PORT = /* glsl */`
uniform vec4 uPort; uniform float uOpen;
float port(vec3 p){vec3 q=p/vec3(.128,.140,.152);float az=abs(atan(q.x,q.z)),el=atan(q.y,length(q.xz));
 float ey=el-uPort.y; if(uOpen>.5&&ey<0.) ey*=.0;
 float d=pow(pow(az/uPort.x,uPort.w)+pow(abs(ey)/uPort.z,uPort.w),1./uPort.w);
 return d;}
`;
export function setPaint(m, { c1, c2, c3, pattern, finish }) {
  const u = m.userData.u; u.uC1.value.set(c1); u.uC2.value.set(c2); u.uC3.value.set(c3); u.uPat.value = pattern; u.uFin.value = finish;
  const F = [[0, 0.42, 1, 0.03, 0], [0, 0.62, 0, 0.3, 0], [0.75, 0.32, 1, 0.03, 0], [0.55, 0.28, 1, 0.02, 1], [0.25, 0.4, 1, 0.03, 0], [1, 0.05, 0, 0, 0]][finish];
  m.metalness = F[0]; m.roughness = F[1]; m.clearcoat = F[2]; m.clearcoatRoughness = F[3]; m.iridescence = F[4] * 0.7; m.iridescenceIOR = 1.7; m.iridescenceThicknessRange = [180, 420];
  m.needsUpdate = true;
}
export function decalTexture(text, ink, plate, bg) {
  const t = tex(canvas(512, 512, (c, n) => {
    c.clearRect(0, 0, n, n); if (bg) { c.fillStyle = bg; c.fillRect(0, 0, n, n); } if (!text) return; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    let s = 330; do { c.font = `italic 900 ${s}px "Big Shoulders Display","Arial Narrow",Impact,sans-serif`; s -= 10; } while (c.measureText(text).width > 440 && s > 60);
    c.strokeStyle = plate; c.lineWidth = Math.max(18, s * 0.11); c.strokeText(text, 256, 268); c.fillStyle = ink; c.fillText(text, 256, 268);
  })); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
