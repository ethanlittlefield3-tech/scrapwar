// ---------- post: HDR scene, bloom on glowing things only, tone map and a light grade ----------
// high: full bloom and 4x MSAA. med: bloom at half size. low: no post, the renderer tone maps directly.
const POST = { comp: null, rp: null, bloom: null, fin: null, ok: null, w: 0, h: 0, pr: 0, q: '', v: new THREE.Vector2() };
const HDR_GLOW = 4; // glowing materials sit this far above lit surfaces so only they cross the bloom threshold
// bright pass keyed on the strongest channel (so red and blue glows bloom too), hue kept, scaled into 0..1 for 8-bit bloom targets
const POST_HP = `uniform sampler2D tDiffuse; uniform float luminosityThreshold, smoothWidth; varying vec2 vUv;
void main() { vec3 c = texture2D(tDiffuse, vUv).rgb; float m = max(c.r, max(c.g, c.b)); float a = smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, m); gl_FragColor = vec4(c / max(m, 1.0) * a, 1.0); }`;
const POST_FIN = {
  uniforms: { tDiffuse: { value: null }, exposure: { value: 1 }, vig: { value: 0.32 }, sat: { value: 1.06 }, lift: { value: new THREE.Vector3(0.0, 0.012, 0.022) }, gain: { value: new THREE.Vector3(1.02, 1.0, 0.97) } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  // same ACES fit as three's ACESFilmicToneMapping, so low (no post) and med/high match; then a cool lift in the shadows, a warm gain on top, vignette, dither, sRGB
  fragmentShader: `uniform sampler2D tDiffuse; uniform float exposure, vig, sat; uniform vec3 lift, gain; varying vec2 vUv;
vec3 fit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 aces(vec3 c) { const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777)); const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602)); c *= exposure / 0.6; return clamp(O * fit(I * c), 0.0, 1.0); }
vec3 srgb(vec3 c) { return mix(pow(c, vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
void main() {
  vec3 c = aces(texture2D(tDiffuse, vUv).rgb);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(l), c, sat), 0.0);
  c = c * gain + lift * (1.0 - c);
  vec2 d = vUv - 0.5; c *= 1.0 - vig * smoothstep(0.12, 0.62, dot(d, d) * 1.6);
  c = srgb(clamp(c, 0.0, 1.0)) + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`
};
function postSupported() {
  if (POST.ok !== null) return POST.ok;
  const r = R.r; POST.ok = !!(r.capabilities.isWebGL2 && r.extensions.has('EXT_color_buffer_float') && THREE.EffectComposer && THREE.UnrealBloomPass && THREE.WebGLMultisampleRenderTarget);
  return POST.ok;
}
function postFree() {
  if (!POST.comp) return;
  POST.comp.renderTarget1.dispose(); POST.comp.renderTarget2.dispose(); POST.bloom.dispose(); POST.fin.material.dispose();
  POST.comp = POST.rp = POST.bloom = POST.fin = null; POST.w = 0;
}
function postBuild() {
  const rt = new THREE.WebGLMultisampleRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: THREE.HalfFloatType });
  rt.samples = 4;
  const c = new THREE.EffectComposer(R.r, rt);
  POST.rp = new THREE.RenderPass(null, null); c.addPass(POST.rp);
  // strength, radius, threshold: subtle, and only HDR glows (HDR_GLOW) cross it
  POST.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.45, 1.9);
  POST.bloom.highPassUniforms.smoothWidth.value = 0.9; POST.bloom.materialHighPassFilter.fragmentShader = POST_HP; POST.bloom.materialHighPassFilter.needsUpdate = true;
  c.addPass(POST.bloom);
  POST.fin = new THREE.ShaderPass(POST_FIN); POST.fin.material.toneMapped = false; POST.fin.needsSwap = false; c.addPass(POST.fin);
  POST.comp = c;
}
// three mixes fog in after tone mapping when drawing straight to the screen, but before it in the HDR chain.
// keep the fog color as authored (a display color) and feed the HDR chain the value that tone maps back to it.
function acesInv(t, e) { t = Math.min(t, 0.98); const a = 1 - 0.983729 * t, b = 0.0245786 - 0.432951 * t, c = -(0.000090537 + 0.238081 * t); return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a) * 0.6 / e; }
function postFog(scene, hdr) {
  const f = scene.fog; if (!f) return;
  const h = f.color.getHex(); if (f.__set === h && f.__hdr === hdr) return;
  if (f.__set !== h) f.__hex = h; // new fog, or someone recolored it
  if (hdr) { const c = new THREE.Color(f.__hex).convertSRGBToLinear(), e = R.r.toneMappingExposure; f.color.setRGB(acesInv(c.r, e), acesInv(c.g, e), acesInv(c.b, e)); } else f.color.setHex(f.__hex);
  f.__set = f.color.getHex(); f.__hdr = hdr;
}
// render a frame: through the post chain on med/high, straight to the screen on low (or when the GPU lacks float targets)
function post(scene, cam) {
  const r = R.r, use = QCUR !== 'low' && postSupported();
  if (!use) { if (POST.comp) postFree(); postFog(scene, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.render(scene, cam); return; }
  if (!POST.comp) postBuild();
  r.toneMapping = THREE.NoToneMapping;
  r.getSize(POST.v); const pr = r.getPixelRatio();
  if (POST.v.x !== POST.w || POST.v.y !== POST.h || pr !== POST.pr || POST.q !== QCUR) {
    POST.w = POST.v.x; POST.h = POST.v.y; POST.pr = pr; POST.q = QCUR;
    POST.comp.setPixelRatio(pr); POST.comp.setSize(POST.w, POST.h);
    if (QCUR === 'med') POST.bloom.setSize(Math.round(POST.w * pr / 2), Math.round(POST.h * pr / 2));
  }
  POST.fin.uniforms.exposure.value = r.toneMappingExposure;
  postFog(scene, true); POST.rp.scene = scene; POST.rp.camera = cam;
  POST.comp.render();
}
