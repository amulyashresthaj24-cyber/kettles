import type { Look } from "@/lib/rpg/wardrobe";
import type { Pose } from "@/lib/rpg/rig";
import { Head, Hand } from "./Body";
import { Leg, Skirt, Sleeve, Torso } from "./Wardrobe";
import { Glasses, Hat, Pack, Prop } from "./Accessories";
import { Companion } from "./Scenes";

export function AnalogMascot({ appearance, equipped: kit, pose: p }: Look & { pose: Pose }) {
  const covered = ["head_cap", "head_beanie", "head_wizard", "head_bucket",
    "head_straw", "head_pilot", "head_beret"].includes(kit.headwear);
  return <>
    <g transform={`translate(0 ${p.lift * .48})`}>
      <Pack id={kit.backAccessory}/>
      {[false, true].map(right => {
        const x = 80 + (right ? 1 : -1) * (p.running ? 2 : 11);
        const direction = right && !p.running ? -1 : 1;
        return <g key={String(right)}
          transform={`translate(${x} 0) rotate(${right ? p.rightLeg : p.leftLeg} 0 106) scale(${direction} 1)`}>
          <Leg bottom={kit.bottoms} shoes={kit.shoes}
            knee={direction * (right ? p.rightKnee : p.leftKnee)}
            ankle={direction * (right ? p.rightFoot : p.leftFoot)}/>
        </g>;
      })}
      {kit.bottoms === "bot_pleated" && <Skirt/>}
      <g transform={`translate(0 ${p.shoulders})`}>
        <Torso top={kit.topOutfit} bib={kit.bottoms === "bot_overalls"}/>
        <g transform={`translate(${p.dx} ${p.dy}) rotate(${p.tilt} 80 63)`}>
          <Head appearance={appearance} blink={p.blink} covered={covered} gazeX={p.gazeX} gazeY={p.gazeY}/>
          <Glasses id={kit.eyewear}/>
          <Hat id={kit.headwear}/>
        </g>
        {[false, true].map(right => {
          const angle = right && p.running && kit.heldItem !== "held_none" ? 9 + p.rightArm * .2
            : right ? p.rightArm + p.rightElbow * .45 - 14 : p.leftArm + p.leftElbow * .45 + 14;
          return <g key={String(right)} transform={`translate(${right ? 101 : 58} 73) rotate(${angle})`}>
            <Sleeve top={kit.topOutfit}/>
            <g transform={`translate(0 32) rotate(${-angle})`}>
              {right && <Prop id={kit.heldItem}/>}
              <Hand grip={right && kit.heldItem !== "held_none"}/>
            </g>
          </g>;
        })}
      </g>
    </g>
    <g transform={p.running ? "translate(37 31) scale(.78)" : undefined}>
      <Companion id={kit.companion}/>
    </g>
  </>;
}
