import { useCallback, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import type { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { LensPass } from './lens';
import { WET } from './wet';

/** The night sky as light, brighter than white where the moon is. Everything in the city is lit by it and mirrors it. */
export const SKY = `
  const vec3 MOONWARD = vec3(-0.4616, 0.6924, 0.5539);
  /** What a surface sees when it looks towards [d]. The rougher it is, the more the sky runs together. */
  vec3 nightSky(vec3 d, float rough) {
    float up = d.y, soft = mix(0.06, 0.7, rough);
    vec3 c = mix(vec3(0.1, 0.14, 0.24), vec3(0.03, 0.055, 0.13), smoothstep(0.0, 0.8, up));
    // The city's own glow lies along the horizon, uneven like a real skyline.
    float round = atan(d.z, d.x), skyline = 0.7 + 0.3 * sin(round * 5.0) * sin(round * 3.0 + 1.0);
    c += vec3(0.75, 0.42, 0.2) * mix(skyline, 0.7, rough) * exp(-abs(up) / (0.1 + soft * 0.35)) * mix(0.75, 0.4, rough);
    // Thin clouds catch the moon.
    c += vec3(0.3, 0.38, 0.55) * smoothstep(0.35, 1.0, sin(d.x * 5.0 + d.y * 9.0) * sin(d.z * 6.0 - d.y * 4.0)) * (1.0 - rough) * step(0.0, up);
    c *= mix(0.25, 1.0, smoothstep(-soft, soft * 0.5, up));
    float moon = max(dot(d, MOONWARD), 0.0);
    return c + vec3(0.8, 0.9, 1.15) * (pow(moon, mix(180.0, 3.0, sqrt(rough))) * mix(5.0, 0.3, sqrt(rough)));
  }
`;

/** Physically based light: rough or smooth, metal or not, each surface answers the same lights in its own way. */
export const PBR = `
  ${SKY}
  struct Surface { vec3 base; float metal; float rough; float gloss; };
  /** The way a flat surface at [p] faces, seen from [eye]. Too small to tell, it simply faces us: never an invalid number. */
  vec3 facingOf(vec3 p, vec3 eye) {
    vec3 a = dFdx(p), b = dFdy(p), n = cross(a / max(length(a), 1e-9), b / max(length(b), 1e-9));
    float size = length(n);
    if (!(size > 1e-4)) return eye;
    return n / size * (dot(n, eye) < 0.0 ? -1.0 : 1.0);
  }
  /** One lamp, far away towards [l]: soft light and its highlight (GGX). */
  vec3 lampOn(Surface s, vec3 n, vec3 eye, vec3 l, vec3 colour) {
    float nl = max(dot(n, l), 0.0);
    if (nl <= 0.0) return vec3(0.0);
    vec3 h = l + eye; h /= max(length(h), 1e-4);
    float nv = max(dot(n, eye), 0.001), nh = clamp(dot(n, h), 0.0, 1.0), a = s.rough * s.rough, a2 = a * a;
    float d = nh * nh * (a2 - 1.0) + 1.0;
    vec3 f0 = mix(vec3(s.gloss), s.base, s.metal), f = f0 + (1.0 - f0) * pow(1.0 - clamp(dot(eye, h), 0.0, 1.0), 5.0);
    float shape = a2 / max(d * d, 1e-7) * 0.5 / max(mix(2.0 * nl * nv, nl + nv, a), 0.001);
    return colour * nl * (s.base * (1.0 - s.metal) * (1.0 - f) + f * min(shape, 40.0));
  }
  /** Light from the whole sky, mirrored as sharply as the surface is smooth. */
  vec3 skyOn(Surface s, vec3 n, vec3 eye) {
    vec3 f0 = mix(vec3(s.gloss), s.base, s.metal);
    float nv = max(dot(n, eye), 0.0);
    vec4 r = s.rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
    float k = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
    vec2 ab = vec2(-1.04, 1.04) * k + r.zw;
    vec3 around = mix(vec3(0.3, 0.27, 0.27), vec3(0.4, 0.44, 0.54), n.y * 0.5 + 0.5);
    return s.base * (1.0 - s.metal) * around + nightSky(reflect(-eye, n), s.rough) * (f0 * ab.x + ab.y);
  }
  const vec3 MOONLIGHT = vec3(0.6, 0.66, 0.78);
  /** The palace's light, for something standing at [at]. */
  vec3 palaceLight(vec3 at) { return vec3(1.0, 0.55, 0.12) * 1.7 / (1.0 + dot(at.xz, at.xz) * 0.1); }
  vec3 palaceWay(vec3 at) { float away = max(length(at.xz), 0.1); return normalize(vec3(-at.x, 0.12 * away, -at.z)); }
  /** The palace is big, so even in smooth glass its light is a soft patch and not a dot. */
  Surface wideOf(Surface s) { s.rough = max(s.rough, 0.42); s.gloss = min(s.gloss, 0.03); return s; }
  /** All the light on something small: sky, moon, palace, and the two street lamps of its block. [thin] is how much shines through from behind, as in a leaf. */
  vec3 lightOn(Surface s, vec3 n, vec3 eye, vec3 at, float thin) {
    vec3 gold = palaceLight(at), way = palaceWay(at);
    vec3 c = skyOn(s, n, eye) + lampOn(s, n, eye, MOONWARD, MOONLIGHT) + lampOn(wideOf(s), n, eye, way, gold);
    vec3 through = MOONLIGHT * max(-dot(n, MOONWARD), 0.0) + gold * max(-dot(n, way), 0.0);
    // Lamps stand on two corners of every block but the palace's. They match lamps() in City.tsx.
    vec2 block = floor(at.xz / 5.0 + 0.5) * 5.0;
    if (dot(block, block) > 1.0)
      for (float i = -1.0; i < 2.0; i += 2.0) {
        vec3 to = vec3(block.x + i * 2.02, 0.59, block.y - i * 2.02) - at;
        float d2 = dot(to, to);
        vec3 l = to / sqrt(max(d2, 0.0001)), warm = vec3(1.0, 0.62, 0.24) * 1.5 * smoothstep(0.05, 0.5, l.y) / (1.0 + d2 * 9.0);
        c += lampOn(s, n, eye, l, warm);
        through += warm * max(-dot(n, l), 0.0);
      }
    return c + s.base * through * thin;
  }
`;

/** A few old phones cannot draw brighter than white. They get the plain picture. */
const canGlow = (gl: THREE.WebGLRenderer) => gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float');

/** The same sky for the palace and the cars, which use three's own materials. */
export function NightLight() {
  const gl = useThree((s) => s.gl);
  const look = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        // Gold needs something bright to mirror, so its sky is stronger.
        fragmentShader: `varying vec3 vD; ${SKY} void main() { gl_FragColor = vec4(nightSky(normalize(vD), 0.12) * 1.9 + 0.12, 1.0); }`,
      }),
    [],
  );
  useEffect(() => () => look.dispose(), [look]);
  if (!canGlow(gl)) return <hemisphereLight args={['#dfe8ff', '#c9a26a', 2.4]} />;
  return (
    <Environment resolution={128} frames={1}>
      <mesh material={look}>
        <sphereGeometry args={[50, 32, 24]} />
      </mesh>
    </Environment>
  );
}

/** Wet asphalt. It only adds light, so the page still shows through where the street is dark. */
export function Road({ reach, time, far }: { reach: number; time: { value: number }; far: { value: number } }) {
  const look = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        uniforms: { time, far, reach: { value: 10 } },
        vertexShader: `
          varying vec3 vW; varying float vFar;
          void main() { vW = position; vec4 seen = viewMatrix * vec4(position, 1.0); vFar = -seen.z; gl_Position = projectionMatrix * seen; }`,
        fragmentShader: `
          uniform float time, far, reach; varying vec3 vW; varying float vFar;
          ${WET} ${PBR}
          void main() {
            vec2 g = vW.xz;
            float pool = smoothstep(0.32, 0.62, wetNoise(g * 1.3) * 0.7 + wetNoise(g * 4.1) * 0.3);
            // Up close the stones show; further off they would only flicker.
            float near = 1.0 - smoothstep(0.004, 0.02, fwidth(g.x) + fwidth(g.y));
            vec2 bump = (vec2(wetNoise(g * 70.0), wetNoise(g * 70.0 + 19.0)) - 0.5) * 0.35 * near * (1.0 - pool);
            bump += 0.012 * pool * ripple(g, time);
            vec3 n = normalize(vec3(bump.x, 1.0, bump.y)), eye = normalize(cameraPosition - vW);
            Surface s = Surface(vec3(0.006) * (1.0 - pool), 0.0, mix(0.62, 0.16, pool), 0.03);
            vec3 c = skyOn(s, n, eye) + lampOn(s, n, eye, MOONWARD, MOONLIGHT);
            // The palace lays a gold path on the wet street.
            vec3 home = vec3(0.0, 2.4, 0.0) - vW;
            c += lampOn(s, n, eye, normalize(home), vec3(1.0, 0.55, 0.12) * 0.8 / (1.0 + dot(home, home) * 0.12));
            float edge = 1.0 - smoothstep(reach - 1.5, reach + 2.0, max(abs(g.x), abs(g.y)));
            gl_FragColor = vec4(min(c, 0.6) * edge * (1.0 - 0.8 * smoothstep(far * 0.9, far * 1.8, vFar)), 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [time, far],
  );
  const flat = useMemo(() => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2).scale(reach + 2, 1, reach + 2).translate(0, 0.002, 0), [reach]);
  useEffect(() => {
    look.uniforms.reach.value = reach;
  }, [look, reach]);
  useEffect(() => () => flat.dispose(), [flat]);
  useEffect(() => () => look.dispose(), [look]);
  return <mesh geometry={flat} material={look} frustumCulled={false} renderOrder={-1} />;
}

/** Light hanging in the damp air under each street lamp. */
export function Beams({ at, time, far }: { at: [number, number][]; time: { value: number }; far: { value: number } }) {
  const geometry = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry(), cone = new THREE.CylinderGeometry(0.075, 0.3, 0.58, 24, 1, true).translate(0, 0.295, 0);
    g.index = cone.index;
    for (const name of ['position', 'normal']) g.setAttribute(name, cone.attributes[name]);
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at.flat()), 2));
    g.instanceCount = at.length;
    return g;
  }, [at]);
  const look = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        uniforms: { time, far },
        vertexShader: `
          attribute vec2 aAt; varying vec3 vN, vW; varying float vFar;
          void main() { vW = position + vec3(aAt.x, 0.0, aAt.y); vN = normal; vec4 seen = viewMatrix * vec4(vW, 1.0); vFar = -seen.z; gl_Position = projectionMatrix * seen; }`,
        fragmentShader: `
          uniform float time, far; varying vec3 vN, vW; varying float vFar; ${WET}
          void main() {
            vec2 flat1 = normalize(vN.xz), eye = normalize(cameraPosition.xz - vW.xz);
            // Thick in the middle, nothing at the rim. Mist drifts through it.
            float body = pow(abs(dot(flat1, eye)), 2.2), down = clamp(vW.y / 0.58, 0.0, 1.0);
            float mist = 0.55 + 0.9 * wetNoise(vec2(vW.x * 5.0 + vW.z * 4.0 + time * 0.12, vW.y * 6.0 - time * 0.06));
            float shown = smoothstep(0.12, 0.6, vFar) * (1.0 - 0.75 * smoothstep(far * 0.5, far * 1.5, vFar));
            gl_FragColor = vec4(vec3(1.0, 0.66, 0.3) * 0.2 * body * mist * (0.12 + 1.3 * down * down) * shown, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [time, far],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => look.dispose(), [look]);
  return <mesh geometry={geometry} material={look} frustumCulled={false} />;
}

/** Turns light of any brightness into a picture. Dark and middle tones stay as they are; only the brightest roll off, as on film. */
const develop = {
  uniforms: { tDiffuse: { value: null }, rays: { value: null }, streaks: { value: null }, glow: { value: null }, glowing: { value: 1 }, lens: { value: 1 }, street: { value: 0 }, page: { value: new THREE.Color('#051a1c') } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse, rays, streaks, glow; uniform float lens, street, glowing; uniform vec3 page; varying vec2 vUv;
    vec3 film(vec3 c) { const float knee = 0.55; vec3 over = max(c - knee, 0.0) / (1.0 - knee); return min(c, knee) + (1.0 - knee) * (1.0 - exp(-over)); }
    // Mostly dims all three colours together, so a blue lamp stays blue; a little on their own, so the very brightest still whiten.
    vec3 tone(vec3 c) { float top = max(max(c.r, c.g), max(c.b, 0.0001)); return mix(film(c), c * film(vec3(top)).r / top, 0.75); }
    void main() {
      vec4 t = texture2D(tDiffuse, vUv);
      if (!(dot(t, vec4(1.0)) >= 0.0 && dot(t, vec4(1.0)) < 1e4)) t = vec4(page, 1.0);
      vec2 off = vUv - 0.5;
      if (lens > 0.0) {
        // A wide lens bends colours apart towards its sides, only sideways. Down in the street, where the picture fills the screen.
        vec2 split = vec2(off.x * abs(off.x) * 0.005 * street, 0.0);
        t.r = texture2D(tDiffuse, vUv + split).r;
        t.b = texture2D(tDiffuse, vUv - split).b;
        vec4 ray = texture2D(rays, vUv);
        vec3 streak = texture2D(streaks, vUv).rgb * mix(1.5, 6.0, street);
        streak /= 1.0 + 1.2 * max(streak.r, max(streak.g, streak.b));
        t.rgb += lens * (ray.rgb * vec3(1.0, 0.75, 0.42) * mix(0.34, 0.9, street) + pow(ray.a, 1.6) * vec3(0.13, 0.17, 0.27) + mix(streak, dot(streak, vec3(0.333)) * vec3(0.35, 0.65, 1.4), 0.6));
      }
      if (glowing > 0.0) t.rgb += texture2D(glow, vUv).rgb;
      // Its corners are a little darker, in a wide oval.
      t.rgb *= 1.0 - lens * street * 0.45 * smoothstep(0.16, 0.6, dot(off, off * vec2(0.9, 1.5)));
      float open = 1.0 - clamp(t.a, 0.0, 1.0);
      // Over the open sky the faintest haze is dropped, so the picture has no visible edge where the page goes on.
      t.rgb = mix(t.rgb, max(t.rgb - 0.006, 0.0) * smoothstep(0.0, 0.2, 1.0 - vUv.y), open);
      // The page behind is part of the picture: add the glow to it, then take the page away again.
      vec3 lit = sRGBTransferOETF(vec4(tone(max(t.rgb, 0.0) + page * open), 1.0)).rgb;
      gl_FragColor = vec4(max(lit - sRGBTransferOETF(vec4(page, 1.0)).rgb * open, 0.0), 1.0 - open);
    }`,
};

/**
 * What to give up, in order, on a device that cannot keep up: the lens and its rays, then sharpness, then the glow,
 * then plants and mirror images.
 */
export const LEAN = { lens: 1, sharp: 2, glow: 3, plants: 4 };

/** Draws the city in high dynamic range, lets bright lights glow, then develops the picture. [light] is for phones. */
export function Glow({ light, street, lean, onSlow }: { light: boolean; street: boolean; lean: number; onSlow: () => void }) {
  const { gl, scene, camera, size, viewport } = useThree();
  const able = useMemo(() => canGlow(gl), [gl]);
  const film = useMemo(() => {
    if (!able) return null;
    const composer = new EffectComposer(gl, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: light ? 2 : 4, resolveDepthBuffer: false }));
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), light ? 0.2 : 0.26, 0.35, 0.95);
    // The glow is added while developing. Painting it back over the smoothed picture first is slow on phones.
    const quad = (bloom as unknown as { _fsQuad: FullScreenQuad })._fsQuad, paint = quad.render.bind(quad);
    quad.render = (to) => {
      if (quad.material !== bloom.blendMaterial) paint(to);
    };
    // One invalid pixel would be blurred over the whole picture and blank it for a moment. Only sound, sensible light may glow.
    const pass = bloom.materialHighPassFilter;
    pass.fragmentShader = pass.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = texture2D( tDiffuse, vUv ); if ( ! ( dot( texel, vec4( 1.0 ) ) >= 0.0 && dot( texel, vec4( 1.0 ) ) < 1e4 ) ) texel = vec4( 0.0 ); texel.rgb = min( texel.rgb, 4.0 );');
    if (!pass.fragmentShader.includes('1e4')) console.warn('The glow has no guard against invalid pixels.');
    const lens = new LensPass(camera as THREE.PerspectiveCamera, bloom.renderTargetBright.texture, light);
    const out = new ShaderPass(develop);
    out.uniforms.rays.value = lens.rays;
    out.uniforms.streaks.value = lens.streaks;
    out.uniforms.glow.value = bloom.renderTargetsHorizontal[0].texture;
    out.material.blending = THREE.NoBlending;
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloom);
    composer.addPass(lens);
    composer.addPass(out);
    return { composer, bloom, lens, out };
  }, [able, gl, scene, camera, light]);
  const pace = useMemo(() => ({ frames: 0, spent: 0, fine: 1, before: 0, tries: 0, settled: false }), []);
  const resize = useCallback(() => {
    if (!film) return;
    // Never fewer than one dot for each point of the screen.
    const dpr = Math.max(Math.min(1, viewport.dpr), viewport.dpr * pace.fine);
    film.composer.setPixelRatio(dpr);
    film.composer.setSize(size.width, size.height);
    const share = dpr * (light ? 0.5 : 1);
    film.bloom.setSize(size.width * share, size.height * share);
  }, [film, size, viewport.dpr, light, pace]);
  useEffect(resize, [resize]);
  useEffect(
    () => () => {
      film?.bloom.dispose();
      film?.lens.dispose();
      film?.out.dispose();
      film?.composer.dispose();
    },
    [film],
  );
  useFrame((_, dt) => {
    // The first second is still loading, and long gaps are pauses. After that, look at the average of every 45 frames.
    if (dt < 0.1 && ++pace.frames > 60) {
      pace.spent += dt;
      if (pace.frames === 105) {
        const each = pace.spent / 45;
        pace.frames = 50;
        pace.spent = 0;
        // Short of 60 frames a second, first draw a little less finely. It is hard to see, and nothing jumps.
        if (film && !pace.settled && each > 1 / 55 && viewport.dpr * pace.fine > 1.01) {
          pace.before ||= each;
          // Two steps without any gain: the pixels are not what holds it back, or the phone is saving power.
          if (pace.tries++ >= 2 && each > pace.before * 0.96) {
            pace.settled = true;
            pace.fine = 1;
          } else pace.fine *= 0.88;
          resize();
        } else if ((each > 1 / 50 && !pace.settled && lean < LEAN.lens) || (each > 1 / 29 && lean < LEAN.plants)) onSlow();
      }
    }
    if (!film) return gl.render(scene, camera);
    const { uniforms } = film.out;
    uniforms.street.value = THREE.MathUtils.damp(uniforms.street.value, street ? 1 : 0, 2.5, Math.min(dt, 0.05));
    film.bloom.enabled = lean < LEAN.glow;
    uniforms.glowing.value = film.bloom.enabled ? 1 : 0;
    film.lens.enabled = lean < LEAN.lens;
    uniforms.lens.value = film.lens.enabled ? 1 : 0;
    // Seen from above, the city keeps its voice down next to the words. The full show is in the street.
    film.bloom.strength = (light ? 0.2 : 0.26) * THREE.MathUtils.lerp(0.62, 1, uniforms.street.value);
    film.composer.render(dt);
  }, 1);
  return null;
}
