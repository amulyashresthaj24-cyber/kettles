"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { ArrowClockwise, CaretLeft, CaretRight, CheckCircle, ClockCounterClockwise, Download, Eye, Lock, Monitor, Moon, Pause, Play, Sun, X } from "@/components/ui/icon";
import { PageContent, PageHeader, PageLayout, PageToolbar } from "@/components/layout";
import { createDefaultCharacterProfile, getCatalogItem, isStarterItem, levelProgressFromXp, type CharacterProfile } from "@/lib/rpg";
import { changeLook, choices, cleanLook, groups, presets, resolveLook, sections, shuffleLook, type Look, type Section } from "@/lib/rpg/wardrobe";
import { clips, motions, type Motion } from "@/lib/rpg/rig";
import { animations, playbackClips, type Animation } from "@/lib/rpg/playback";
import { applyFit, clearOutfit, collectionOf, fitLook, startCollection, type Collection } from "@/lib/rpg/capsule";
import { useAnalog } from "@/lib/use-analog";
import manifest from "@/../public/character/layers/registration.json";
import { CharacterAvatar } from "./CharacterAvatar";
import { Piece } from "./layers/PixelMascot";
import { saveAtlas, saveMotionSvg, saveSvg } from "./exportAvatar";
import { FittingRoom } from "./motion/FittingRoom";
import type { Capture } from "./motion/MotionAvatar";
import art from "./CharacterAvatar.module.css";
import styles from "./Wardrobe.module.css";

const localKey = "kettles.wardrobe.preview.v1";
const themes = { Light: Sun, Dark: Moon, Analog: Monitor };
const bounds = new Map(manifest.assets.map(({ id, rect }) => [id, rect]));
const scenes = choices("background");
const MotionStudy = process.env.NODE_ENV === "development"
  ? dynamic(() => import("./motion/MotionStudy").then(m => m.MotionStudy), { ssr: false })
  : null;
const MotionAvatar = dynamic(
  () => import("./motion/MotionAvatar").then((m) => m.MotionAvatar),
  { ssr: false }
);

export function WardrobePreview() {
  const [study, setStudy] = useState<boolean>();
  const [theme, setTheme] = useState<keyof typeof themes>("Light");
  const [profile, setProfile] = useState<CharacterProfile>();
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("demo") === "pleats") {
      setStudy(true);
      return;
    }
    setStudy(false);
    const initial = createDefaultCharacterProfile();
    try {
      const saved = JSON.parse(localStorage.getItem(localKey) || "null");
      const look = saved ? resolveLook(saved.appearance, saved.equipped) : startCollection(initial, "Men");
      setProfile({ ...initial, ...look });
    } catch { setProfile(initial); }
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-theme");
    const lcd = root.hasAttribute("data-analog");
    root.dataset.theme = theme.toLowerCase();
    root.toggleAttribute("data-analog", theme === "Analog");
    return () => {
      if (previous) root.dataset.theme = previous;
      else root.removeAttribute("data-theme");
      root.toggleAttribute("data-analog", lcd);
    };
  }, [theme]);
  return <div className={styles.preview}>
    <div className={styles.frame}>
      <header className={styles.brandBar}>
        <div><BrandMark size="sm" theme={theme === "Dark" ? "dark" : "light"}/><span>Game Mode</span></div>
        {study === false && <div>
          <Button asChild size="sm" variant="secondary"><a href="?demo=pleats">Motion demo</a></Button>
          <div className={styles.switcher} role="group" aria-label="Display">
            {Object.entries(themes).map(([mode, Icon]) => <button key={mode} aria-pressed={theme === mode}
              aria-label={mode} onClick={() => setTheme(mode as keyof typeof themes)}>
              <Icon size={16}/><span>{mode}</span>
            </button>)}
          </div>
        </div>}
      </header>
      {study && MotionStudy && <MotionStudy/>}
      {profile && <Wardrobe profile={profile} preview={theme} save={async look => {
        localStorage.setItem(localKey, JSON.stringify(look));
        return true;
      }}/>}
    </div>
  </div>;
}

function Thumbnail({ id, section, look, lcd }: { id: string; section: Section; look: Look; lcd: boolean }) {
  const layer = section === "hairStyle" ? "hair_" + id : id;
  const rect = bounds.get(layer);
  const option = changeLook(look, section, id);
  if (lcd || section === "background") return <CharacterAvatar {...option}
    size="md" analog={lcd} transparent={section !== "background"} className={styles.thumb}/>;
  if (rect) return <svg className={`${art.sprite} ${styles.thumb}`} data-hair={look.appearance.hairColor}
    viewBox={rect.join(" ")} aria-hidden><Piece id={layer}/></svg>;
  if (id.endsWith("_none") || id === "none") return <X size={24}/>;
  return <svg viewBox="34 6 61 55" className={styles.thumb} aria-hidden>
    <CharacterAvatar appearance={option.appearance} equipped={{ ...cleanLook.equipped, companion: "comp_none" }}
      size="md" transparent analog={false}/>
  </svg>;
}

type Props = {
  profile: CharacterProfile;
  preview?: keyof typeof themes;
  save: (look: Look) => Promise<boolean>;
};

function useWardrobe({ profile, preview, save }: Props) {
  const [saved, setSaved] = useState(() => resolveLook(profile.appearance, profile.equipped));
  const [look, setLook] = useState(saved);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [original, setOriginal] = useState(false);
  const drafts = useRef<Partial<Record<Collection, Look>>>({});
  const collection = collectionOf(look);
  const owned = (id: string) => !!preview || !getCatalogItem(id) || isStarterItem(id) || profile.ownedItemIds.includes(id);
  const locked = Object.values(look.equipped).filter(id => !owned(id));
  const edit = (next: Look) => {
    setOriginal(false);
    setNotice("");
    setLook(next);
  };
  function preset(next: Look) {
    edit({ ...next, equipped: { ...next.equipped, petSkin: look.equipped.petSkin } });
  }
  function switchTo(next: Collection) {
    if (next === collection) return;
    drafts.current[collection] = look;
    edit(drafts.current[next] ?? startCollection(look, next));
  }
  async function commit() {
    setSaving(true);
    try {
      // Explicit null clears old dyes when a classic preset replaces a fitted set.
      const appearance = { ...look.appearance, style: look.appearance.style ?? null };
      if (!await save({ ...look, appearance })) throw Error();
      setSaved(look);
      setNotice(preview ? "Saved on this device" : "Look saved");
    } catch { setNotice("Couldn’t save your look. Try again."); }
    finally { setSaving(false); }
  }
  return { saved, look, edit, preset, owned, original, setOriginal, locked, commit, saving, notice, setNotice,
    collection, switchTo, outfit: fitLook(look, collection) };
}

export function Wardrobe(props: Props) {
  const { preview, profile } = props;
  const systemAnalog = useAnalog();
  const lcd = preview ? preview === "Analog" : systemAnalog;
  const { look, saved, edit, owned, preset, original, setOriginal, locked, commit, saving, notice, setNotice,
    collection, switchTo, outfit } = useWardrobe(props);
  const [section, setSection] = useState<Section>("topOutfit");
  const [allItems, setAllItems] = useState(false);
  const [motion, setMotion] = useState<Animation>("idle");
  const [slow, setSlow] = useState(false);
  const [fallback, setFallback] = useState(false);
  const onError = useCallback(() => setFallback(true), []);
  const capture = useRef<Capture | null>(null);
  const live = !lcd && !original && !fallback;
  const legacy: Motion = motion === "walk" || motion === "sequence" ? "idle" : motion;
  const selectedMotion = live ? motion : legacy;
  const total = (live ? playbackClips[motion] : clips[legacy]).frames;
  const [frame, setFrame] = useState<number>();
  const paused = frame !== undefined;
  const [exporting, setExporting] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const reduce = () => { if (media.matches) setFrame(0); };
    reduce();
    media.addEventListener("change", reduce);
    return () => media.removeEventListener("change", reduce);
  }, []);
  useEffect(() => {
    if (lcd) setOriginal(false);
  }, [lcd, setOriginal]);
  useEffect(() => {
    if (!live && motion !== legacy) {
      setMotion(legacy);
      setFrame(f => f === undefined ? undefined : 0);
    }
  }, [live, motion, legacy]);
  const selected = { ...look.appearance, ...look.equipped }[section];
  const categories = Object.entries(groups) as [string, Section[]][];
  const tabs = categories.find(([, keys]) => keys.includes(section))![1];
  const scene = scenes.findIndex(s => s.id === look.equipped.background);
  const items = choices(section);
  function moveScene(step: number) {
    edit(changeLook(look, "background", scenes[(scene + step + scenes.length) % scenes.length].id));
  }
  function saveImage() {
    if (!live) return saveSvg(stage.current!.querySelector("svg[data-avatar]")!);
    if (!capture.current) return setNotice("Wait for the character to load.");
    saveMotionSvg(capture.current);
  }
  async function downloadSheet() {
    if (live && !capture.current) return setNotice("Wait for the character to load.");
    setExporting(true);
    try {
      await saveAtlas(look, lcd, stage.current!, live ? capture.current! : undefined);
      setNotice("Animation sheet ready");
    } catch { setNotice("Couldn’t export this sheet. Try again."); }
    finally { setExporting(false); }
  }

  return <div className={styles.wardrobe}>
    <PageLayout>
      <PageHeader title="Wardrobe" subtitle={preview ? "Local preview · All items available" :
        `${profile.displayName} · Level ${levelProgressFromXp(profile.totalXp).level} · ${profile.gold} gold`}
        action={<>
          <Button variant="ghost" onClick={() => edit(saved)} disabled={saving}><ClockCounterClockwise size={16}/>Reset</Button>
          <Button variant="secondary" onClick={() => edit(shuffleLook(look, owned))}><ArrowClockwise size={16}/>Shuffle</Button>
          <Button disabled={saving || !!locked.length || original} onClick={commit} loading={saving}>Save look</Button>
        </>}/>
      <PageContent>
        <div className={styles.workbench} data-fitted={!allItems || undefined}>
          <section className={styles.viewer} aria-label="Character preview">
            <div ref={stage} className={styles.stage}>
              {live ? <MotionAvatar look={look} animation={motion} frame={frame} slow={slow}
                className={styles.live} capture={capture} onError={onError}/> :
                <CharacterAvatar {...look} animation={legacy} frame={frame} analog={lcd} original={!lcd && original}
                  label={original && !lcd ? "Original Kettles pet" : "Your character"} size="lg" className={styles.hero}/>}
              {!lcd && <button className={styles.compare} aria-pressed={original} onClick={() => setOriginal(!original)}>
                <Eye size={16}/>{original ? "Back to outfit" : "Original pet"}
              </button>}
            </div>
            <div className={styles.scene}>
              <Button size="icon-sm" variant="ghost" aria-label="Previous scene" onClick={() => moveScene(-1)}><CaretLeft/></Button>
              <button onClick={() => setSection("background")}>{scenes[scene].name}</button>
              <Button size="icon-sm" variant="ghost" aria-label="Next scene" onClick={() => moveScene(1)}><CaretRight/></Button>
            </div>
            <div className={styles.motion}>
              <Button variant="secondary" size="icon" aria-label={paused ? "Play animation" : "Pause animation"}
                onClick={() => setFrame(paused ? undefined : Number(stage.current?.querySelector("[data-avatar]")?.getAttribute("data-frame") ?? 0))}>
                {paused ? <Play weight="fill"/> : <Pause weight="fill"/>}
              </Button>
              <select aria-label="Animation" value={selectedMotion} onChange={e => {
                setMotion(e.target.value as Animation);
                setFrame(paused ? 0 : undefined);
              }}>
                {Object.entries(live ? animations : motions).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
              {live && <Button size="sm" variant={slow ? "primary" : "secondary"} aria-pressed={slow}
                onClick={() => setSlow(!slow)}>½ speed</Button>}
              <Button variant="secondary" onClick={() => edit(clearOutfit(look))}>Clean base</Button>
            </div>
            {frame !== undefined && total > 1 && <div className={styles.scene}>
              <Button variant="ghost" size="icon-sm" aria-label="Previous frame"
                onClick={() => setFrame((frame + total - 1) % total)}><CaretLeft/></Button>
              <span>Frame {frame + 1} / {total}</span>
              <Button variant="ghost" size="icon-sm" aria-label="Next frame"
                onClick={() => setFrame((frame + 1) % total)}><CaretRight/></Button>
            </div>}
            <div className={styles.exports}>
              <Button size="sm" variant="ghost" disabled={original} onClick={saveImage}>
                <Download size={15}/>SVG
              </Button>
              <Button size="sm" variant="ghost" disabled={original || exporting} onClick={downloadSheet}>
                <Download size={15}/>{exporting ? "Exporting…" : "Animation sheet"}
              </Button>
            </div>
          </section>

          <section className={styles.inventory} aria-label="Outfit options">
            <PageToolbar left={<div className={styles.switcher} role="group" aria-label="Wardrobe view">
              <button aria-pressed={!allItems} onClick={() => setAllItems(false)}>Looks</button>
              <button aria-pressed={allItems} onClick={() => setAllItems(true)}>All items</button>
            </div>} right={<select className={styles.expression} aria-label="Expression" value={look.appearance.expression}
              onChange={e => edit(changeLook(look, "expression", e.target.value))}>
              {choices("expression").map(({ id, name }) => <option key={id} value={id}>
                {id === "cheerful" ? "Smile" : id === "grin" ? "Joy" : name}
              </option>)}
            </select>}/>
            <div className={styles.status} role="status">
              {locked.length ? "Preview only · Locked items in this look" : notice}
              {fallback && !lcd && " Using the classic preview because WebGL is unavailable."}
            </div>
            {!allItems ? <FittingRoom collection={collection} look={outfit} switchTo={switchTo} owned={owned}
              edit={(next, full) => edit(applyFit(look, collection, next, full))}/> : <>
              <div className={styles.presets}>
                {Object.entries(presets).map(([name, outfit]) =>
                  <button key={name} onClick={() => preset(outfit)}>
                    <CharacterAvatar {...outfit} analog={lcd} size="md" className={styles.mini}/>
                    <span>{name}</span>
                  </button>)}
              </div>
              <div className={styles.categories} role="group" aria-label="Wardrobe sections">
                {categories.map(([name, keys]) => <button key={name} aria-pressed={keys.includes(section)}
                  onClick={() => setSection(keys[0])}>{name}</button>)}
              </div>
              <div className={styles.filters}>
                {tabs.length > 1 ? tabs.map(key => <button key={key} aria-pressed={key === section}
                  onClick={() => setSection(key)}>{sections[key]}</button>) : <h2>{sections[section]}</h2>}
                <span>{items.length} items</span>
              </div>
              <div className={styles.grid} aria-label={sections[section]}>
                {items.map(({ id, name }) => <button key={id} aria-pressed={selected === id}
                  onClick={() => edit(changeLook(look, section, id))}>
                  <div className={styles.artwork}>
                    <Thumbnail id={id} section={section} look={look} lcd={lcd}/>
                    {selected === id && <CheckCircle className={styles.check} weight="fill" size={18}/>}
                    {!owned(id) && <Lock className={styles.lock} aria-label="Locked" size={14}/>}
                  </div>
                  <span>{name}</span>
                </button>)}
              </div>
            </>}
          </section>
        </div>
      </PageContent>
    </PageLayout>
  </div>;
}
