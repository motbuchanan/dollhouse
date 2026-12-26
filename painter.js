// Draws the scene. While anything moves it draws one quick frame at a time. When all is still, frames with
// slightly different light are averaged, which gives soft shadows and shading in the corners.
import * as T from './three-kit.js';
const QUAD = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const ADD = 'uniform sampler2D frame; uniform float weight; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(frame, vUv).rgb, weight); }';
const FINISH = `uniform sampler2D quick, rest; uniform float blend, exposure; varying vec2 vUv;
  vec3 neutral(vec3 c) { float x = min(c.r, min(c.g, c.b)); c -= x < 0.08 ? x - 6.25 * x * x : 0.04; float p = max(c.r, max(c.g, c.b)); if (p < 0.76) return c; float d = 0.24, n = 1.0 - d * d / (p + d - 0.76); c *= n / p; return mix(c, vec3(n), 1.0 - 1.0 / (0.15 * (p - n) + 1.0)); }
  void main() { vec3 c = mix(texture2D(quick, vUv).rgb, texture2D(rest, vUv).rgb, blend); c = neutral(c * exposure); c = (c - 0.5) * 1.03 + 0.5; c = mix(vec3(dot(c, vec3(0.21, 0.72, 0.07))), c, 0.88); vec2 q = vUv - 0.5; c *= 1.0 - 0.3 * dot(q, q); c = clamp(c, 0.0, 1.0);
    c = mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); gl_FragColor = vec4(c, 1.0); }`;
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const SAMPLES = 40, FADE_FROM = 6, FADE_TO = 14, REST_MS = 220, SLOWEST = 27, BACKDROP = '#9aa093';
const QUICK_SKY = [new T.Vector3(.35, .9, .5).normalize(), new T.Vector3(-.2, .75, .85).normalize()];
const LEVELS = [{ sharpness: 2.5, shadow: 2048 }, { sharpness: 2, shadow: 2048 }, { sharpness: 1.6, shadow: 1024 }, { sharpness: 1.25, shadow: 1024 }];

// Sun color and strength, sky strength, room light, backdrop, and how strongly the lamps glow
export const TIMES = {
  morning: { name: 'Morning', sun: '#ffe9cf', power: 4.6, sky: ['#e6ecf2', '#fff3e2'], skyPower: 1.1, fill: .27, room: .34, back: '#a6aca0', out: '#eef4f2', lamps: .12, from: [.55, .75, .5] },
  afternoon: { name: 'Afternoon', sun: '#ffdcae', power: 5, sky: ['#e6ecf2', '#fff0dc'], skyPower: 1.05, fill: .25, room: .32, back: '#9aa093', out: '#e6eeea', lamps: .2, from: [.8, .6, .3] },
  evening: { name: 'Evening', sun: '#ff9a5a', power: 2.3, sky: ['#8f9cc0', '#c79a86'], skyPower: .5, fill: .12, room: .15, back: '#6b6a6e', out: '#e0a27c', lamps: 1, glow: .3, from: [.95, .32, .3] },
  night: { name: 'Night', sun: '#8fa6d8', power: 1.3, sky: ['#4a5a86', '#3f4a70'], skyPower: .7, fill: .16, room: .12, back: '#474a50', out: '#232c44', lamps: 1.3, glow: .6, from: [.5, .8, .35] },
};
const LAMPS = 5;

export class Painter {
  constructor(renderer, scene, camera, query) {
    Object.assign(this, { renderer, scene, camera, level: 1, samples: 0, lastMove: 0, times: [], last: 0, moving: true, live: false, tick: 0, reach: 4.4, time: TIMES.afternoon, SUN: new T.Vector3(.8, .6, .3).normalize() });
    this.sharpness = LEVELS[this.level].sharpness; this.makeLights(); this.makeQuads(); this.makeRoomLight();
    if (query.has('still')) this.sharpness = 1;
  }
  makeLights() {
    const s = this.scene; s.background = new T.Color(BACKDROP); s.fog = new T.Fog(BACKDROP, 62, 118);
    const ground = new T.Mesh(new T.CircleGeometry(120, 48), new T.MeshStandardMaterial({ color: BACKDROP, roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -.3; ground.receiveShadow = true; s.add(ground); this.groundMesh = ground;
    this.sun = this.lamp('#ffdcae', 5); this.skies = [this.lamp('#e6ecf2', 1.05), this.lamp('#fff0dc', 1.05)]; this.fill = new T.HemisphereLight('#ffffff', '#d9c6ab', .25); s.add(this.fill); this.quickLight();
    this.bulbs = Array.from({ length: LAMPS }, () => { const b = new T.PointLight('#ffc98a', 0, 6, 1.7); s.add(b); return b; });
  }
  lamp(color, power) {
    const l = new T.DirectionalLight(color, power), c = l.shadow.camera; l.castShadow = true; l.shadow.mapSize.setScalar(LEVELS[this.level].shadow); Object.assign(c, { left: -this.reach, right: this.reach, top: this.reach, bottom: -this.reach, near: 1, far: 26 }); c.updateProjectionMatrix(); l.shadow.bias = -.0004; l.shadow.normalBias = .014; l.shadow.radius = 2; l.shadow.autoUpdate = false; l.target.position.set(0, .6, 0); this.scene.add(l, l.target); return l;
  }
  makeRoomLight() { const p = new T.PMREMGenerator(this.renderer); this.scene.environment = p.fromScene(new T.RoomEnvironment(), .04).texture; this.scene.environmentIntensity = .32; p.dispose(); }
  makeQuads() {
    this.quadCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); const quad = m => { const s = new T.Scene(); s.add(new T.Mesh(new T.PlaneGeometry(2, 2), m)); return { scene: s, u: m.uniforms }; }, flat = { depthTest: false, depthWrite: false, toneMapped: false };
    this.add = quad(new T.ShaderMaterial({ uniforms: { frame: { value: null }, weight: { value: 1 } }, vertexShader: QUAD, fragmentShader: ADD, transparent: true, ...flat }));
    this.finish = quad(new T.ShaderMaterial({ uniforms: { quick: { value: null }, rest: { value: null }, blend: { value: 0 }, exposure: { value: .98 } }, vertexShader: QUAD, fragmentShader: FINISH, ...flat }));
  }
  resize() {
    for (const t of [this.quick, this.one, this.rest]) t?.dispose(); const s = this.renderer.getDrawingBufferSize(new T.Vector2()), make = (samples, depth) => new T.WebGLRenderTarget(s.x, s.y, { type: T.HalfFloatType, samples, depthBuffer: depth });
    this.size = s; this.quick = make(4, true); this.one = make(0, true); this.rest = make(0, false); this.finish.u.quick.value = this.quick.texture; this.finish.u.rest.value = this.rest.texture; this.add.u.frame.value = this.one.texture; this.moved();
  }
  // Fits the shadows to the size of the room, so a small room gets sharper ones.
  setReach(metres) { this.reach = metres; this.away = Math.max(10, metres * 1.7); for (const l of [this.sun, ...this.skies]) { Object.assign(l.shadow.camera, { left: -metres, right: metres, top: metres, bottom: -metres, far: this.away * 2 + 6 }); l.shadow.normalBias = .014 * Math.max(1, metres / 5); l.shadow.camera.updateProjectionMatrix(); } this.sceneChanged(); }
  setTime(name) { const t = this.time = TIMES[name] ?? TIMES.afternoon; this.SUN.set(...t.from).normalize(); this.sun.color.set(t.sun); this.sun.intensity = t.power; this.skies.forEach((l, i) => l.color.set(t.sky[i])); this.fill.intensity = t.fill; this.scene.environmentIntensity = t.room; this.scene.background.set(t.back); this.scene.fog.color.set(t.back); this.groundMesh.material.color.set(t.back); this.groundMesh.material.emissive.set(t.back); this.groundMesh.material.emissiveIntensity = t.glow ?? 0; this.sceneChanged(); }
  // Lamps nearest the middle of the view light the room; the rest only glow.
  setLamps(spots) { this.bulbs.forEach((b, i) => { const s = spots[i]; b.intensity = s ? s.power * this.time.lamps : 0; if (s) { b.position.copy(s.at); b.color.set(s.color); } }); }
  aim(light, direction) { light.position.copy(light.target.position).addScaledVector(direction, this.away ?? 10); light.shadow.needsUpdate = true; }
  quickLight() { this.aim(this.sun, this.SUN); this.skies.forEach((l, i) => { l.visible = true; l.intensity = this.time.skyPower; this.aim(l, QUICK_SKY[i]); }); }
  // For one resting sample the sun shifts inside its disc and one sky light looks from somewhere new.
  sampleLight(i) {
    const a = halton(i + 1, 3) * 6.283, r = .035 * Math.sqrt(halton(i + 1, 2)), side = new T.Vector3().crossVectors(this.SUN, T.Object3D.DEFAULT_UP).normalize(), up = new T.Vector3().crossVectors(side, this.SUN);
    this.aim(this.sun, this.SUN.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize());
    const y = .07 + .93 * halton(i + 1, 5), t = halton(i + 1, 7) * 6.283, f = Math.sqrt(1 - y * y); this.skies[1].visible = false; this.skies[0].intensity = this.time.skyPower * 2; this.aim(this.skies[0], new T.Vector3(Math.cos(t) * f, y, Math.sin(t) * f));
  }
  moved() { this.lastMove = performance.now(); if (this.samples) { this.samples = 0; this.quickLight(); this.camera.clearViewOffset(); } }
  sceneChanged() { this.samples = 0; this.quickLight(); this.camera.clearViewOffset(); this.lastMove = performance.now(); }
  draw(scene, camera, target, clear = true) { const r = this.renderer; r.setRenderTarget(target); if (clear) r.clear(); r.render(scene, camera); }
  show(blend) { this.finish.u.blend.value = blend; this.draw(this.finish.scene, this.quadCamera, null); }
  sample() {
    const i = this.samples; this.sampleLight(i); this.camera.setViewOffset(this.size.x, this.size.y, halton(i + 1, 11) - .5, halton(i + 1, 13) - .5, this.size.x, this.size.y); this.draw(this.scene, this.camera, this.one);
    this.add.u.weight.value = 1 / (i + 1); this.draw(this.add.scene, this.quadCamera, this.rest, false); this.samples++;
  }
  still(count) { this.quickLight(); this.draw(this.scene, this.camera, this.quick); this.stats = { ...this.renderer.info.render }; for (let i = 0; i < count; i++) this.sample(); this.show(count ? 1 : 0); }
  // One turn of the clock. Returns true when it has changed its own quality and the screen needs fitting again.
  frame(now) {
    const gap = now - this.last; this.last = now; const resting = !this.live && now - this.lastMove > REST_MS;
    if (!this.live || now - this.lastMove <= 1500) this.half = false; else if (this.half = !this.half) { if (gap < 250) this.times.push(gap); return false; }      // watching: half the frames, cooler phone
    if (this.live) { if (this.samples) { this.samples = 0; this.quickLight(); this.camera.clearViewOffset(); } this.tick++; this.sun.shadow.needsUpdate = true; if (this.tick % 5 === 0) this.skies[(this.tick / 5) % 2].shadow.needsUpdate = true; }
    if (!resting) { this.draw(this.scene, this.camera, this.quick); this.show(0); if (gap < 250 && !(this.live && now - this.lastMove > 1500)) this.times.push(gap); if (this.times.length > 120) this.times.splice(0, this.times.length - 120); return this.watchSpeed(); }
    if (this.samples < SAMPLES) { this.sample(); this.show(Math.min(1, Math.max(0, (this.samples - FADE_FROM) / (FADE_TO - FADE_FROM)))); }
    return false;
  }
  speed() { if (this.times.length < 20) return 0; const s = [...this.times].sort((a, b) => a - b); return Math.round(1000 / s[Math.floor(s.length / 2)]); }
  watchSpeed() {
    if (this.times.length < 60 || this.speed() >= SLOWEST || this.level === LEVELS.length - 1) return false;
    this.level++; this.times = []; const q = LEVELS[this.level]; this.sharpness = q.sharpness; for (const l of [this.sun, ...this.skies]) { l.shadow.map?.dispose(); l.shadow.map = null; l.shadow.mapSize.setScalar(q.shadow); l.shadow.needsUpdate = true; } return true;
  }
}
