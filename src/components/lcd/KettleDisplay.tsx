"use client";

import { useEffect, useRef } from "react";
import { PANEL, SCENE, VERT } from "./shaders";

/**
 * The live kettle, drawn as a one-ink dot-matrix panel. `heat` runs from 0 cold
 * to 1 at a full boil, and the kettle takes a moment to get there.
 *
 * `anchorRef` is an empty box the page lays out normally. The kettle's foot sits
 * on that box's bottom edge and scales to its width, so placement stays in CSS.
 * The canvas itself fills its parent, which lets the steam leave the box.
 * Where `copyRef` sits above the kettle, the steam clears before it reaches it.
 */

type Props = {
  heat: number;
  night: boolean;
  anchorRef: React.RefObject<HTMLDivElement>;
  copyRef: React.RefObject<HTMLDivElement>;
  /**
   * For a kettle that stays on screen for hours: half the frames, and a still
   * image instead of drawing on the processor when there is no graphics card.
   */
  allDay?: boolean;
  /** Hold still, as it does when the system asks for reduced motion. */
  still?: boolean;
  className?: string;
};

/** Slow enough to read as a display, not a render. */
const FPS = 24;
const ALL_DAY_FPS = 12;
/** Dot size in CSS pixels. */
const DOT_CSS = 3;
/** Reduced motion draws one frame, short of the rattling lid. */
const CALM_MAX = 0.8;
/** Frames the display takes to finish fading once nothing is moving. */
const SETTLE_FRAMES = 10;
/** World units the anchor's width covers, spout to handle side. */
const WORLD_WIDTH = 3.2;
/** Clear air between the steam and the copy above it, in CSS pixels. */
const COPY_GAP = 8;

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error("Kettle shader:", gl.getShaderInfoLog(shader));
    return null;
  }
  return shader;
}

function link(gl: WebGL2RenderingContext, frag: string) {
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, frag);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.bindAttribLocation(program, 0, "aPos");
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

function parseRgb(color: string): [number, number, number] {
  const parts = color.match(/[\d.]+/g)?.map(Number) ?? [];
  return [(parts[0] ?? 0) / 255, (parts[1] ?? 0) / 255, (parts[2] ?? 0) / 255];
}

export function KettleDisplay({ heat: target, night, anchorRef, copyRef, allDay = false, still: held = false, className = "" }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef({ target, night });
  const redraw = useRef<() => void>(() => {});

  useEffect(() => {
    live.current = { target, night };
    redraw.current();
  }, [target, night]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;
    const frameMs = 1000 / (allDay ? ALL_DAY_FPS : FPS);
    const calm = held || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      premultipliedAlpha: true,
      // A still frame is drawn once. Without this the browser may drop it.
      preserveDrawingBuffer: calm,
      failIfMajorPerformanceCaveat: allDay,
    });
    if (!gl) return;
    const scene = link(gl, SCENE);
    const panel = link(gl, PANEL);
    if (!scene || !panel) return;

    const at = (program: WebGLProgram, name: string) => gl.getUniformLocation(program, name);
    const s = {
      prev: at(scene, "uPrev"), center: at(scene, "uCenter"), scale: at(scene, "uScale"),
      time: at(scene, "uTime"), heat: at(scene, "uHeat"), night: at(scene, "uNight"),
      yaw: at(scene, "uYaw"), mouse: at(scene, "uMouse"), gust: at(scene, "uGust"),
      persist: at(scene, "uPersist"), roof: at(scene, "uRoof"),
    };
    const p = {
      scene: at(panel, "uScene"), ink: at(panel, "uInk"), cell: at(panel, "uCell"),
      ghost: at(panel, "uGhost"),
    };

    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // Two targets that swap, so each frame can fade out the last one.
    const targets = [0, 1].map(() => ({ tex: gl.createTexture(), fbo: gl.createFramebuffer() }));
    let front = 0;
    let cell = 3;
    let cols = 0;
    let rows = 0;
    let dpr = 1;
    let center: [number, number] = [0, 0];
    let scale = 1;
    let roof = 1e5;
    let fresh = true;

    const place = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const h = host.getBoundingClientRect();
      const a = anchor.getBoundingClientRect();
      const toCells = dpr / cell;
      scale = (a.width / WORLD_WIDTH) * toCells;
      // The spout makes the silhouette lopsided, so the body sits right of centre.
      const x = (a.left - h.left + a.width * 0.56) * toCells;
      const y = (h.bottom - a.bottom) * toCells;
      center = [x, y + scale * 0.86];
      // Beside the copy the steam is free to climb. Under it, it stops short.
      const c = copyRef.current?.getBoundingClientRect();
      roof = c && c.right > a.left + 1 ? (h.bottom - c.bottom - COPY_GAP) * toCells : 1e5;
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 3);
      const w = Math.max(1, Math.round(host.clientWidth * dpr));
      const h = Math.max(1, Math.round(host.clientHeight * dpr));
      cell = Math.max(2, Math.round(DOT_CSS * dpr));
      // `cols` is 0 on mount: the canvas can keep its size across a remount, but
      // this mount's textures still have to be allocated.
      if (canvas.width !== w || canvas.height !== h || cols === 0) {
        canvas.width = w;
        canvas.height = h;
        cols = Math.ceil(w / cell);
        rows = Math.ceil(h / cell);
        for (const target of targets) {
          gl.bindTexture(gl.TEXTURE_2D, target.tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.tex, 0);
        }
        fresh = true;
      }
      place();
    };

    const BASE_YAW = 0.30;
    const pointer = { x: -1e4, y: -1e4, gust: 0, yaw: BASE_YAW };
    let yaw = BASE_YAW;
    let heat = calm ? Math.min(CALM_MAX, live.current.target) : 0;
    let time = 8;

    const draw = () => {
      const { night: isNight } = live.current;
      const back = 1 - front;
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets[back].fbo);
      gl.viewport(0, 0, cols, rows);
      gl.useProgram(scene);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, targets[front].tex);
      gl.uniform1i(s.prev, 0);
      gl.uniform2f(s.center, center[0], center[1]);
      gl.uniform1f(s.scale, scale);
      gl.uniform1f(s.time, time);
      gl.uniform1f(s.heat, heat);
      gl.uniform1f(s.night, isNight ? 1 : 0);
      gl.uniform1f(s.yaw, yaw);
      gl.uniform2f(s.mouse, pointer.x, pointer.y);
      gl.uniform1f(s.gust, pointer.gust);
      gl.uniform1f(s.persist, fresh || calm ? 0 : 1);
      gl.uniform1f(s.roof, roof);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      front = back;
      fresh = false;

      const [r, g, b] = parseRgb(getComputedStyle(canvas).color);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(panel);
      gl.bindTexture(gl.TEXTURE_2D, targets[front].tex);
      gl.uniform1i(p.scene, 0);
      gl.uniform3f(p.ink, r, g, b);
      gl.uniform1f(p.cell, cell);
      gl.uniform1f(p.ghost, 0.035);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    let raf = 0;
    let last = 0;
    let visible = true;
    let still = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = now - last;
      if (dt < frameMs - 2) return;
      last = now;
      const step = Math.min(dt, 100) / 1000;
      const goal = live.current.target;
      heat += (goal - heat) * (1 - Math.exp(-step * (goal > heat ? 1.1 : 0.8)));
      yaw += (pointer.yaw - yaw) * (1 - Math.exp(-step * 3.2));
      pointer.gust *= Math.exp(-step * 1.8);
      time += step;
      // A cold kettle nobody is touching has nothing to redraw.
      const moving = goal > 0.01 || heat > 0.01 || Math.abs(pointer.yaw - yaw) > 0.002;
      still = moving ? 0 : still + 1;
      if (still <= SETTLE_FRAMES) draw();
    };
    const start = () => {
      if (calm || raf || !visible || document.hidden) return;
      last = performance.now() - frameMs;
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const box = host.getBoundingClientRect();
      const toCells = dpr / cell;
      const nx = (event.clientX - box.left) * toCells;
      const ny = (box.bottom - event.clientY) * toCells;
      const speed = Math.hypot(nx - pointer.x, ny - pointer.y);
      pointer.x = nx;
      pointer.y = ny;
      pointer.gust = Math.min(1, pointer.gust + Math.min(speed, 40) / 90);
      pointer.yaw = BASE_YAW + (0.5 - (event.clientX - box.left) / box.width) * 0.5;
    };

    redraw.current = () => {
      still = 0;
      if (!calm) return;
      heat = Math.min(CALM_MAX, live.current.target);
      fresh = true;
      draw();
    };

    resize();
    draw();
    canvas.dataset.ready = "";
    const ro = new ResizeObserver(() => {
      resize();
      still = 0;
      if (!raf) draw();
    });
    ro.observe(host);
    if (anchorRef.current) ro.observe(anchorRef.current);
    if (copyRef.current) ro.observe(copyRef.current);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
      else stop();
    });
    io.observe(canvas);
    const onVisibility = () => (document.hidden ? stop() : start());
    const onLost = (event: Event) => {
      event.preventDefault();
      stop();
      delete canvas.dataset.ready;
    };
    document.addEventListener("visibilitychange", onVisibility);
    canvas.addEventListener("webglcontextlost", onLost);
    if (!calm) host.addEventListener("pointermove", onMove);
    start();

    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
      redraw.current = () => {};
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onLost);
      host.removeEventListener("pointermove", onMove);
      for (const target of targets) {
        gl.deleteTexture(target.tex);
        gl.deleteFramebuffer(target.fbo);
      }
      gl.deleteBuffer(quad);
      gl.deleteProgram(scene);
      gl.deleteProgram(panel);
    };
  }, [anchorRef, copyRef, allDay, held]);

  return <canvas ref={canvasRef} className={`lcd-kettle ${className}`} aria-hidden />;
}
