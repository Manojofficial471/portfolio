import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const draw = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) => new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending });

/** The middle of the palace, and the moon in the sky. City.tsx draws the moon here too. */
const HOME = new THREE.Vector3(0, 2.2, 0);
export const MOON = new THREE.Vector3(-62, 88, -140);

/**
 * What light does on its way to the film: it streams past buildings as rays, and a wide anamorphic lens pulls
 * the brightest lamps into level streaks. Both are made small and soft, from pictures the glow has already drawn.
 */
export class LensPass extends Pass {
  private small = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  private wide = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  private quad = new FullScreenQuad();
  private lights = { home: { value: new THREE.Vector3() }, moon: { value: new THREE.Vector3() }, aspect: { value: 1 }, size: { value: 0.1 } };
  /** Keeps the light sources only: palace light in the colours, open sky round the moon in the alpha. */
  private mask = draw(
    { ...this.lights, picture: { value: null }, bright: { value: null } },
    `uniform sampler2D picture, bright; uniform vec3 home, moon; uniform float aspect, size; varying vec2 vUv;
    void main() {
      vec4 t = texture2D(picture, vUv);
      vec3 b = min(texture2D(bright, vUv).rgb, 3.0);
      vec2 near = (vUv - home.xy) * vec2(aspect, 1.0) / size;
      float warm = smoothstep(1.4, 2.2, b.r / max(b.b, 0.001));
      vec2 far = (vUv - moon.xy) * vec2(aspect, 1.0);
      // Where nothing was drawn, the sky is open. The moon itself is drawn, and bright.
      float d = length(far), open = max(1.0 - clamp(t.a, 0.0, 1.0), step(d, 0.12) * smoothstep(1.2, 1.7, t.g));
      gl_FragColor = vec4(b * warm * exp(-dot(near, near) * 1.2) * home.z, open * exp(-d * 5.0) * moon.z);
    }`,
  );
  /** Smears the sources away from their middle. Done twice, eight steps become sixty-four. */
  private smear = draw(
    { ...this.lights, map: { value: null }, reach: { value: 1 } },
    `uniform sampler2D map; uniform vec3 home, moon; uniform float reach; varying vec2 vUv;
    // Past the edge of the picture there is only more sky.
    float sky(vec2 p) { return texture2D(map, clamp(p, 0.002, 0.998)).a; }
    void main() {
      vec4 sum = vec4(0.0); float all = 0.0;
      for (float i = 0.0; i < 8.0; i++) {
        // Equal ratios, not equal steps, so the second round fills exactly the gaps left by the first.
        float t = i / 8.0 * reach, w = exp(-1.1 * t);
        sum.rgb += texture2D(map, home.xy + (vUv - home.xy) * exp(-1.5 * t)).rgb * w;
        sum.a += sky(moon.xy + (vUv - moon.xy) * exp(-2.0 * t)) * w;
        all += w;
      }
      gl_FragColor = sum / all;
    }`,
  );
  /** Picks out the heart of each bright lamp, so even a big one leaves a thin line. */
  private heart = draw(
    { map: { value: null }, texel: { value: 0 } },
    `uniform sampler2D map; uniform float texel; varying vec2 vUv;
    float lit(vec2 p) { vec3 c = texture2D(map, p).rgb; return smoothstep(1.45, 2.05, max(c.r, max(c.g, c.b))); }
    void main() {
      float heart = 0.12;
      for (float k = 1.0; k < 5.0; k++) heart += 0.22 * min(lit(vUv + vec2(0.0, k * texel * 1.6)), lit(vUv - vec2(0.0, k * texel * 1.6)));
      // A whole bright wall is not a lamp.
      float wall = max(min(lit(vUv + vec2(0.0, texel * 14.0)), lit(vUv - vec2(0.0, texel * 14.0))), min(lit(vUv + vec2(texel * 16.0, 0.0)), lit(vUv - vec2(texel * 16.0, 0.0))));
      gl_FragColor = vec4(min(texture2D(map, vUv).rgb, 6.0) * lit(vUv) * heart * heart * (1.0 - wall), 1.0);
    }`,
  );
  /** Pulls light out sideways. Three rounds, each reaching further, make one long smooth line. */
  private pull = draw(
    { map: { value: null }, step1: { value: 0 } },
    `uniform sampler2D map; uniform float step1; varying vec2 vUv;
    void main() {
      vec3 sum = vec3(0.0); float all = 0.0;
      for (float i = -8.0; i <= 8.0; i++) {
        float w = 1.0 - abs(i) / 9.0; w *= w;
        sum += texture2D(map, vUv + vec2(i * step1, 0.0)).rgb * w; all += w;
      }
      gl_FragColor = vec4(sum / all, 1.0);
    }`,
  );
  private at = new THREE.Vector3();

  constructor(private camera: THREE.PerspectiveCamera, private bright: THREE.Texture, private light: boolean) {
    super();
    this.needsSwap = false;
  }
  get rays() {
    return this.small[0].texture;
  }
  get streaks() {
    return this.wide[1].texture;
  }
  setSize(w: number, h: number) {
    const part = this.light ? 6 : 4;
    this.small.forEach((t) => t.setSize(Math.ceil(w / part), Math.ceil(h / part)));
    this.wide.forEach((t) => t.setSize(Math.ceil(w / part), Math.ceil(h / part)));
    this.lights.aspect.value = w / h;
  }
  /** Where [point] is in the picture, and how strongly it shines there: nothing once it is behind us or far outside. */
  private place(point: THREE.Vector3, into: THREE.Vector3) {
    const behind = this.at.copy(point).applyMatrix4(this.camera.matrixWorldInverse).z > -0.5;
    this.at.copy(point).project(this.camera);
    const out = Math.max(Math.abs(this.at.x), Math.abs(this.at.y));
    into.set(this.at.x * 0.5 + 0.5, this.at.y * 0.5 + 0.5, behind ? 0 : 1 - THREE.MathUtils.smoothstep(out, 1, 1.7));
  }
  render(gl: THREE.WebGLRenderer, _: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    this.place(HOME, this.lights.home.value);
    this.place(MOON, this.lights.moon.value);
    // Right beside the palace its light is all round us, and no longer comes as rays.
    this.lights.home.value.z *= THREE.MathUtils.smoothstep(this.camera.position.distanceTo(HOME), 3.5, 8);
    this.lights.size.value = 1.3 / (this.camera.position.distanceTo(HOME) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    const to = (look: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget) => {
      this.quad.material = look;
      gl.setRenderTarget(target);
      this.quad.render(gl);
    };
    const { mask, smear, heart, pull, small, wide } = this;
    mask.uniforms.picture.value = read.texture;
    mask.uniforms.bright.value = this.bright;
    to(mask, small[0]);
    for (const [from, into, reach] of [[0, 1, 1], [1, 0, 1 / 8]]) {
      smear.uniforms.map.value = small[from].texture;
      smear.uniforms.reach.value = reach;
      to(smear, small[into]);
    }
    const texel = 1 / wide[0].width;
    heart.uniforms.map.value = this.bright;
    heart.uniforms.texel.value = 1 / wide[0].height;
    to(heart, wide[0]);
    for (const [from, into, reach] of [[0, 1, 1], [1, 0, 4], [0, 1, 13]]) {
      pull.uniforms.map.value = wide[from].texture;
      pull.uniforms.step1.value = reach * texel;
      to(pull, wide[into]);
    }
  }
  dispose() {
    [...this.small, ...this.wide].forEach((t) => t.dispose());
    [this.mask, this.smear, this.heart, this.pull].forEach((m) => m.dispose());
    this.quad.dispose();
  }
}
