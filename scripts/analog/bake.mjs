/**
 * Renders the Analog artwork to one-bit PNG masks in public/images/analog/.
 *
 *   node scripts/analog/bake.mjs            (needs Chrome; set CHROME to its path if it is not found)
 *
 * still-<name>.png   Day on the left, Night on the right, 96x80 dots each
 * kettle-boil.png    12 frames of the live kettle on the boil, 72x72 dots each; Day row, then Night
 * kettle-heat.png    the same kettle standing still: cold, warm, hot, nearly boiling
 *
 * One pixel is one display dot. The app scales them by whole numbers.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, crc32 } from "node:zlib";
import { PANEL, SCENE, VERT } from "../../src/components/lcd/shaders.ts";
import { OBJECTS, stillShader } from "./stills.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const out = process.env.OUT ?? path.join(root, "public/images/analog");
const chromePath = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find((p) => p && existsSync(p));
if (!chromePath) throw new Error("Chrome not found. Set CHROME to its path.");

/** One-bit PNG: index 0 clear, index 1 opaque. */
function png(width, height, bits) {
  const stride = Math.ceil(width / 8);
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++)
    if (bits[y * width + x]) raw[y * (stride + 1) + 1 + (x >> 3)] |= 128 >> (x & 7);
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const buf = Buffer.alloc(body.length + 8);
    buf.writeUInt32BE(data.length, 0); body.copy(buf, 4); buf.writeUInt32BE(crc32(body), body.length + 4);
    return buf;
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 1; head[9] = 3;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head),
    chunk("PLTE", Buffer.from([255, 255, 255, 0, 0, 0])), chunk("tRNS", Buffer.from([0, 255])),
    chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

/** Runs in the page. Returns one array of 0/1 per frame, top row first. */
function render(job) {
  const canvas = document.createElement("canvas"); canvas.width = job.w; canvas.height = job.h;
  const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false });
  const link = (frag) => {
    const program = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, job.vert], [gl.FRAGMENT_SHADER, frag]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(program, s);
    }
    gl.bindAttribLocation(program, 0, "aPos"); gl.linkProgram(program); return program;
  };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.viewport(0, 0, job.w, job.h);
  const scene = link(job.scene); const panel = job.panel && link(job.panel);
  const set = (program, values) => { for (const [name, v] of Object.entries(values)) {
    const at = gl.getUniformLocation(program, name); if (!at) continue;
    if (Array.isArray(v)) gl[`uniform${v.length}f`](at, ...v); else if (name === "uObject" || name === "uPrev" || name === "uScene") gl.uniform1i(at, v); else gl.uniform1f(at, v); } };
  const target = () => { const tex = gl.createTexture(), fbo = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, job.w, job.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); return { tex, fbo }; };
  const a = panel && target(), b = panel && target();
  return job.frames.map((uniforms) => {
    gl.useProgram(scene); set(scene, uniforms);
    if (panel) { gl.bindTexture(gl.TEXTURE_2D, b.tex); gl.bindFramebuffer(gl.FRAMEBUFFER, a.fbo); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (panel) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(panel); set(panel, { uScene: 0, uInk: [1, 1, 1], uCell: 1, uGhost: 0 });
      gl.bindTexture(gl.TEXTURE_2D, a.tex); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    const px = new Uint8Array(job.w * job.h * 4); gl.readPixels(0, 0, job.w, job.h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const bits = []; for (let y = job.h - 1; y >= 0; y--) for (let x = 0; x < job.w; x++) bits.push(px[(y * job.w + x) * 4] > 127 ? 1 : 0);
    return bits.join("");
  });
}

const kettle = SCENE.slice(SCENE.indexOf("float smin("), SCENE.indexOf("vec3 normalAt(")).replace("vec2 map(vec3 p)", "vec2 kettleMap(vec3 p)");
const W = 96, H = 80, K = 72, FRAMES = 12;
/** Cells per unit and where each object's middle sits, so all of them fill the frame alike. */
const FRAME = { tasks: [42, 41, 41], sessions: [39, 48, 33], projects: [38, 45, 40], report: [37, 48, 33], reminders: [42, 48, 40], invoices: [44, 48, 40], missing: [29, 50, 30] };
const kettleJob = (steps) => ({ vert: VERT, scene: SCENE, panel: PANEL, w: K, h: K, frames: [0, 1].flatMap((uNight) => steps.map((step) => ({
  uPrev: 0, uCenter: [40, 19], uScale: 19, uNight, uYaw: 0.3, uMouse: [-1e4, -1e4], uGust: 0, uPersist: 0, uRoof: 74, ...step }))) });
const jobs = [
  { vert: VERT, scene: stillShader(kettle), w: W, h: H, frames: OBJECTS.flatMap((name, i) => [0, 1].map((uNight) => ({ uObject: i, uNight, uScale: FRAME[name][0], uCenter: FRAME[name].slice(1) }))) },
  kettleJob(Array.from({ length: FRAMES }, (_, i) => ({ uTime: 8 + i / 7, uHeat: 0.9 }))),
  kettleJob([0, 0.24, 0.6, 0.74].map((uHeat) => ({ uTime: 8.6, uHeat }))),
];

const profile = mkdtempSync(path.join(tmpdir(), "bake-"));
const chrome = spawn(chromePath, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--enable-unsafe-swiftshader", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const portFile = path.join(profile, "DevToolsActivePort");
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
  const port = readFileSync(portFile, "utf8").split("\n")[0];
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  const results = [];
  for (const [i, job] of jobs.entries()) {
    const reply = new Promise((r) => (ws.onmessage = (m) => r(JSON.parse(m.data))));
    ws.send(JSON.stringify({ id: i + 1, method: "Runtime.evaluate", params: { expression: `(${render})(${JSON.stringify(job)})`, returnByValue: true } }));
    const { result } = await reply;
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception.description);
    results.push(result.result.value.map((bits) => Uint8Array.from(bits, Number)));
  }
  ws.close();
  const [stills, ...kettles] = results;
  OBJECTS.forEach((name, i) => {
    const bits = new Uint8Array(W * 2 * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { bits[y * W * 2 + x] = stills[i * 2][y * W + x]; bits[y * W * 2 + W + x] = stills[i * 2 + 1][y * W + x]; }
    writeFileSync(path.join(out, `still-${name}.png`), png(W * 2, H, bits));
  });
  for (const [i, name] of ["boil", "heat"].entries()) {
    const cols = kettles[i].length / 2;
    const sheet = new Uint8Array(K * cols * K * 2);
    kettles[i].forEach((bits, n) => { const ox = (n % cols) * K, oy = Math.floor(n / cols) * K;
      for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) sheet[(oy + y) * K * cols + ox + x] = bits[y * K + x]; });
    writeFileSync(path.join(out, `kettle-${name}.png`), png(K * cols, K * 2, sheet));
  }
  console.log(`baked ${OBJECTS.length} stills and ${FRAMES} kettle frames to ${out}`);
} finally {
  chrome.kill(); await sleep(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold a lock */ }
}
