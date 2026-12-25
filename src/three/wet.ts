/** Shared by everything mirrored in the wet street: how much of it shows, and how the water moves it. */
export const WET = `
  float wetLuck(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float wetNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wetLuck(i), wetLuck(i + vec2(1, 0)), f.x), mix(wetLuck(i + vec2(0, 1)), wetLuck(i + vec2(1, 1)), f.x), f.y);
  }
  // Where the eye meets the street on its way to the mirrored point.
  vec2 street(vec3 eye, vec3 point) { return (eye + (point - eye) * (eye.y / max(eye.y - point.y, 0.001))).xz; }
  float ripple(vec2 g, float t) { return sin(g.x * 9.0 + g.y * 7.0 + t * 1.3 + wetNoise(g * 3.0) * 5.0) * 0.6 + sin(g.y * 19.0 - g.x * 11.0 - t * 1.9) * 0.4; }
  vec3 wet(vec3 c, vec2 g, float deep, float t) {
    float pools = 0.35 + 0.65 * smoothstep(0.32, 0.62, wetNoise(g * 1.3) * 0.7 + wetNoise(g * 4.1) * 0.3);
    // Seen from low down, water mirrors more.
    float low = 1.0 - cameraPosition.y / length(vec3(g - cameraPosition.xz, cameraPosition.y));
    return vec3(0.0015, 0.0103, 0.0116) + c * pools * (0.4 + 0.3 * smoothstep(0.65, 1.0, low) + 0.035 * ripple(g, t)) * exp(-deep * 0.95);
  }
`;
