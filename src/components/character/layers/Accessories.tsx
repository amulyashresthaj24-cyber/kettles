export function Glasses({ id }: { id: string }) {
  if (!id || id === "eye_none") return null;
  if (id === "eye_patch") return <>
    <path d="M56 39L82 46L97 41M76 41H90V50L85 54H80L76 50Z"/>
    <path stroke="var(--gold)" d="M80 46H86M83 43V49"/>
  </>;
  if (id === "eye_half") return <path fill="none" d="M59 48H73V52L69 55H63L59 52ZM73 49H76M76 48H90V52L86 55H80L76 52ZM90 48L97 45"/>;
  if (["eye_shades", "eye_goggles", "eye_star", "eye_cat"].includes(id)) return <>
    <path strokeWidth="3" d="M56 44H96"/>
    {[66,83].map(x => <g key={x} transform={`translate(${x} 47)`}>
      {id === "eye_star" ? <path fill="var(--gold)" d="M0 -10L3 -4L9 -3L5 2L6 8L0 5L-6 8L-5 2L-9 -3L-3 -4Z"/> :
        id === "eye_goggles" ? <circle r="8" fill="var(--sky)" strokeWidth="3"/> :
        <path fill={id === "eye_cat" ? "var(--berry)" : "var(--navy)"} transform={x===83 ? "scale(-1 1)" : undefined}
          d={id === "eye_cat" ? "M-11 -8L6 -4L7 2L3 6H-4Z" : "M-8 -5H7L5 4L1 6H-5Z"}/>}
      <path stroke="var(--paper)" d="M-1 -3L-4 1"/>
    </g>)}
  </>;
  if (id === "eye_visor") return <>
    <path fill="var(--navy)" d="M56 40H94L92 51L85 54H62L57 50Z"/>
    <path stroke="var(--sky)" strokeWidth="3" d="M59 45H91"/>
    <path stroke="var(--lime)" d="M64 43L61 49M68 43L65 49"/>
  </>;
  if (id === "eye_monocle") return <g fill="none" stroke="var(--brass)">
    <circle cx="83" cy="47" r="8"/>
    <path d="M90 50L94 56V62L90 67"/>
    <path stroke="var(--gold)" d="M85 41L89 45"/>
  </g>;
  return <g fill="none">
    {[66,83].map(x => id === "eye_round" ?
      <circle key={x} cx={x} cy="47" r="7.5"/> :
      <rect key={x} x={x-7} y="41" width="14" height="12" strokeWidth="3"/>)}
    <path d="M73 46H76M90 45L98 44M56 44H59"/>
  </g>;
}

export function Hat({ id }: { id: string }) {
  switch (id) {
    case "head_beret": return <>
      <path fill="var(--berry)" d="M48 25L54 17L86 9L100 12L110 21L106 29L56 34Z"/>
      <path strokeWidth="4" d="M57 33L100 29M77 13L74 7"/>
      <path stroke="var(--gold)" d="M61 22H68M64 19V25"/>
    </>;
    case "head_bucket": return <>
      <path fill="var(--pine)" d="M46 38L56 25L60 14L94 12L101 23L112 37L77 33Z"/>
      <path stroke="var(--mint)" d="M56 26L101 24M54 30L105 28"/>
    </>;
    case "head_straw": return <>
      <path fill="var(--gold)" d="M36 33L57 25L62 15L77 12L94 15L101 25L120 33L114 36L77 33L41 37Z"/>
      <path stroke="var(--berry)" strokeWidth="5" d="M58 25H100"/>
      <path stroke="var(--brass)" d="M47 32L55 30M103 30L112 32"/>
    </>;
    case "head_pilot": return <>
      <path fill="var(--brass)" d="M52 49V26L63 14L82 10L98 15L107 25V54H99L93 30H62L60 50Z"/>
      <path stroke="var(--paper)" strokeWidth="4" d="M53 24H105"/>
      {[66,86].map(x=><circle key={x} cx={x} cy="24" r="8" fill="var(--sky)" strokeWidth="3"/>)}
    </>;
    case "head_bow": return <path fill="var(--coral)" d="M94 20L80 10L78 23L83 31L94 24L106 32L111 18L108 11ZM91 18H98V25H91Z"/>;
    case "head_cap": return <>
      <path fill="var(--navy)" d="M53 34L55 24L63 16L76 12H91L102 18L107 26V38L91 35Z"/>
      <path fill="var(--wood)" d="M86 14L98 17L104 24L105 35H95L94 22Z"/>
      <path d="M88 32L74 29H51L42 33V37L67 36L86 38Z"/>
      <path stroke="var(--paper)" fill="none" d="M67 21H75V26H67ZM75 22H78V25H75M69 19V16M73 19V16"/>
    </>;
    case "head_beanie": return <>
      <path fill="var(--berry)" d="M53 35V22L61 14L75 9H89L101 16L107 26V36Z"/>
      <path stroke="var(--coral)" fill="none" d="M61 26L65 17M71 25L74 13M81 25V13M91 26L89 14M101 27L98 19"/>
      <path fill="var(--coral)" d="M51 27L72 24H89L108 28V38L88 34H70L51 38Z"/>
      <path fill="var(--paper)" d="M87 26H96V34H87Z"/>
    </>;
    case "head_headphones": return <>
      <path fill="none" strokeWidth="6" d="M52 44V31L58 20L69 14H90L101 20L106 31V44"/>
      <path stroke="var(--sky)" fill="none" d="M52 35L55 25L64 17L74 15H87L98 19L105 30"/>
      {[49,96].map(x => <g key={x} transform={`translate(${x} 39)`}>
        <rect width="13" height="19" rx="5" fill="var(--blue)"/>
        <path stroke="var(--lime)" d="M4 6V13M8 4V15"/>
      </g>)}
    </>;
    case "head_wizard": return <>
      <path fill="var(--night)" d="M40 35L58 26L77 4H99L112 17L92 13L101 26L120 33L114 37L78 32L45 39Z"/>
      <path fill="var(--gold)" d="M58 27L63 21L97 20L101 27L78 25Z"/>
      <path fill="var(--paper)" d="M76 18L81 23L76 28L71 23Z"/>
    </>;
    case "head_crown": return <>
      <path fill="var(--gold)" d="M56 10L68 19L79 6L90 19L103 10L98 29L76 26L59 29Z"/>
      <path fill="var(--coral)" d="M78 15L82 20L78 24L74 20Z"/>
    </>;
    default: return null;
  }
}

export function Pack({ id }: { id: string }) {
  switch (id) {
    case "back_wings": return <>{[false,true].map(mirror=><path key={String(mirror)} transform={mirror ? "translate(160) scale(-1 1)" : undefined} fill="var(--paper)" d="M61 80L23 53L29 73L38 78L27 76L36 90L47 92L37 94L50 106H61Z"/>)}</>;
    case "back_guitar": return <>
      <path fill="var(--wood)" d="M51 91L28 45L35 42L61 85L66 110L49 116L37 105L40 94Z"/>
      <path strokeWidth="4" d="M29 50L37 46M32 56L40 52"/>
      <circle cx="48" cy="101" r="6"/>
    </>;
    case "back_board": return <g transform="rotate(19 108 84)">
      <rect x="100" y="44" width="18" height="78" rx="9" fill="var(--coral)"/>
      <path stroke="var(--paper)" strokeWidth="4" d="M103 77L116 70M103 84L116 77"/>
      <path strokeWidth="6" d="M98 57H120M98 109H120"/>
    </g>;
    case "back_scroll": return <>
      <path fill="var(--blue)" d="M28 53L42 46L76 103L61 111Z"/>
      <path stroke="var(--paper)" d="M34 58L44 53M38 64L49 58M39 51L57 82"/>
    </>;
    case "back_quiver": return <>
      <path strokeWidth="3" d="M103 85L119 44M106 85L129 51M101 79L110 41"/>
      <path fill="var(--berry)" d="M106 40H114L110 51ZM116 43H124L117 54ZM127 48H135L124 60Z"/>
      <path fill="var(--brass)" d="M96 65L124 73L105 113H88Z"/>
    </>;
    case "back_satchel": return <>
      <path fill="var(--brass)" d="M35 96L58 92L62 116L39 121Z"/>
      <path fill="var(--wood)" d="M35 96L58 92L56 103L40 107Z"/>
      <path stroke="var(--gold)" strokeWidth="4" d="M46 102V109"/>
    </>;
    case "back_flag": return <>
      <path strokeWidth="3" d="M53 100L37 32"/>
      <path fill="var(--berry)" d="M37 33L11 47L42 52Z"/>
      <path stroke="var(--paper)" d="M28 44H36M32 40V48"/>
    </>;
    case "back_pack": return <>
      <path fill="var(--wood)" d="M86 64L99 61L112 65L118 80V107H94Z"/>
      <path fill="var(--brass)" d="M104 80H120V101H104Z"/>
      <path stroke="var(--paper)" d="M108 84H118M114 86V90"/>
    </>;
    case "back_cape": return <>
      <path fill="var(--berry)" d="M61 65H99L108 86L123 118L117 116L119 128L89 134L49 129L37 122L49 96Z"/>
      <path fill="none" stroke="var(--gold)" d="M42 120L51 125L91 130L114 125"/>
    </>;
    case "back_steam": return <>{[39,107].map(x => <g key={x} transform={`translate(${x} 54)`}>
      <path fill="var(--brass)" d="M0 0H13V15L17 22V50H-3V21L0 15Z"/>
      <path fill="var(--gold)" d="M-2 0H15V5H-2ZM-3 26H17V31H-3ZM-3 41H17V46H-3Z"/>
      <path stroke="var(--chalk)" fill="none" strokeWidth="3" d="M6 -4L3 -9L7 -15M12 -6L10 -11"/>
    </g>)}</>;
    default: return null;
  }
}

// Origin is the palm, so the prop stays registered when the sleeve moves.
export function Prop({ id }: { id: string }) {
  switch (id) {
    case "held_book": return <>
      <path fill="var(--lime)" d="M-5 -19H15V5H-5Z"/>
      <path stroke="var(--blue)" strokeWidth="3" d="M-1 -17V3M4 -12H12M4 -8H9"/>
    </>;
    case "held_pencil": return <path fill="var(--gold)" d="M-4 5L12 -25L18 -30L18 -22L1 8ZM11 -23L17 -20M-2 0L4 3"/>;
    case "held_brush": return <>
      <path stroke="var(--brass)" strokeWidth="5" d="M-3 7L10 -19"/>
      <path fill="var(--blue)" d="M6 -17L7 -25L18 -32L19 -23L13 -14Z"/>
      <path stroke="var(--chalk)" strokeWidth="4" d="M6 -18L14 -14"/>
    </>;
    case "held_mic": return <>
      <path strokeWidth="6" d="M-2 5L7 -14"/>
      <circle cx="9" cy="-17" r="7" fill="var(--slate)"/>
      <path stroke="var(--paper)" d="M4 -20L14 -15"/>
    </>;
    case "held_camera": return <>
      <path d="M-3 -12H5L7 -16H16L18 -12H23V3H-3Z" fill="var(--slate)"/>
      <circle cx="12" cy="-5" r="6" fill="var(--sky)" strokeWidth="3"/>
      <path stroke="var(--paper)" d="M0 -9H4M10 -7H12"/>
    </>;
    case "held_plant": return <>
      <path fill="var(--mint)" d="M9 -8L-2 -16L-3 -23L5 -20L9 -14L9 -26L14 -29L14 -17L22 -23L20 -15Z"/>
      <path fill="var(--coral)" d="M0 -11H20L16 3H4Z"/>
    </>;
    case "held_mug": return <>
      <path fill="none" strokeWidth="3" d="M6 -9H-3V0H6"/>
      <path fill="var(--paper)" d="M4 -12H21L20 1L17 4H8L5 1Z"/>
      <path stroke="var(--brass)" d="M6 -10H19"/>
      <path fill="var(--blue)" stroke="none" d="M10 -6H16V0H10Z"/>
      <path stroke="var(--chalk)" fill="none" d="M10 -15L8 -19L11 -23M16 -15L14 -20"/>
    </>;
    case "held_laptop": return <>
      <path fill="var(--slate)" d="M-7 -2L-10 -20H17L21 -2Z"/>
      <path fill="var(--chalk)" d="M-13 -2H22L19 2H-10Z"/>
      <path fill="var(--lime)" stroke="none" d="M4 -14L8 -10L4 -6L0 -10Z"/>
    </>;
    case "held_kettle": return <>
      <path fill="none" strokeWidth="3" d="M7 -9H-3V1H9"/>
      <path fill="var(--gold)" d="M5 -8L9 -11H17L21 -6L26 -10H30L22 0L19 4H7L4 0Z"/>
      <path strokeWidth="3" d="M8 -11H19M12 -14H15"/>
      <path stroke="var(--paper)" d="M9 -6L8 -2"/>
    </>;
    case "held_lantern": return <>
      <path fill="none" d="M1 0L8 -8L17 0"/>
      <path fill="var(--gold)" d="M3 0H17V14H3Z"/>
      <path fill="var(--brass)" d="M1 0L6 -5H14L19 0ZM1 14H19V17H1Z"/>
      <path fill="var(--paper)" stroke="none" d="M7 11L10 3L13 11Z"/>
    </>;
    default: return null;
  }
}
