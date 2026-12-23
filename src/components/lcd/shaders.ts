/**
 * Shaders for the one-ink kettle.
 *
 * Pass 1 (SCENE) ray-marches a small stovetop kettle at LCD resolution and
 * writes a single number per cell: how much ink that cell wants.
 * Pass 2 (PANEL) runs at device resolution and turns that number into dots that
 * are either on or off, the way a one-colour display would.
 */

export const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const SCENE = `#version 300 es
precision highp float;
out vec4 outColor;

uniform sampler2D uPrev;   // last frame, for slow liquid-crystal response
uniform vec2 uCenter;      // kettle origin, in cells
uniform float uScale;      // cells per world unit
uniform float uTime;
uniform float uHeat;       // 0 cold, 1 rolling boil
uniform float uNight;      // 0 day, 1 night
uniform float uYaw;
uniform vec2 uMouse;       // cells
uniform float uGust;       // how hard the pointer is pushing the steam
uniform float uPersist;    // 0 on the first frame, so nothing smears in
uniform float uRoof;       // cells, the height the steam must be gone by

const float PITCH = 0.20;
const float FLOOR_Y = -0.50;

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float smax(float a, float b, float k) { return -smin(-a, -b, k); }

float ellipse2(vec2 q, vec2 r) {
  float k0 = length(q / r);
  float k1 = length(q / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-4);
}

float roundCone(vec3 p, vec3 a, vec3 b, float r1, float r2) {
  vec3 ab = b - a;
  float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
  return length(p - a - ab * t) - mix(r1, r2, t);
}

const vec3 SPOUT = vec3(-1.56, 0.80, 0.0);

// x: distance, y: part (0 enamel, 1 lid, 2 dark handle, 3 rim)
vec2 pick(vec2 a, vec2 b) { return a.x < b.x ? a : b; }

vec2 map(vec3 p) {
  float rattle = smoothstep(0.75, 1.0, uHeat);
  float r = length(p.xz);
  vec2 q = vec2(r, p.y);

  float body = ellipse2(q, vec2(1.10, 0.92));
  body = smax(body, -(p.y + 0.40), 0.10);
  body = smax(body, p.y - 0.80, 0.05);

  float spout = roundCone(p, vec3(-0.78, 0.02, 0.0), vec3(-1.26, 0.38, 0.0), 0.27, 0.165);
  spout = smin(spout, roundCone(p, vec3(-1.26, 0.38, 0.0), SPOUT, 0.165, 0.125), 0.10);
  spout = max(spout, -(length(p - SPOUT - vec3(-0.03, 0.07, 0.0)) - 0.125));
  vec2 res = vec2(smin(body, spout, 0.14), 0.0);

  float foot = max(abs(p.y + 0.43) - 0.035, r - 0.93) - 0.012;
  res = pick(res, vec2(foot, 3.0));

  float lift = rattle * (0.020 + 0.020 * sin(uTime * 31.0));
  float tilt = rattle * 0.035 * sin(uTime * 23.0) * p.x;
  vec2 lq = vec2(r, p.y - 0.80 - lift - tilt);
  float lid = ellipse2(lq, vec2(0.50, 0.20));
  lid = smax(lid, -(lq.y + 0.005), 0.02);
  res = pick(res, vec2(lid, 1.0));
  float knob = length(vec3(p.x, p.y - 1.085 - lift, p.z)) - 0.105;
  knob = smin(knob, max(abs(lq.y - 0.20) - 0.06, r - 0.05), 0.05);
  res = pick(res, vec2(knob, 2.0));

  vec2 hq = vec2(p.x, p.y - 0.70);
  float arch = ellipse2(hq, vec2(0.86, 1.02));
  float wire = length(vec2(arch, p.z)) - 0.052;
  wire = max(wire, 0.56 - p.y);
  res = pick(res, vec2(wire, 3.0));
  float grip = length(vec2(arch, p.z)) - 0.098;
  grip = smax(grip, abs(p.x) - 0.47, 0.06);
  grip = max(grip, 1.0 - p.y);
  res = pick(res, vec2(grip, 2.0));
  float lug = length(vec3(abs(p.x) - 0.835, p.y - 0.58, p.z)) - 0.105;
  res = pick(res, vec2(lug, 3.0));
  return res;
}

vec3 normalAt(vec3 p) {
  vec2 e = vec2(0.0025, -0.0025);
  return normalize(
    e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x +
    e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x);
}

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}

float box(float v, float a, float b, float s) {
  return smoothstep(a - s, a + s, v) * (1.0 - smoothstep(b - s, b + s, v));
}

float steam(vec2 q, vec2 mouse, float roof) {
  float h = q.y;
  if (h < -0.02) return 0.0;
  float t = uTime;
  float speed = mix(0.32, 0.95, uHeat);
  float reach = min(mix(1.15, 3.6, uHeat), roof);

  // The pointer parts the plume rather than dragging it.
  vec2 away = q - mouse;
  float push = exp(-dot(away, away) * 3.2) * uGust;
  float x = q.x - sign(away.x) * push * 0.55;

  float lean = -0.10 * h + 0.05 * h * h;
  float sway = (fbm(vec2(h * 0.9 - t * speed * 0.55, 3.0)) - 0.47) * 0.95 * smoothstep(0.0, 1.1, h);
  float width = 0.075 + 0.19 * pow(max(h, 0.0), 0.8) * mix(0.75, 1.25, uHeat);
  float dx = (x - lean - sway) / width;
  float core = exp(-dx * dx);

  vec2 np = vec2(x * 2.6, h * 1.7 - t * speed * 1.7);
  np += 0.55 * vec2(fbm(np * 0.8 + 4.0), fbm(np * 0.8 + 9.0));
  float puff = smoothstep(0.34, 0.78, fbm(np));
  float fade = 1.0 - smoothstep(reach * 0.25, reach, h);
  // Near the spout the jet is solid; it only breaks up once it slows.
  puff = mix(0.85, puff, smoothstep(0.0, 0.45, h));
  return core * puff * fade * mix(0.62, 1.0, uHeat) * smoothstep(0.0, 0.18, uHeat);
}

void main() {
  vec2 cell = gl_FragCoord.xy;
  vec2 uv = (cell - uCenter) / uScale;

  float cy = cos(uYaw), sy = sin(uYaw);
  float cp = cos(PITCH), sp = sin(PITCH);
  vec3 F = normalize(vec3(sy * cp, -sp, -cy * cp));
  vec3 R = vec3(cy, 0.0, sy);
  vec3 U = cross(R, F);

  vec3 ro = R * uv.x + U * uv.y - F * 6.0;
  float ink = 0.0;
  bool hit = false;

  // Bounding sphere first: most of the panel is empty screen.
  vec3 oc = ro - vec3(-0.2, 0.55, 0.0);
  float b = dot(oc, F);
  float c = dot(oc, oc) - 1.75 * 1.75;
  float disc = b * b - c;
  if (disc > 0.0) {
    float t = -b - sqrt(disc);
    float tEnd = -b + sqrt(disc);
    vec2 m = vec2(1.0, 0.0);
    for (int i = 0; i < 72; i++) {
      m = map(ro + F * t);
      if (m.x < 0.0018 || t > tEnd) break;
      t += m.x * 0.86;
    }
    if (m.x < 0.006 && t < tEnd) {
      hit = true;
      vec3 p = ro + F * t;
      vec3 n = normalAt(p);
      // Light in view space, so the highlight stays put while the kettle turns.
      vec3 nv = vec3(dot(n, R), dot(n, U), -dot(n, F));
      vec3 rv = reflect(vec3(0.0, 0.0, -1.0), nv);
      float facing = clamp(nv.z, 0.0, 1.0);
      float dif = max(dot(nv, normalize(vec3(0.55, 0.75, 0.55))), 0.0);

      // A window and its glazing bar, reflected in enamel.
      float win = box(rv.x, 0.16, 0.60, 0.02) * box(rv.y, 0.30, 0.78, 0.02);
      win *= 1.0 - box(rv.x, 0.365, 0.395, 0.008);
      win *= 1.0 - box(rv.y, 0.545, 0.575, 0.008);
      win *= smoothstep(0.42, 0.58, facing);
      float strip = box(rv.x, -0.90, -0.70, 0.04) * box(rv.y, -0.45, 0.50, 0.15);
      float sheen = pow(dif, 2.4);

      float light = 0.02 + 0.34 * sheen + 0.95 * win + 0.42 * strip;
      if (m.y > 2.5) light = 0.18 + 0.72 * sheen + 0.45 * strip;
      else if (m.y > 1.5) light = 0.02 + 0.70 * pow(dif, 10.0);
      else if (m.y > 0.5) light = 0.08 + 0.52 * sheen + 0.85 * win;

      float ao = clamp((p.y - FLOOR_Y) * 1.7, 0.25, 1.0);
      light *= ao;
      float edge = pow(1.0 - facing, 3.0);
      ink = uNight > 0.5
        ? clamp(light * 1.05 + edge * 0.85, 0.0, 1.0)
        : clamp(1.0 - light + edge * 0.35, 0.0, 1.0);
    }
  }

  if (!hit) {
    // Hob: two burner rings that fill as the heat comes up, and a contact shadow.
    float tf = (FLOOR_Y - ro.y) / F.y;
    vec3 f = ro + F * tf;
    float r = length(f.xz);
    float shadow = smoothstep(1.55, 0.80, length(f.xz - vec2(-0.14, 0.05)));
    float wave = 0.5 + 0.5 * sin(r * 15.0 - uTime * 5.0);
    float rings = box(r, 1.16, 1.25, 0.012) + box(r, 1.44, 1.52, 0.012);
    float glow = smoothstep(1.9, 0.9, r) * uHeat * (0.20 + 0.30 * wave);
    float floorInk = uNight > 0.5
      ? rings * mix(0.38, 1.0, uHeat) + glow
      : rings * mix(0.38, 1.0, uHeat) + glow + shadow * 0.72;
    ink = clamp(floorInk, 0.0, 1.0);
  }

  vec2 tip = vec2(dot(SPOUT, R), dot(SPOUT, U));
  vec2 ms = (uMouse - uCenter) / uScale - tip;
  vec2 jet = tip + vec2(-0.02, 0.05);
  float roof = max((uRoof - uCenter.y) / uScale - jet.y, 0.2);
  float s = steam(uv - jet, ms, roof);
  ink = max(ink, hit ? 0.0 : s * mix(0.62, 0.74, uNight));

  float prev = texelFetch(uPrev, ivec2(cell), 0).r;
  ink = mix(ink, prev, uPersist * 0.45);
  outColor = vec4(ink, 0.0, 0.0, 1.0);
}
`;

export const PANEL = `#version 300 es
precision highp float;
out vec4 outColor;

uniform sampler2D uScene;
uniform vec3 uInk;
uniform float uCell;     // device pixels per dot
uniform float uGhost;    // how visible an unlit dot is

float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }

void main() {
  ivec2 cell = ivec2(floor(gl_FragCoord.xy / uCell));
  float want = texelFetch(uScene, cell, 0).r;
  float rank = bayer8(vec2(cell)) + 1.0 / 128.0;
  float on = step(rank, want);

  // One device pixel of gap between dots once there is room for it.
  vec2 inCell = mod(gl_FragCoord.xy, uCell);
  float gap = uCell > 2.5 ? step(1.0, inCell.x) * step(1.0, inCell.y) : 1.0;
  float a = mix(uGhost * gap, mix(0.80, 1.0, gap), on);
  outColor = vec4(uInk * a, a);
}
`;
