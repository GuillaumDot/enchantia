// www/src/gfx_postfx.js — Post-FX par Tier : 0 = ACES ; 1 = ACES + vignette ; 2 = ACES + vignette + bloom sélectif (seuil 0.88, force 0.35).
import * as THREE from '../vendor/three.module.min.js';

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const BRIGHT = `uniform sampler2D tSrc; uniform float uTh; varying vec2 vUv;
void main() { vec3 c = texture2D(tSrc, vUv).rgb; float l = dot(c, vec3(.2126, .7152, .0722)); gl_FragColor = vec4(c * smoothstep(uTh, uTh + .25, l), 1.); }`;
const BLUR = `uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main() { vec3 c = texture2D(tSrc, vUv).rgb * .2270;
  c += (texture2D(tSrc, vUv + uDir * 1.3846).rgb + texture2D(tSrc, vUv - uDir * 1.3846).rgb) * .3162;
  c += (texture2D(tSrc, vUv + uDir * 3.2308).rgb + texture2D(tSrc, vUv - uDir * 3.2308).rgb) * .0703; gl_FragColor = vec4(c, 1.); }`;
const COMP = `uniform sampler2D tSrc, tBloom; uniform float uStr; varying vec2 vUv;
void main() { vec3 c = texture2D(tSrc, vUv).rgb + texture2D(tBloom, vUv).rgb * uStr;
  vec2 d = vUv - .5; c *= 1. - smoothstep(.45, .85, length(d * vec2(1.25, 1.))) * .55;
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function vignetteDom(on) { // vignette CSS (Tier 1) : coût GPU nul sur iPhone
  if (typeof document === 'undefined') return;
  let v = document.getElementById('enc-vignette');
  if (!v && on) {
    v = document.createElement('div'); v.id = 'enc-vignette';
    v.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:1;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 55%,rgba(0,0,0,.55) 100%)';
    document.body.appendChild(v);
  }
  if (v) v.style.display = on ? 'block' : 'none';
}

export function createPostFx(ctx, tier) {
  if (ctx.post) { ctx.post.dispose(); ctx.post = null; }
  vignetteDom(tier === 1);
  if (tier < 2) return null;
  const r = ctx.renderer, ext = r.extensions;
  const type = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const rtScene = new THREE.WebGLRenderTarget(1, 1, { type, samples: 4, stencilBuffer: true }); // pochoir des corps (gfx_passes)
  const rtA = new THREE.WebGLRenderTarget(1, 1, { type }), rtB = new THREE.WebGLRenderTarget(1, 1, { type });
  const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
  const bright = mk(BRIGHT, { tSrc: { value: null }, uTh: { value: 0.88 } });
  const blur = mk(BLUR, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
  const comp = mk(COMP, { tSrc: { value: rtScene.texture }, tBloom: { value: rtA.texture }, uStr: { value: 0.35 } });
  comp.toneMapped = true;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bright), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false; qs.add(quad);
  const size = new THREE.Vector2();
  const pass = (mat, target) => { quad.material = mat; r.setRenderTarget(target); r.render(qs, qc); };
  const post = {
    render(draw) { // draw() = rendu multi-passes de la scène (X-Ray inclus)
      r.getDrawingBufferSize(size);
      if (rtScene.width !== size.x || rtScene.height !== size.y) { rtScene.setSize(size.x, size.y); rtA.setSize(size.x >> 2, size.y >> 2); rtB.setSize(size.x >> 2, size.y >> 2); }
      r.setRenderTarget(rtScene); draw();
      bright.uniforms.tSrc.value = rtScene.texture; pass(bright, rtA);
      for (let i = 0; i < 2; i++) {
        blur.uniforms.tSrc.value = rtA.texture; blur.uniforms.uDir.value.set(1 / rtA.width, 0); pass(blur, rtB);
        blur.uniforms.tSrc.value = rtB.texture; blur.uniforms.uDir.value.set(0, 1 / rtA.height); pass(blur, rtA);
      }
      pass(comp, null);
    },
    dispose() { rtScene.dispose(); rtA.dispose(); rtB.dispose(); bright.dispose(); blur.dispose(); comp.dispose(); quad.geometry.dispose(); }
  };
  ctx.post = post;
  return post;
}
