export const vertex = /* glsl */ `#version 300 es
void main() {
  // One triangle that covers the viewport.
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/** Shared by both passes. Field space: origin at centre, shorter screen side = 1 unit. */
const common = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uResolution;
uniform vec3 uPointer; // xy in field space, z strength

vec2 fieldPosition() {
  return (gl_FragCoord.xy - 0.5 * uResolution) / min(uResolution.x, uResolution.y);
}

const float PART_RADIUS = 0.17;

// Stretches the field away from the cursor, so whatever was there slides aside.
vec2 part(vec2 p) {
  vec2 d = p - uPointer.xy;
  float reach = exp(-dot(d, d) / (PART_RADIUS * PART_RADIUS));
  return p - d * reach * 0.86 * uPointer.z;
}
`;

/** Pass 1: terrain height into a small float texture. */
export const heightFragment = /* glsl */ `${common}
uniform vec4 uPhase;  // noise depth per layer, wrapped to the lattice period
uniform vec2 uDrift;
uniform vec2 uSource; // where the rings start
uniform float uSwell;
uniform float uRipple;
uniform sampler2D uHistory;
out vec4 outColor;

uint hash(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v.x ^ v.z;
}

float corner(ivec3 cell, vec3 f, ivec3 o) {
  ivec3 c = cell + o;
  c.z &= 255; // periodic in depth, so days of uptime never cost float precision
  uint h = hash(uvec3(c));
  vec3 g = vec3(float(h & 1023u), float((h >> 10u) & 1023u), float((h >> 20u) & 1023u)) / 511.5 - 1.0;
  return dot(g, f - vec3(o));
}

float noise(vec2 xy, float z) {
  vec3 p = vec3(xy, z);
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(corner(i, f, ivec3(0,0,0)), corner(i, f, ivec3(1,0,0)), u.x),
        mix(corner(i, f, ivec3(0,1,0)), corner(i, f, ivec3(1,1,0)), u.x), u.y),
    mix(mix(corner(i, f, ivec3(0,0,1)), corner(i, f, ivec3(1,0,1)), u.x),
        mix(corner(i, f, ivec3(0,1,1)), corner(i, f, ivec3(1,1,1)), u.x), u.y),
    u.z);
}

void main() {
  vec2 p = part(fieldPosition());
  vec2 q = p + uDrift;

  // Bend the domain first: it turns round noise hills into flowing ridges.
  vec2 warp = vec2(noise(q * 1.3 + 7.3, uPhase.x), noise(q * 1.3 - 19.1, uPhase.y));
  vec2 w = q + warp * 0.42;
  float h = noise(w * 1.7, uPhase.z) + 0.34 * noise(w * 3.9 + 31.0, uPhase.w);
  h *= 1.35;
  h *= 1.0 + uSwell * smoothstep(-0.1, 0.6, h);

  // Distance from the source reads back in time through the signal history.
  float d = length(p + warp * 0.12 - uSource);
  // The blur widens with distance: rings soften as they travel.
  float at = d / 3.2, blur = 0.006 + 0.008 * d;
  float ring = 0.0;
  for (int i = -3; i <= 3; i++) {
    float o = float(i);
    ring += texture(uHistory, vec2(at + o * blur, 0.5)).r * exp(-o * o * 0.25);
  }
  ring *= exp(-d * 0.75) / 3.5042; // sum of the weights above
  h += ring * uRipple;

  outColor = vec4(h, ring, 0.0, 1.0);
}`;

/** Pass 2: contours, lattice, light and bloom at full resolution. */
export const compositeFragment = /* glsl */ `${common}
uniform sampler2D uHeight;
uniform float uPixelRatio;
uniform float uLevels;
uniform float uLattice;
uniform float uBloom;
uniform float uShimmer;
uniform vec3 uDeep, uRise, uLine, uGlow;
out vec4 outColor;

// Cubic B-spline over 16 texels, returning height, ring and the height gradient per
// screen pixel. Weights are computed here because hardware filtering only has 8-bit
// ones, which visibly frays contours on nearly flat ground.
vec4 sampleField(vec2 uv) {
  ivec2 size = textureSize(uHeight, 0);
  vec2 st = uv * vec2(size) - 0.5;
  ivec2 i = ivec2(floor(st));
  vec2 f = st - floor(st), g = 1.0 - f, f2 = f * f, f3 = f2 * f;
  vec2 w[4] = vec2[4](g * g * g / 6.0, (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0,
                      (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0, f3 / 6.0);
  vec2 s[4] = vec2[4](-0.5 * g * g, 1.5 * f2 - 2.0 * f, 0.5 + f - 1.5 * f2, 0.5 * f2);
  vec4 sum = vec4(0.0);
  for (int y = 0; y < 4; y++) {
    for (int x = 0; x < 4; x++) {
      vec2 t = texelFetch(uHeight, clamp(i + ivec2(x, y) - 1, ivec2(0), size - 1), 0).rg;
      sum += vec4(t * w[x].x * w[y].y, t.x * s[x].x * w[y].y, t.x * w[x].x * s[y].y);
    }
  }
  sum.zw *= vec2(size) / uResolution;
  return sum;
}

float dither(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5;
}

void main() {
  vec2 p = fieldPosition();
  float unit = min(uResolution.x, uResolution.y);
  vec4 field = sampleField(gl_FragCoord.xy / uResolution);
  float h = field.x, ring = field.y;
  vec2 grad = field.zw;

  float high = smoothstep(-0.25, 0.75, h);
  float peak = smoothstep(0.25, 0.95, h);

  // Ground, lit from the upper left.
  vec3 normal = normalize(vec3(-grad * unit * 0.22, 1.0));
  float light = dot(normal, normalize(vec3(-0.5, 0.6, 0.75)));
  vec3 color = mix(uDeep, uRise, high * 0.85) * (0.55 + 0.62 * light);

  // Contours, with width measured in screen pixels.
  float v = h * uLevels;
  float slope = max(length(grad) * uLevels, 1e-5);
  float away = abs(fract(v - 0.5) - 0.5) / slope / uPixelRatio;
  float crowd = 1.0 - smoothstep(0.22, 0.55, slope * uPixelRatio);
  float flatness = smoothstep(0.0006, 0.004, slope * uPixelRatio);
  float major = 1.0 - step(0.5, mod(floor(v + 0.5), 5.0));
  float edge = 0.5 / uPixelRatio;
  float width = mix(0.45, 0.7, major);
  float line = (1.0 - smoothstep(width - edge, width + edge + 0.35, away)) * crowd * flatness;

  vec3 ink = mix(uLine, uGlow, peak * 0.75);
  float strength = mix(0.17, 0.56, high) * mix(0.72, 1.25, major) + ring * 0.16;
  color += ink * line * strength;

  // Halo along high lines, plus a wide lift over peaks.
  float halo = exp(-away / 7.0) * flatness * crowd;
  color += uGlow * peak * (0.03 + 0.13 * uBloom) * (0.45 + 0.55 * halo);
  color += uLine * ring * high * (0.03 + 0.07 * uBloom);

  // Survey lattice: rides the same parting, brightens as rings pass.
  vec2 cell = part(p) * uLattice;
  // Back to screen pixels, so dots stay round where the field is stretched.
  float dotAway = length(inverse(mat2(dFdx(cell), dFdy(cell))) * (fract(cell) - 0.5)) / uPixelRatio;
  float point = 1.0 - smoothstep(0.5, 1.3, dotAway);
  color += uLine * point * (0.24 + ring * (0.7 + 0.6 * uShimmer)) * (1.0 - line);

  vec2 edgeFade = (gl_FragCoord.xy / uResolution - 0.5) * 2.0;
  color *= 1.0 - 0.32 * smoothstep(0.35, 1.5, length(edgeFade));

  outColor = vec4(color + dither(gl_FragCoord.xy) / 255.0, 1.0);
}`;
