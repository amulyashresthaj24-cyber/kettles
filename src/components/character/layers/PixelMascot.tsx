import { createContext, memo, useContext } from "react";
import { dyePigment, dyes, type Dye } from "@/lib/rpg/capsule";
import type { Look } from "@/lib/rpg/wardrobe";
import { cuffs, grips, hats, legLengths, necklines, runningHips, type Pose } from "@/lib/rpg/rig";
import art from "./paths.json";
import { Features } from "./Body";

type Pigments = Record<string, string>;
const layers: Record<string, Record<string, Pigments>> = art;
const base = "base_clean";
const GarmentColors = createContext<Record<string, Dye>>({});

export const Piece = memo(function Piece({ id, part }: { id: string; part?: string }) {
  const dye = useContext(GarmentColors)[id];
  const tint = dye && dye !== "Original" ? `var(--${dyes[dye]})` : "";
  const layer = layers[id];
  if (!layer) return null;
  const groups = part ? [part] : Object.keys(layer);
  return <g data-item={id} data-part={part} stroke="none">
    {groups.map(group => layer[group] && <g key={group}>
      {Object.entries(layer[group]).map(([paint, path]) => <path key={paint} fill={dyePigment(paint, tint)} d={path}/>)}
    </g>)}
  </g>;
});

type Props = Look & { pose: Pose };
type Limb = Pick<Props, "equipped" | "pose"> & { side: "L" | "R" };

// Match the cloth behind a bend to the corresponding patch of fabric.
// Paint underneath the two pieces so there's no outlined ball joint.
function lining(id: string, part: string) {
  const pigments = Object.entries(layers[id]?.[part] ?? {});
  return pigments.filter(([key]) => key !== "var(--line)")
    .sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? "var(--skin)";
}

function Palm({ waving, gripping, fist }: { waving: boolean; gripping: boolean; fist: boolean }) {
  return <g stroke="var(--line)" strokeWidth="1.7" strokeLinejoin="round" fill="var(--skin)">
    <path d={waving ? "M-5 -3H5V3L8 6V9L5 8V14H2V16H-2V15H-5V12H-7V6Z"
      : gripping ? "M-4 -3L5 -2V5L3 9L-4 11H-8L-9 9L-6 6H-10V3L-6 1Z"
      : fist ? "M-5 -2H4L6 2V7L3 10H-4L-7 7V1Z"
      : "M-4 -3H4L5 3V9L2 13H-2L-5 9V6L-6 5V3L-4 1Z"}/>
    <path stroke="var(--shade)" strokeWidth="1.4" fill="none" d={waving ? "M-2 10V15M2 10V14"
      : gripping ? "M-6 6L-2 4M-5 9L-2 7" : "M-2 6V10M1 7V10"}/>
  </g>;
}

function Arm({ equipped: kit, pose: p, side }: Limb) {
  const right = side === "R";
  const top = kit.topOutfit;
  const bare = top === "top_none";
  const grip = right && grips[kit.heldItem];
  const tucked = grip && p.running;
  const angle = tucked ? -23 + p.rightArm * .18 : right ? p.rightArm : p.leftArm;
  const elbow = tucked ? 71 + p.rightArm * .16 : right ? p.rightElbow : p.leftElbow;
  const sx = right ? 116 : 77, ex = right ? (bare ? 117 : 122) : (bare ? 74 : 71);
  const arm = "arm" + side, wrist = "wrist" + side;
  const [lx, ly, rx, ry] = cuffs[top];
  const x = right ? rx : lx, y = right ? ry : ly;
  const moving = angle !== 0 || elbow !== 0;
  const waving = !right && angle >= 38 && elbow >= 60;
  const rotation = -(angle + elbow) * (kit.heldItem === "held_book" ? .93 : 1);
  const prop = grip && <g transform={`translate(${x - 2} ${y + 6}) rotate(${rotation}) translate(${-grip[0]} ${-grip[1]})`}>
    <Piece id={kit.heldItem}/>
  </g>;
  const tuckedProp = ["held_book", "held_laptop", "held_camera"].includes(kit.heldItem);
  const cloth = bare ? base : top;
  return <g data-joint={arm} transform={`rotate(${angle} ${sx} 80)`}>
    {!moving && !bare && <Piece id={top} part={"hem" + side}/>}
    {moving && <>
      <path fill={bare ? "var(--paper)" : lining(top, arm)}
        d={right ? "M109 76L116 73L123 77L124 87L113 91Z" : "M70 84L73 76L80 74L84 80L80 89Z"}/>
      <path transform={`translate(${ex} 102) scale(${bare ? .55 : .94})`}
        fill={bare ? "var(--skin)" : lining(top, wrist)}
        stroke="var(--line)" strokeWidth={bare ? 3 : 1.6}
        d="M-7 -7H6L9 -4L10 2L7 7L2 9L-5 8L-9 5L-10 -1Z"/>
    </>}
    <Piece id={cloth} part={arm}/>
    <g data-joint={wrist} transform={`rotate(${elbow} ${ex} 102)`}>
      {tuckedProp && prop}
      <g transform={`translate(${x} ${y})`}>
        {grip && <path fill="var(--skin)" d="M-4 -4H4V3H-4Z"/>}
        {!grip && <Palm waving={waving} gripping={false} fist={p.running}/>}
      </g>
      <Piece id={cloth} part={wrist}/>
      {!tuckedProp && prop}
      {grip && <g transform={`translate(${x} ${y + 1})`}>
        <Palm waving={false} gripping fist={false}/>
        {bare && <path fill="var(--skin)" d="M-4 -6H4V1H-4Z"/>}
      </g>}
    </g>
  </g>;
}

function Leg({ equipped: kit, pose: p, side }: Limb) {
  const left = side === "L", x = left ? 83 : 106;
  const angle = left ? p.leftLeg : p.rightLeg;
  const knee = left ? p.leftKnee : p.rightKnee;
  const ankle = left ? p.leftFoot : p.rightFoot;
  const thigh = "thigh" + side, shin = "shin" + side;
  const pants = kit.bottoms;
  const long = Boolean(layers[pants]?.[shin]);
  const tall = kit.shoes === "shoe_rain";
  const shod = kit.shoes !== "shoe_none";
  const bare = pants === "bot_none" || pants === "bot_pleated";
  const center = p.running ? runningHips[side] - x : 0;
  const { hip, thigh: length, shin: lower } = legLengths;
  const sole = left ? 198 : 202;
  // Turn a pair of illustrated three-quarter shoes into two independent
  // feet. Seat each ankle inside the opening and keep the far sole higher.
  const shoeX = left ? -3 : -2;
  const width = tall ? .86 : .92;
  const high = ["shoe_high", "shoe_hiker"].includes(kit.shoes);
  const low = ["shoe_clog", "shoe_loafer", "shoe_slip"].includes(kit.shoes);
  const cuff = !shod ? 1 : tall ? .81 : high ? .94 : low ? 1.33 : 1.2;
  return <g data-joint={thigh} transform={`translate(${center} 0) rotate(${angle} ${x} ${hip})`}>
    {angle !== 0 && <path fill={lining(bare ? base : pants, thigh)}
      transform={`translate(${x} 128)`} d="M-10 -4L-6 -9H6L10 -4V10H-10Z"/>}
    {knee !== 0 && <path fill={long ? lining(pants, shin) : "var(--skin)"}
      transform={`translate(${x} 159) scale(${long ? 1 : .56})`}
      stroke="var(--line)" strokeWidth={long ? 1.6 : 2.8}
      d="M-9 -7H8L10 -2V5L6 9H-6L-10 4V-3Z"/>}
    {!long && <Piece id={base} part={thigh}/>}
    {!bare && <Piece id={pants} part={thigh}/>}
    <g data-joint={shin} transform={`rotate(${knee} ${x} ${hip + length})`}>
      {(!shod || !long) && <Piece id={base} part={shin}/>}
      {shod && !tall && <g transform={`translate(${x} 0)`}>
        <path fill="var(--paper)" stroke="var(--line)" strokeWidth="1.4"
          d="M-5 175L-4 181L-6 186L-2 189H4L5 183L5 175Z"/>
        <path fill="var(--chalk)" d="M-4 176H4V180L-4 182Z"/>
      </g>}
      {long && <g transform={`translate(0 159) scale(1 ${cuff}) translate(0 -159)`}>
        <Piece id={pants} part={shin}/>
      </g>}
      {!shod && ankle !== 0 && <path fill="var(--paper)" transform={`translate(${x} 0)`}
        d="M-4 180H4V187H-4Z"/>}
      <g data-joint={"foot" + side} transform={`rotate(${ankle} ${x} ${hip + length + lower})`}>
        <g transform={shod ? `translate(${x + shoeX} ${sole}) scale(${width} .93) translate(${-x} ${-sole})` : undefined}>
          <Piece id={shod ? kit.shoes : base} part={"foot" + side}/>
        </g>
      </g>
    </g>
  </g>;
}

function Face({ appearance, equipped: kit, pose: p }: Props) {
  const hat = hats[kit.headwear];
  const glasses = kit.eyewear === "eye_round" ? 2 : 0;
  const turnX = Math.sign(p.gazeX);
  return <g data-joint="head" transform={`translate(${p.dx} ${p.dy + 1}) rotate(${p.tilt} 94 62)`}>
    {["swept", "shag", "curly", "bob", "braids"].includes(appearance.hairStyle) &&
      <path fill="var(--hair-shadow)" d="M102 49H120L117 56L110 59L106 63H102Z"/>}
    <Piece id={base} part="head"/>
    <g stroke="var(--line)" transform={`translate(${15 + turnX} ${-2 + Math.sign(p.gazeY)})`}>
      <Features expression={appearance.expression} blink={p.blink} gazeX={p.gazeX} gazeY={p.gazeY}/>
    </g>
    <g transform={hat ? "translate(96 10) scale(.91 .8) translate(-96 0)" : undefined}>
      <Piece id={"hair_" + appearance.hairStyle}/>
    </g>
    <g transform={`translate(${glasses + turnX} ${(glasses ? -1 : 0) + Math.sign(p.gazeY)})`}>
      <Piece id={kit.eyewear}/>
    </g>
    <g transform={hat ? `translate(${96 + hat[2]} 0) scale(${hat[0]} ${hat[1]}) translate(-96 0)` : undefined}>
      <Piece id={kit.headwear}/>
    </g>
  </g>;
}

function Neck({ top }: { top: string }) {
  const curve = necklines[top] ?? "M88 67Q92 71 98 69L102 65";
  return <g strokeLinejoin="round">
    <path fill="var(--skin)" stroke="var(--line)" strokeWidth="1.4"
      d={curve + "Q101 63 102 55H90V63Q90 65 88 66Z"}/>
    <path fill="var(--shade)" d="M91 58H101L100 63L91 66Z"/>
  </g>;
}

export function PixelMascot({ appearance, equipped: kit, pose: p }: Props) {
  const bare = kit.topOutfit === "top_none";
  const farArm = <Arm equipped={kit} pose={p} side="L"/>;
  const colors = appearance.style?.colors;
  const pigments = colors ? {
    [kit.topOutfit]: colors.top, [kit.bottoms]: colors.bottom,
    [kit.shoes]: colors.shoes, [kit.headwear]: colors.hat,
  } : {};
  return <GarmentColors.Provider value={pigments}><g stroke="none">
    <g transform={`translate(0 ${p.lift})`}>
      <g transform={`rotate(${p.lean} 94 119)`}><Piece id={kit.backAccessory}/></g>
      <Leg equipped={kit} pose={p} side="L"/>
      <Leg equipped={kit} pose={p} side="R"/>
      <g transform={p.running ? "translate(95 0) scale(.71 1) translate(-95 0)" : undefined}>
        <Piece id={kit.bottoms === "bot_none" ? base : kit.bottoms} part="main"/>
      </g>
      <g transform={`translate(0 ${p.shoulders}) rotate(${p.lean} 94 119)`}>
        {p.running && farArm}
        {bare ? <Piece id={base} part="tee"/> :
          <path fill="var(--line)" d="M81 76L106 74L113 82V112L110 121H75L79 91Z"/>}
        <Piece id={kit.topOutfit} part="main"/>
        <Neck top={kit.topOutfit}/>
        {!p.running && farArm}
        <Face appearance={appearance} equipped={kit} pose={p}/>
        <Arm equipped={kit} pose={p} side="R"/>
      </g>
    </g>
    <g transform={p.running ? "translate(46 36) scale(.82)" : undefined}>
      <Piece id={kit.companion}/>
    </g>
  </g></GarmentColors.Provider>;
}
