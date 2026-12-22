"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ArrowClockwise, CaretLeft, Pause, Play } from "@/components/ui/icon";
import { advance, expressions, modes, startStudy, step, type Expression, type Mode } from "@/lib/rpg/pleats";
import { initialLook, type Capsule, type Collection } from "@/lib/rpg/capsule";
import { getCatalogItem } from "@/lib/rpg/catalog";
import { FittingRoom } from "./FittingRoom";
import art from "../CharacterAvatar.module.css";
import { mountStudy } from "./render";
import styles from "./MotionStudy.module.css";

const itemName = (id: string) => getCatalogItem(id)?.name ?? id;

function useCollection() {
  const [collection, switchTo] = useState<Collection>("Men");
  const [looks, setLooks] = useState(() => ({ Men: initialLook("Men"), Women: initialLook("Women") }));
  const edit = (next: Capsule) => setLooks(current => ({ ...current, [collection]: next }));
  return { collection, switchTo, look: looks[collection], edit };
}

export function MotionStudy() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>("Sequence");
  const [expression, setExpression] = useState<Expression>("Auto");
  const room = useCollection();
  const outfit = room.look;
  const description = [outfit.top, outfit.bottom, outfit.shoes, ...(outfit.wearHat ? [outfit.hat] : [])]
    .map(itemName).join(" · ");
  const [paused, setPaused] = useState(false);
  const [slow, setSlow] = useState(false);
  const [plain, setPlain] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const control = useRef({ mode, expression, outfit, paused, slow, plain, reset: false, dirty: true, pointer: undefined as number | undefined });

  useEffect(() => {
    Object.assign(control.current, { mode, expression, outfit, paused, slow, plain, dirty: true });
  }, [mode, expression, outfit, paused, slow, plain]);

  useEffect(() => {
    const surface = canvas.current!;
    const state = control.current;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const reduce = () => { if (media.matches) setPaused(true); };
    reduce();
    media.addEventListener("change", reduce);
    let disposed = false;
    let request = 0;
    let view: Awaited<ReturnType<typeof mountStudy>> | undefined;
    let study = startStudy(), last = 0, accumulator = 0;
    const tick = (now: number) => {
      if (!view || disposed || document.hidden) return;
      const elapsed = last ? Math.min((now - last) / 1000, .1) : 0;
      last = now;
      if (state.reset) {
        study = startStudy();
        accumulator = 0;
        state.reset = false;
        state.dirty = true;
      }
      if (!state.paused) {
        accumulator += elapsed * (state.slow ? .5 : 1);
        while (accumulator >= step) {
          advance(study, state.mode, state.pointer);
          accumulator -= step;
        }
      }
      if (state.dirty || !state.paused) {
        view.draw(study, state.plain, state.expression, state.outfit);
        state.dirty = false;
      }
      request = requestAnimationFrame(tick);
    };
    function resume() {
      cancelAnimationFrame(request);
      last = 0;
      if (!document.hidden) request = requestAnimationFrame(tick);
    }
    // Defer creation through the Strict Mode probe so only one WebGL context owns the canvas.
    Promise.resolve().then(async () => {
      if (disposed) return;
      view = await mountStudy(surface);
      if (disposed) return view.destroy();
      setStatus("ready");
      document.addEventListener("visibilitychange", resume);
      resume();
    }).catch(() => { if (!disposed) setStatus("error"); });
    return () => {
      disposed = true;
      media.removeEventListener("change", reduce);
      document.removeEventListener("visibilitychange", resume);
      cancelAnimationFrame(request);
      view?.destroy();
    };
  }, []);

  return <main className={styles.study}>
    <header className={styles.heading}>
      <div><h1>Harbor walk</h1><p>{description}</p></div>
      <div className={styles.options}>
        <label>Expression
          <select value={expression} onChange={e => setExpression(e.target.value as Expression)}>
            {expressions.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <Button asChild variant="secondary" size="sm">
          <a href="/character/preview"><CaretLeft size={15}/>Wardrobe</a>
        </Button>
      </div>
    </header>
    <div className={styles.layout}>
      <div className={styles.viewer}>
        <div className={styles.screen}>
          <canvas ref={canvas} className={art.sprite} role="img" aria-label={`Kettles mascot wearing ${description}`}
            data-hair={outfit.hair} data-tone={outfit.skin}
            onPointerMove={event => {
              const r = event.currentTarget.getBoundingClientRect();
              control.current.pointer = Math.max(-1, Math.min(1, ((event.clientX - r.left) / r.width - .5) * 5));
            }}
            onPointerLeave={() => { control.current.pointer = undefined; }}/>
          {status !== "ready" && <p role="status">{status === "error" ?
            "The animation couldn’t start. Check WebGL in this browser and reload." : "Preparing the outfit…"}</p>}
        </div>
        <div className={styles.controls}>
          <div role="group" aria-label="Movement" className={styles.actions}>
            {modes.map(name => <Button key={name} size="sm" variant={name === mode ? "primary" : "ghost"}
              aria-pressed={mode === name} onClick={() => {
                control.current.reset = name === "Sequence";
                setMode(name);
                setPaused(false);
              }}>{name}</Button>)}
          </div>
          <div className={styles.actions} role="group" aria-label="Playback">
            <Button variant="ghost" size="icon-sm" aria-label={paused ? "Play" : "Pause"} onClick={() => setPaused(!paused)}>
              {paused ? <Play size={17}/> : <Pause size={17}/>}
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Restart" onClick={() => {
              control.current.reset = true;
              setPaused(false);
            }}><ArrowClockwise size={17}/></Button>
            <Button variant={slow ? "secondary" : "ghost"} size="sm" aria-pressed={slow} onClick={() => setSlow(!slow)}>½ speed</Button>
            <Button variant={plain ? "secondary" : "ghost"} size="sm" aria-pressed={plain} onClick={() => setPlain(!plain)}>Plain backdrop</Button>
          </div>
        </div>
      </div>
      <FittingRoom {...room}/>
    </div>
  </main>;
}
