// Real reflections on flat ground: the scene is drawn once more from below and laid over wet or polished surfaces.
import * as THREE from 'three';

export const MIR = { uMir: { value: null }, uMirRes: { value: new THREE.Vector2(1, 1) }, uMirOn: { value: 0 } };
export const MIR_PARS = 'uniform sampler2D uMir; uniform vec2 uMirRes; uniform float uMirOn;\nvec3 mirror(vec2 off,float lod){vec2 q=gl_FragCoord.xy/uMirRes; q.x=1.-q.x; q+=off; vec3 s=vec3(0.); float r=pow(2.,lod)*1.1; vec2 px=r/vec2(textureSize(uMir,0)); s+=textureLod(uMir,q,lod).rgb*2.; s+=textureLod(uMir,q+px*vec2(1.,.4),lod).rgb; s+=textureLod(uMir,q+px*vec2(-1.,-.4),lod).rgb; s+=textureLod(uMir,q+px*vec2(-.4,1.),lod).rgb; s+=textureLod(uMir,q+px*vec2(.4,-1.),lod).rgb; return min(s/6.,vec3(6.));}\n';
// mask: how much of the surface mirrors, gloss: strength at a steep angle
export const mirrorLight = (mask, lod, off = 'vec2(0.)', gloss = '.03') => `
{ float mk=(${mask})*uMirOn; if(mk>.003){ float nv=clamp(dot(normalize(vViewPosition),normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz)),0.,1.); float fr=${gloss}+(1.-${gloss})*pow(1.-nv,5.); vec3 mc=mirror(${off},${lod});
 reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,mc*fr,mk); reflectedLight.indirectDiffuse*=1.-mk*fr*.8; } }
`;

export function makeMirror(renderer) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), vc = new THREE.PerspectiveCamera(); vc.matrixAutoUpdate = vc.matrixWorldAutoUpdate = false; MIR.uMir.value = rt.texture;
  const r = new THREE.Vector3(), u = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), size = new THREE.Vector2();
  return {
    rt, resize(w, h, k) { rt.setSize(Math.max(4, Math.round(w * k)), Math.max(4, Math.round(h * k))); MIR.uMirRes.value.set(w, h); },
    render(scene, cam, y, hide) {
      cam.updateMatrixWorld(); cam.matrixWorld.extractBasis(r, u, b); p.setFromMatrixPosition(cam.matrixWorld); if (p.y <= y + 0.02) { MIR.uMirOn.value = 0; return; }
      r.y *= -1; r.negate(); u.y *= -1; b.y *= -1; p.y = 2 * y - p.y; vc.matrixWorld.makeBasis(r, u, b).setPosition(p); vc.matrixWorldInverse.copy(vc.matrixWorld).invert(); vc.matrix.copy(vc.matrixWorld);
      vc.projectionMatrix.copy(cam.projectionMatrix); vc.projectionMatrix.elements[8] *= -1; vc.projectionMatrixInverse.copy(vc.projectionMatrix).invert(); vc.near = cam.near; vc.far = cam.far;
      const was = hide.map(o => o.visible), au = renderer.shadowMap.autoUpdate, ac = renderer.autoClear; hide.forEach(o => o.visible = false); MIR.uMirOn.value = 0; renderer.shadowMap.autoUpdate = false; renderer.autoClear = true;
      renderer.setRenderTarget(rt); renderer.render(scene, vc); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = au; renderer.autoClear = ac; hide.forEach((o, i) => o.visible = was[i]); MIR.uMirOn.value = 1; void size;
    },
  };
}
