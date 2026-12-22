"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ArrowClockwise, Lock } from "@/components/ui/icon";
import { clothing, collections, dress, dyes, hairColors, initialLook, skinTones, slots, swapPiece,
  type Capsule, type Collection, type Dye, type Slot } from "@/lib/rpg/capsule";
import { getCatalogItem } from "@/lib/rpg/catalog";
import manifest from "@/../public/character/layers/registration.json";
import { Piece } from "../layers/PixelMascot";
import art from "../CharacterAvatar.module.css";
import styles from "./MotionStudy.module.css";

const bounds = new Map(manifest.assets.map(({ id, rect }) => [id, rect.join(" ")]));
const itemName = (id: string) => getCatalogItem(id)?.name ?? id;
const parts = Object.keys(slots) as Slot[];

type Props = {
  collection: Collection;
  switchTo: (name: Collection) => void;
  look: Capsule;
  edit: (look: Capsule, preset?: boolean) => void;
  owned?: (id: string) => boolean;
};

export function FittingRoom({ collection, switchTo, look, edit, owned }: Props) {
  const [slot, setSlot] = useState<Slot>("top");
  const lastHat = useRef<Partial<Record<Collection, string>>>({});
  const color = (value: Dye) => edit({ ...look, colors: { ...look.colors, [slot]: value } });
  function toggleHat() {
    if (look.wearHat) lastHat.current[collection] = look.hat;
    edit({ ...look, hat: lastHat.current[collection] ?? look.hat, wearHat: !look.wearHat });
  }
  const sets = collections[collection];
  const hatOff = slot === "hat" && !look.wearHat;
  return <aside className={styles.panel} aria-label="Customize outfit">
    <div className={styles.row}>
      <div className={styles.actions} role="group" aria-label="Collection">
        {(Object.keys(collections) as Collection[]).map(name =>
          <Button key={name} size="sm" variant={collection === name ? "primary" : "ghost"}
            aria-pressed={collection === name} onClick={() => switchTo(name)}>{name}</Button>)}
      </div>
      <Button variant="ghost" size="sm" onClick={() => edit(initialLook(collection), true)}>
        <ArrowClockwise size={14}/>Reset look
      </Button>
    </div>
    <div className={styles.sets} role="group" aria-label="Outfit">
      {sets.map(set => {
        const preset = dress(set);
        const locked = owned && Object.values(clothing(preset)).some(id => !owned(id));
        const active = parts.every(key => (key === "hat" && !look.wearHat || look[key] === preset[key]) && look.colors[key] === "Original")
          && look.bag === preset.bag && look.wearHat === preset.wearHat;
        return <button key={set.name} aria-pressed={active}
          onClick={() => edit(dress(set, look), true)}>{set.name}
          {locked && <Lock size={12} aria-label="Locked"/>}
        </button>;
      })}
    </div>
    <div className={styles.tabs} role="group" aria-label="Clothing category">
      {parts.map(key => <button key={key} aria-pressed={slot === key}
        onClick={() => setSlot(key)}>{slots[key]}</button>)}
    </div>
    <div className={styles.pieces} role="group" aria-label={slots[slot]}>
      {sets.map(set => {
        const id = set[slot];
        return <button key={id} title={itemName(id)} aria-label={itemName(id)}
          aria-pressed={!hatOff && id === look[slot]} onClick={() => edit(swapPiece(look, slot, set))}>
          <svg className={art.sprite} viewBox={bounds.get(id)} aria-hidden><Piece id={id}/></svg>
          {owned && !owned(id) && <Lock size={14} aria-label="Locked"/>}
        </button>;
      })}
    </div>
    <div className={styles.row}>
      <strong>{hatOff ? "No hat" : itemName(look[slot])}</strong>
      {slot === "hat" && <button className={styles.remove} onClick={toggleHat}>
        {hatOff ? "Wear hat" : "Remove hat"}
      </button>}
    </div>
    <div className={styles.swatches} role="group" aria-label="Clothing color">
      <span>Color</span>
      {(["Original", ...Object.keys(dyes)] as Dye[]).map(value =>
        <button key={value} title={value} disabled={hatOff || look[slot].endsWith("_none")} aria-label={value} aria-pressed={look.colors[slot] === value}
          onClick={() => color(value)}>
          {value === "Original" ? <i className={styles.original}/> :
            <i className={art.sprite} style={{ background: `var(--${dyes[value]})` }}/>}
        </button>)}
    </div>
    <div className={styles.appearance}>
      <div className={styles.swatches} role="group" aria-label="Hair color">
        <span>Hair</span>
        {hairColors.map(hair => <button key={hair} title={hair} aria-label={hair}
          aria-pressed={hair === look.hair} onClick={() => edit({ ...look, hair })}>
          <i className={art.sprite} data-hair={hair} style={{ background: "var(--hair)" }}/>
        </button>)}
      </div>
      <div className={styles.swatches} role="group" aria-label="Skin tone">
        <span>Skin</span>
        {skinTones.map(skin => <button key={skin} title={skin} aria-label={skin}
          aria-pressed={skin === look.skin} onClick={() => edit({ ...look, skin })}>
          <i className={art.sprite} data-tone={skin} style={{ background: "var(--skin)" }}/>
        </button>)}
      </div>
      <div className={styles.extras}>
        {([["longHair", "Long hair"], ["glasses", "Glasses"], ["bag", "Courier bag"]] as const).map(([key, label]) =>
          <label key={key}><input type="checkbox" checked={look[key]}
            onChange={event => edit({ ...look, [key]: event.target.checked })}/>{label}</label>)}
      </div>
    </div>
  </aside>;
}
