/**
 * The Analog still lifes, as signed-distance scenes.
 *
 * Same light, same dither and same counter as the live kettle
 * (src/components/lcd/shaders.ts), so a baked mug and the ray-marched kettle
 * look like they were photographed together.
 */

/** Order is the `uObject` index. */
export const OBJECTS = ["tasks", "sessions", "projects", "report", "reminders", "invoices", "missing"];

/** @param {string} kettle GLSL for smin, smax, ellipse2, roundCone, SPOUT, pick and kettleMap(p) */
export const stillShader = (kettle) => `#version 300 es
precision highp float;
out vec4 outColor;
uniform int uObject;
uniform float uNight;
uniform float uScale;      // cells per world unit
uniform vec2 uCenter;      // cells
const float uHeat = 0.0;
const float uTime = 0.0;
${kettle}

float cyl(vec3 p, float r, float h, float e) {   // stands on y = 0
  vec2 d = vec2(length(p.xz) - r + e, abs(p.y - h * 0.5) - h * 0.5 + e);
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - e;
}
float slab(vec3 p, vec3 b, float e) {
  vec3 q = abs(p) - b + e;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - e;
}
float ring(vec3 p, float R, float r) { vec2 q = vec2(length(p.xy) - R, p.z); return length(q) - r; }

// Parts: 0 dark enamel, 1 pale, 2 matte dark, 3 bright rim, 4 glass, 5 printed face
vec2 mug(vec3 p) {
  float outer = cyl(p, 0.66, 1.16, 0.07);
  float inner = cyl(p - vec3(0.0, 0.10, 0.0), 0.585, 1.4, 0.05);
  vec2 res = vec2(smax(outer, -inner, 0.03), 0.0);
  res = pick(res, vec2(length(vec2(length(p.xz) - 0.625, p.y - 1.15)) - 0.048, 3.0));
  vec3 h = p - vec3(0.70, 0.60, 0.0);
  float ear = max(ring(vec3(h.x * 0.92, h.y, h.z), 0.33, 0.078), -(length(p.xz) - 0.62));
  return pick(res, vec2(ear, 0.0));
}
float bulb(float y) { float k = abs(y - 0.86) / 0.62; return 0.055 + 0.40 * pow(smoothstep(0.0, 0.86, k), 0.9); }
vec2 hourglass(vec3 p) {
  float r = length(p.xz);
  vec2 res = vec2(cyl(p, 0.62, 0.16, 0.05), 0.0);
  res = pick(res, vec2(cyl(p - vec3(0.0, 1.56, 0.0), 0.62, 0.16, 0.05), 0.0));
  float g = max(r - bulb(p.y), max(0.15 - p.y, p.y - 1.57)) * 0.62;
  res = pick(res, vec2(g, 4.0));
  for (int i = 0; i < 3; i++) {
    float a = 0.52 + float(i) * 2.0944;
    vec2 c = 0.53 * vec2(cos(a), sin(a));
    res = pick(res, vec2(max(length(p.xz - c) - 0.045, max(0.1 - p.y, p.y - 1.6)), 2.0));
  }
  return res;
}
vec2 tin(vec3 p, float r, float h) {
  vec2 res = vec2(cyl(p, r, h, 0.05), 5.0);
  res = pick(res, vec2(cyl(p - vec3(0.0, h - 0.01, 0.0), r + 0.035, 0.17, 0.045), 0.0));
  return pick(res, vec2(length(p - vec3(0.0, h + 0.21, 0.0)) - 0.085, 2.0));
}
vec2 tins(vec3 p) {
  vec2 res = tin(p - vec3(-0.46, 0.0, 0.0), 0.50, 1.18);
  res = pick(res, tin(p - vec3(0.50, 0.0, 0.10), 0.40, 0.74));
  return pick(res, tin(p - vec3(-0.02, 0.0, 0.86), 0.28, 0.34));
}
vec2 scales(vec3 p) {
  float t = clamp(p.y / 1.05, 0.0, 1.0);
  vec2 res = vec2(slab(p - vec3(0.0, 0.52, 0.0), vec3(0.74 - 0.16 * t, 0.52, 0.42 - 0.08 * t), 0.09) * 0.92, 0.0);
  vec3 f = p - vec3(0.0, 0.52, 0.40);
  res = pick(res, vec2(max(length(f.xy) - 0.42, abs(f.z) - 0.05), 5.0));
  res = pick(res, vec2(ring(f - vec3(0.0, 0.0, 0.04), 0.43, 0.045), 3.0));
  res = pick(res, vec2(cyl(p - vec3(0.0, 1.0, 0.0), 0.11, 0.22, 0.02), 2.0));
  float r = length(p.xz);
  float dish = abs(length(vec3(p.x, p.y - 2.18, p.z)) - 1.04) - 0.032;
  dish = max(dish, p.y - 1.46);
  res = pick(res, vec2(dish * 0.9, 3.0));
  return res;
}
vec2 bell(vec3 p) {
  float r = length(p.xz);
  float dome = ellipse2(vec2(r, p.y - 0.24), vec2(0.86, 0.74));
  dome = smax(dome, 0.24 - p.y, 0.04);
  vec2 res = vec2(dome, 0.0);
  res = pick(res, vec2(cyl(p, 0.98, 0.17, 0.05), 3.0));
  res = pick(res, vec2(cyl(p - vec3(0.0, 0.94, 0.0), 0.05, 0.20, 0.01), 2.0));
  return pick(res, vec2(ellipse2(vec2(r, p.y - 1.18), vec2(0.17, 0.085)), 2.0));
}
vec2 jar(vec3 p) {
  float r = length(p.xz);
  vec2 res = vec2(cyl(p, 0.60, 1.12, 0.14), 4.0);
  res = pick(res, vec2(cyl(p - vec3(0.0, 1.10, 0.0), 0.47, 0.12, 0.02), 4.0));
  return pick(res, vec2(cyl(p - vec3(0.0, 1.18, 0.0), 0.54, 0.22, 0.05), 0.0));
}
vec2 tipped(vec3 p) {
  float a = 1.10;
  vec3 q = p - vec3(0.45, 1.08, 0.0);
  q.xy = mat2(cos(a), -sin(a), sin(a), cos(a)) * q.xy;
  return kettleMap(q);
}

vec2 map(vec3 p) {
  if (uObject == 0) return mug(p);
  if (uObject == 1) return hourglass(p);
  if (uObject == 2) return tins(p);
  if (uObject == 3) return scales(p);
  if (uObject == 4) return bell(p);
  if (uObject == 5) return jar(p);
  return tipped(p);
}
vec3 normalAt(vec3 p) {
  vec2 e = vec2(0.003, -0.003);
  return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x);
}
float band(float v, float a, float b, float s) { return smoothstep(a - s, a + s, v) * (1.0 - smoothstep(b - s, b + s, v)); }

/** Printed detail on part 5, and what shows through glass on part 4. 1 is ink. */
float print5(vec3 p) {
  if (uObject == 3) {
    vec2 f = p.xy - vec2(0.0, 0.52);
    float r = length(f), a = atan(f.x, f.y);
    float tick = step(abs(fract(a * 12.0 / 6.28318 + 0.5) - 0.5), 0.13) * band(r, 0.27, 0.36, 0.01);
    vec2 d = normalize(vec2(0.62, 0.78));
    float along = dot(f, d), off = abs(f.x * d.y - f.y * d.x);
    float needle = step(off, 0.035) * step(-0.08, along) * step(along, 0.30);
    return max(max(tick, needle), step(r, 0.065));
  }
  return 0.0;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - uCenter) / uScale;
  float yaw = uObject == 0 ? 0.42 : uObject == 6 ? 0.16 : 0.30;
  float pitch = uObject == 0 ? 0.46 : 0.30;
  float cy = cos(yaw), sy = sin(yaw), cp = cos(pitch), sp = sin(pitch);
  vec3 F = normalize(vec3(sy * cp, -sp, -cy * cp));
  vec3 R = vec3(cy, 0.0, sy);
  vec3 U = cross(R, F);
  vec3 ro = vec3(0.0, 0.62, 0.0) + R * uv.x + U * uv.y - F * 6.0;
  float t = 0.0; vec2 m = vec2(1.0, 0.0); bool hit = false;
  for (int i = 0; i < 160; i++) {
    m = map(ro + F * t);
    if (m.x < 0.0015) { hit = true; break; }
    t += m.x * 0.7; if (t > 12.0) break;
  }
  float ink;
  if (hit) {
    vec3 p = ro + F * t, n = normalAt(p);
    vec3 nv = vec3(dot(n, R), dot(n, U), -dot(n, F));
    vec3 rv = reflect(vec3(0.0, 0.0, -1.0), nv);
    float facing = clamp(nv.z, 0.0, 1.0);
    float dif = max(dot(nv, normalize(vec3(0.55, 0.75, 0.55))), 0.0);
    float win = band(rv.x, 0.16, 0.60, 0.02) * band(rv.y, 0.30, 0.78, 0.02) * smoothstep(0.42, 0.58, facing);
    float strip = band(rv.x, -0.90, -0.70, 0.04) * band(rv.y, -0.45, 0.50, 0.15);
    float sheen = pow(dif, 2.4);
    float light = 0.02 + 0.36 * sheen + 0.95 * win + 0.45 * strip;
    float edge = pow(1.0 - facing, 3.0);
    if (m.y > 4.5) {                                 // printed, pale
      light = uObject == 2 ? 0.52 + 0.55 * dif : 0.98;
      if (uObject == 2) light *= mix(1.0, 0.10, band(p.y, 0.16, 0.24, 0.005));
      light = mix(light, 0.0, print5(p));
      edge = uObject == 2 ? smoothstep(0.40, 0.16, facing) : 0.0;
    } else if (m.y > 3.5) {                          // glass
      light = 0.95;
      edge = smoothstep(0.52, 0.20, facing);
      if (uObject == 1) {
        float r = length(p.xz);
        float low = step(p.y, 0.60 - 0.5 * abs(dot(p, R)));
        float top = step(0.92, p.y) * step(p.y, 1.13);
        light = mix(light, 0.24 + 0.3 * sheen, max(low, top));
        light = mix(light, 0.0, step(abs(dot(p, R)), 0.022) * step(0.40, p.y) * step(p.y, 1.0));
      } else {
        float fill = step(p.y, 0.62 + 0.06 * sin(dot(p, R) * 9.0));
        float row = fract(p.y * 8.0 + 0.5 * step(0.0, sin(dot(p, R) * 14.0)));
        light = mix(light, mix(0.86, 0.05, step(row, 0.34)), fill);
      }
      light = max(light, strip);
    } else if (m.y > 2.5) light = 0.30 + 0.70 * sheen + 0.45 * strip;
    else if (m.y > 1.5) light = 0.02 + 0.70 * pow(dif, 10.0);
    // The inside of the mug is in shadow except its far wall.
    if (uObject == 0 && m.y < 0.5 && length(p.xz) < 0.60) light = 0.42 + 0.5 * clamp(dot(nv, vec3(-0.5, 0.4, 0.7)), 0.0, 1.0);
    light *= clamp(p.y * 1.7 + 0.35, 0.35, 1.0);
    ink = uNight > 0.5 ? clamp(light * 1.05 + edge * 0.85, 0.0, 1.0) : clamp(1.0 - light + edge * 0.9, 0.0, 1.0);
    if (uNight > 0.5 && m.y > 4.5 && uObject == 3) ink = clamp(light, 0.0, 1.0);
  } else {
    // Contact shadow on the counter, sampled from the scene itself.
    float tf = -ro.y / F.y; vec3 f = ro + F * tf;
    float occ = 0.0;
    for (int i = 1; i <= 5; i++) { float h = 0.09 * float(i); occ += max(h - map(f + vec3(0.10 * float(i) * 0.4, h, 0.0)).x, 0.0) / h * 0.24; }
    ink = tf > 0.0 ? clamp(occ - 0.10, 0.0, 0.85) * (uNight > 0.5 ? 0.35 : 0.85) : 0.0;
  }
  vec2 c = floor(gl_FragCoord.xy);
  #define B2(a) fract(floor(a).x / 2.0 + floor(a).y * floor(a).y * 0.75)
  #define B4(a) (B2(0.5 * (a)) * 0.25 + B2(a))
  float rank = B4(0.5 * c) * 0.25 + B2(c) + 1.0 / 128.0;
  outColor = vec4(vec3(step(rank, ink)), 1.0);
}
`;
