import type { CharacterAppearance } from "@/lib/rpg/types";

export const cuts = {
  braids: "M53 44V28L61 18L76 13L92 15L103 24L107 38L104 49L109 55L105 62L110 70L103 82L96 71L100 64L95 58L96 46L81 34L78 25L72 34L60 40L59 53L63 62L58 68L61 75L54 81L49 69L52 62L48 55Z",
  fade: "M56 43V24L61 18L70 17L75 13L89 16L97 15L104 24V42L96 44L90 34H61V42Z",
  shag: "M49 56L55 42L48 43L56 30L53 28L66 17L80 11L92 17L100 16L99 21L110 32L104 33L112 45L106 44L113 59L103 56L101 66L94 59L94 40L81 31L83 41L74 34L64 42L64 36L59 46L58 60Z",
  parted: "M55 50L51 34L56 23L67 16H76L80 19L87 15L98 20L105 31L102 48L96 45L93 36L83 32L79 24L74 34L61 39Z",
  swept: "M56 48L51 43H54L50 36L55 37L53 29L59 29L57 21L65 22L63 16L73 17L79 12L88 14L94 18H100L105 26L104 30L110 34L107 42L111 44L105 50L106 55L97 61L94 53L96 43L89 38L86 32L87 39L78 36L72 29L68 37L62 42L58 42Z",
  crop: "M57 46L54 36L56 25L65 18L75 15L91 17L101 24L105 36L100 47L94 46L91 36L84 32L75 35L76 31L63 36L60 46Z",
  curly: "M57 48L50 44L51 38L47 33L51 26L55 26L54 20L60 15H66L72 10L80 13L87 10L94 16L101 15L106 21L105 26L112 31L109 38L112 43L107 49L108 54L100 58L94 51L94 42L87 40L83 34L77 38L71 34L64 39L60 39Z",
  bob: "M54 61L54 35L58 23L68 16L80 13L95 17L104 26L107 48L111 61L104 66L93 66L96 53L93 37L86 30L85 38L71 37L70 30L66 38H60L62 56L66 64H55L50 61Z",
  bun: "M56 46L53 32L59 23L70 17L83 16L87 9L93 6H102L109 12L111 19L106 26L101 27L106 35L102 47L95 48L93 39L82 34L76 27L70 35L61 39L59 46Z",
  spiky: "M56 47L49 37L55 36L49 22L62 27L62 13L72 20L78 8L85 19L96 10L94 22L108 17L102 29L112 29L105 39L108 48L96 55L94 41L83 32L84 39L74 32L65 40L65 34L60 44Z",
};

export function Head({ appearance, blink, covered, gazeX, gazeY }: {
  appearance: CharacterAppearance;
  blink: boolean;
  covered: boolean;
  gazeX: number;
  gazeY: number;
}) {
  const { expression, hairStyle } = appearance;
  return <>
    <path fill="var(--skin)" d="M57 35L66 24H92L100 33V48L95 56L89 61L81 65H71L63 61L57 53Z"/>
    <path fill="var(--shade)" stroke="none" d="M58 38L73 27L96 35V50L90 59L80 64H71L68 61H79L88 55V42L74 36L61 41Z"/>
    <path fill="var(--skin)" d="M94 46L99 43L103 46V51L99 55H94"/>
    <path stroke="var(--brass)" strokeWidth="1" fill="none" d="M96 51L99 48V50M72 50L70 53H73"/>
    <Features expression={expression} blink={blink} gazeX={gazeX} gazeY={gazeY}/>
    <Hair hairStyle={hairStyle} covered={covered}/>
  </>;
}

export function Features({ expression, blink, gazeX, gazeY }: {
  expression: CharacterAppearance["expression"]; blink: boolean; gazeX: number; gazeY: number;
}) {
  const smile = expression === "cheerful";
  return <>
    {[66,83].map(x => <g key={x} transform={`translate(${x} 47)`}>
      {blink || smile || expression === "sleepy" || expression === "proud" || (expression === "wink" && x === 83) ?
        <path d={smile || expression === "proud" ? "M-3 1V-1L0 -3L3 -1V1" : "M-3 1H3"} fill="none"/> :
        <>
          <path fill="var(--paper)" stroke="none" d="M-4 -3H-3V-4H3V-3H4V3H3V4H-3V3H-4Z"/>
          <g transform={`translate(${gazeX} ${gazeY})`} stroke="none">
            <path d="M-2 -3H1V-2H2V2H1V3H-2Z"/>
            <path fill="var(--paper)" d="M0 -2H2V0H0Z"/>
          </g>
        </>}
      <path transform={x === 83 ? expression === "curious" ? "translate(0 -3) scale(-1 1)" : "scale(-1 1)" : undefined} strokeWidth="1.6"
        d={expression === "determined" ? "M-4 -9L3 -6" : expression === "focused" ? "M-4 -6H3" : "M-4 -7L-1 -8H2"} fill="none"/>
    </g>)}
    <path strokeWidth="1.4" fill={smile ? "var(--berry)" : "var(--paper)"}
      d={smile || expression === "grin" ? "M70 55H80L78 59H73Z" :
        expression === "amazed" ? "M73 55H77V59H73Z" :
        expression === "proud" || expression === "wink" ? "M71 57H77L80 54" :
        expression === "calm" ? "M71 56L74 57H77L79 55" : "M72 57H78"}/>
    <path stroke="var(--coral)" opacity=".65" d="M61 53H66M84 53H89"/>
  </>;
}

export function Hair({ hairStyle, covered }: { hairStyle: CharacterAppearance["hairStyle"]; covered: boolean }) {
  if (hairStyle === "none") return null;
  return <>
    <g transform={covered ? "translate(0 12) scale(1 .75)" : undefined}>
      <path fill="var(--hair)" d={cuts[hairStyle]}/>
      <path fill="var(--glint)" stroke="none" d="M60 28L66 22L73 21L69 25H65L63 28ZM82 20L88 21L92 25L87 24ZM95 28L99 30L101 35L97 32Z"/>
    </g>
  </>;
}

export function Hand({ grip }: { grip?: boolean }) {
  return <g>
    <path fill="var(--skin)" d={grip ? "M-5 -5H4L7 -2V3L4 6H-3L-6 2Z" : "M-5 -5H4L6 0V3H4V7L0 8L-4 6L-6 1Z"}/>
    <path stroke="var(--brass)" strokeWidth="1" fill="none" d={grip ? "M0 -3H5M1 0H6M1 3H4" : "M2 1V5M-2 4V6"}/>
  </g>;
}
