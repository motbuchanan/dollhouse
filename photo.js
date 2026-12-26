// Photo mode: adds up many quick frames, each with the sun and a patch of sky in a slightly different place.
// The average has soft shadows and shaded corners, so a saved picture looks better than the moving view.
import * as THREE from './three-kit.js';

const { FullScreenQuad } = THREE;

// Halton sequence: evenly spread sample points.
function halton(index, base) {
  let result = 0, f = 1 / base, i = index;
  while (i > 0) { result += f * (i % base); i = Math.floor(i / base); f /= base; }
  return result;
}

const QUAD_VERTEX = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BLEND_FRAGMENT = `
  uniform sampler2D tFrame; uniform float uWeight; varying vec2 vUv;
  void main() { gl_FragColor = vec4(texture2D(tFrame, vUv).rgb, uWeight); }`;

const FINAL_FRAGMENT = `
  uniform sampler2D tAccum; uniform vec2 uRes;
  uniform float uExposure, uFocusY, uFocusBand, uMaxBlur, uVignette, uSaturation, uContrast;
  varying vec2 vUv;
  // Khronos PBR Neutral tone mapper: keeps colours true, only rolls off the brightest highlights.
  vec3 neutral(vec3 color) {
    const float startCompression = 0.76; const float desaturation = 0.15;
    float x = min(color.r, min(color.g, color.b));
    float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
    color -= offset;
    float peak = max(color.r, max(color.g, color.b));
    if (peak < startCompression) return color;
    float d = 1.0 - startCompression;
    float newPeak = 1.0 - d * d / (peak + d - startCompression);
    color *= newPeak / peak;
    float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
    return mix(color, vec3(newPeak), g);
  }
  vec3 toSrgb(vec3 c) { return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    // tilt-shift: sharp in a band across the middle, softly blurred toward top and bottom (the "miniature" look)
    float blur = uMaxBlur * smoothstep(uFocusBand, uFocusBand + 0.32, abs(vUv.y - uFocusY));
    vec3 col = vec3(0.0);
    for (int i = 0; i < 40; i++) {
      float fi = float(i);
      float r = sqrt((fi + 0.5) / 40.0) * blur;
      float a = fi * 2.39996323;
      col += texture2D(tAccum, vUv + vec2(cos(a), sin(a)) * r / uRes).rgb;
    }
    col = neutral(col / 40.0 * uExposure);
    col = (col - 0.5) * uContrast + 0.5;
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(luma), col, uSaturation);
    vec2 q = vUv - 0.5;
    col *= 1.0 - uVignette * dot(q, q);
    col = toSrgb(clamp(col, 0.0, 1.0));
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
  }`;

const LOOK_DEFAULTS = {
  sunDir: [-0.52, 0.72, 0.46], sunColor: '#fff0d8', sunIntensity: 3.1, sunSoftDeg: 2.6,
  skyZenith: '#bcd8ff', skyHorizon: '#fff3e2', skyIntensity: 2.3,
  fillSky: '#ffffff', fillGround: '#e9cfae', fillIntensity: 0.95,
  background: '#f4ead9', center: [0, 3, 0], radius: 21,
  exposure: 1.0, focusY: 0.5, focusBand: 0.2, maxBlur: 7, vignette: 0.32, saturation: 0.94, contrast: 1.0,
};

export class PhotoRenderer {
  constructor(renderer, scene, camera, look) {
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.look = { ...LOOK_DEFAULTS, ...look };
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.width = size.x; this.height = size.y;
    this.frameRT = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: true });
    this.accumRT = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false });
    this.blendQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tFrame: { value: this.frameRT.texture }, uWeight: { value: 1 } },
      vertexShader: QUAD_VERTEX, fragmentShader: BLEND_FRAGMENT,
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    }));
    const L = this.look;
    this.finalQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: {
        tAccum: { value: this.accumRT.texture }, uRes: { value: size.clone() }, uExposure: { value: L.exposure },
        uFocusY: { value: L.focusY }, uFocusBand: { value: L.focusBand }, uMaxBlur: { value: L.maxBlur },
        uVignette: { value: L.vignette }, uSaturation: { value: L.saturation }, uContrast: { value: L.contrast },
      },
      vertexShader: QUAD_VERTEX, fragmentShader: FINAL_FRAGMENT, depthTest: false, depthWrite: false, toneMapped: false,
    }));
    this.makeLights();
  }

  makeLights() {
    const L = this.look;
    this.center = new THREE.Vector3(...L.center);
    this.sun = this.shadowLight(L.sunColor, L.sunIntensity, 2048);
    this.sky = this.shadowLight('#ffffff', L.skyIntensity, 1024);
    this.fill = new THREE.HemisphereLight(L.fillSky, L.fillGround, L.fillIntensity);
    this.scene.add(this.fill);
    this.sunBase = new THREE.Vector3(...L.sunDir).normalize();
    this.sunSide = new THREE.Vector3().crossVectors(this.sunBase, new THREE.Vector3(0, 1, 0)).normalize();
    this.sunUp = new THREE.Vector3().crossVectors(this.sunSide, this.sunBase).normalize();
  }

  shadowLight(color, intensity, mapSize) {
    const light = new THREE.DirectionalLight(color, intensity);
    const R = this.look.radius;
    light.castShadow = true;
    light.shadow.mapSize.set(mapSize, mapSize);
    Object.assign(light.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: R * 4 });
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.bias = -0.0004; light.shadow.normalBias = 0.045;
    light.target.position.copy(this.center);
    this.scene.add(light, light.target);
    return light;
  }

  // Moves the sun a little inside its disc, and points the sky light at a new patch of sky.
  aimLights(i) {
    const L = this.look, R = L.radius;
    const spread = Math.tan(THREE.MathUtils.degToRad(L.sunSoftDeg)) * Math.sqrt(halton(i + 1, 2));
    const turn = Math.PI * 2 * halton(i + 1, 3);
    const sunDir = this.sunBase.clone().addScaledVector(this.sunSide, Math.cos(turn) * spread).addScaledVector(this.sunUp, Math.sin(turn) * spread).normalize();
    this.sun.position.copy(this.center).addScaledVector(sunDir, R * 2);
    const up = 0.07 + 0.93 * halton(i + 1, 5), around = Math.PI * 2 * halton(i + 1, 7), flat = Math.sqrt(1 - up * up);
    this.sky.position.copy(this.center).addScaledVector(new THREE.Vector3(Math.cos(around) * flat, up, Math.sin(around) * flat), R * 2);
    this.sky.color.set(L.skyHorizon).lerp(new THREE.Color(L.skyZenith), up);
  }

  renderSample(i) {
    const r = this.renderer;
    this.aimLights(i);
    this.camera.setViewOffset(this.width, this.height, halton(i + 1, 11) - 0.5, halton(i + 1, 13) - 0.5, this.width, this.height);
    r.setRenderTarget(this.frameRT);
    r.setClearColor(this.look.background, 1);
    r.clear();
    r.render(this.scene, this.camera);
    r.setRenderTarget(this.accumRT);
    this.blendQuad.material.uniforms.uWeight.value = 1 / (i + 1);
    this.blendQuad.render(r);
  }

  present() {
    this.camera.clearViewOffset();
    this.renderer.setRenderTarget(null);
    this.finalQuad.render(this.renderer);
  }

  async render(samples, onProgress) {
    this.renderer.autoClear = false;
    for (let i = 0; i < samples; i++) {
      this.renderSample(i);
      if (i % 8 === 7) { if (onProgress) onProgress(i + 1); await new Promise(resolve => setTimeout(resolve, 0)); }
    }
    this.present();
    this.renderer.autoClear = true;
  }

  dispose() {
    for (const light of [this.sun, this.sky]) { this.scene.remove(light, light.target); light.dispose(); }
    this.scene.remove(this.fill);
    this.frameRT.dispose(); this.accumRT.dispose();
    this.blendQuad.material.dispose(); this.finalQuad.material.dispose();
  }
}
