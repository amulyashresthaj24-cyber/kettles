export const fabrics: Record<string, [string, string]> = {
  top_none: ["paper", "chalk"],
  top_studio: ["blue", "sky"],
  top_hoodie: ["navy", "slate"],
  top_sweater: ["wood", "paper"],
  top_apron: ["pine", "mint"],
  top_jacket: ["berry", "coral"],
  top_coat: ["paper", "chalk"],
  top_tunic: ["pine", "mint"],
  top_varsity: ["blue", "sky"],
  top_sailor: ["paper", "chalk"],
  top_flannel: ["berry", "coral"],
  top_rain: ["gold", "paper"],
};

export function Sleeve({ top }: { top: string }) {
  if (top === "top_none") return <>
    <path fill="var(--skin)" d="M-5 4H5V29H-5Z"/>
    <path fill="var(--paper)" d="M-6 -4H5L8 9H-8Z"/>
  </>;
  const [cloth, seam] = fabrics[top];
  return <g fill={`var(--${cloth})`}>
    <path d="M-4 -4L2 -6L7 -2L9 10L8 14L10 19L7 27L-5 28L-8 23L-7 17L-9 13L-8 3Z"/>
    <path stroke="none" fill={`var(--${seam})`} d="M-6 6L-3 0H0L-4 7L-3 13L-6 11ZM-6 17L1 14L-3 18L0 22L-5 21Z"/>
    {top === "top_jacket" && <path stroke="var(--paper)" strokeWidth="2" fill="none" d="M4 -2L6 12L4 16L6 24M1 1L3 12L1 16L3 24"/>}
    <path d="M-5 24L7 23V29L-5 30Z"/>
    <path stroke={`var(--${seam})`} strokeWidth="1.4" d="M-4 26L6 25"/>
  </g>;
}

export function Torso({ top, bib }: { top: string; bib: boolean }) {
  const [cloth, seam] = fabrics[top];
  return <>
    <path fill="var(--skin)" d="M72 59L71 69L78 76L87 69L86 57Z"/>
    <path fill="var(--paper)" d="M61 98H99L98 109L88 111H69L61 108Z"/>
    <path fill={`var(--${cloth})`} d="M59 71L71 65L77 71L86 65L101 70L98 88L102 99L98 105L86 107H69L59 104L57 98L61 88Z"/>
    <path stroke="none" fill={`var(--${seam})`} d="M62 76L65 72L64 86L69 91L62 89ZM60 98L66 101H84L93 98L90 103L68 104L61 102Z"/>
    <path fill="none" strokeWidth="1" d="M61 94L66 91M91 92L98 90M62 102L76 104L98 102"/>
    {top === "top_studio" && <>
      <path fill="var(--paper)" d="M69 67L78 71L85 67L82 105H69Z"/>
      <path fill="var(--blue)" d="M89 80H96V88L92 90L89 88Z"/>
    </>}
    {top === "top_hoodie" && <>
      <path fill="var(--slate)" d="M58 70L61 64L68 62L78 71L89 61L99 64L102 70L90 72L77 78L67 71Z"/>
      <path stroke="var(--paper)" fill="none" d="M71 74L70 85M84 74L85 82"/>
      <path fill="var(--blue)" d="M66 96L71 89H85L91 96V99H66Z"/>
      <path stroke="var(--lime)" fill="none" d="M89 78H94V82H89ZM94 79H96V81H94"/>
    </>}
    {top === "top_sweater" && <>
      <path fill="var(--paper)" d="M67 66L77 71L89 64L91 68L78 76L65 69Z"/>
      <path stroke="var(--brass)" strokeWidth="1" d="M65 75V96M69 76V99M73 78V99M77 79V99M81 78V99M85 76V99M89 74V98M93 74V96"/>
      <path stroke="var(--paper)" strokeWidth="4" d="M63 83H96"/>
    </>}
    {top === "top_jacket" && <>
      <path fill="var(--paper)" d="M68 66L77 70L89 65L77 84Z"/>
      <path fill="var(--berry)" d="M61 68L68 63L77 80L88 62L97 68L87 71L77 83L67 71Z"/>
      <path fill="none" d="M77 81V106M63 97L69 91M92 91L97 96"/>
      <path stroke="var(--paper)" d="M73 85H81M73 93H81M73 101H81"/>
      <path stroke="none" fill="var(--paper)" d="M87 76H95V82L91 85L87 82ZM65 77H67V80H70V82H67V85H65V82H62V80H65Z"/>
      <path stroke="var(--gold)" d="M77 85H79M77 93H79M77 101H79"/>
    </>}
    {top === "top_apron" && <>
      <path fill="var(--wood)" d="M68 67H71V77H85L87 67H91L89 85L98 91L100 115H59L61 90L68 85Z"/>
      <path fill="var(--brass)" d="M68 94H89V105L85 108H71L68 105Z"/>
      <path stroke="var(--paper)" d="M72 96H86M71 81H73M84 81H86"/>
      <path stroke="var(--blue)" strokeWidth="3" d="M79 99L82 88"/>
    </>}
    {top === "top_coat" && <>
      <path fill="var(--night)" d="M68 66L77 71L88 65L80 96Z"/>
      <path fill="var(--paper)" d="M61 95L77 98L78 108L69 123H54ZM98 94L78 98L80 108L89 123H104Z"/>
      <path fill="var(--chalk)" d="M68 63L78 89L88 63L95 71L90 74L93 77L78 91L64 76L68 74L63 71Z"/>
      <path fill="var(--gold)" d="M77 86L82 91L77 96L72 91Z"/>
      <path stroke="var(--brass)" d="M59 119H70M88 119H99"/>
    </>}
    {top === "top_tunic" && <>
      <path fill="var(--mint)" d="M61 67L70 62L78 71L88 62L99 66L92 74L75 79Z"/>
      <path fill="var(--brass)" d="M60 72L64 68L98 98L94 102Z"/>
      <path fill="var(--navy)" d="M60 96L99 97V103L60 102Z"/>
      <path fill="var(--gold)" d="M74 96H83V103H74Z"/>
    </>}
    {top === "top_varsity" && <>
      <path stroke="var(--paper)" fill="none" strokeWidth="3" d="M66 69L78 76L90 67M62 101H98M78 76V104"/>
      <path fill="var(--gold)" d="M85 78H95V87L90 90L85 87Z"/>
    </>}
    {top === "top_sailor" && <>
      <path stroke="var(--blue)" strokeWidth="3" d="M62 81H97M62 88H97M61 95H99"/>
      <path fill="var(--berry)" d="M64 68L78 75L91 67L81 80V91L75 88L76 80Z"/>
    </>}
    {top === "top_flannel" && <>
      <path fill="none" strokeWidth="3" d="M62 78H97M61 89H98M61 100H98M68 69V105M79 72V106M90 68V105"/>
      <path stroke="var(--wood)" d="M64 84H96M74 73V102M85 72V102"/>
    </>}
    {top === "top_rain" && <>
      <path fill="var(--brass)" d="M60 68L66 62L78 72L90 62L98 69L79 79Z"/>
      <path d="M78 78V106M62 92H73M84 92H97"/>
      <path stroke="var(--paper)" strokeWidth="4" d="M61 86H98"/>
    </>}
    {bib && <>
      <path fill="var(--blue)" d="M65 70H69L71 82H86L89 70H93L91 90L99 99L98 110H61V99L66 91Z"/>
      <path fill="var(--sky)" d="M71 89H86V97L78 101L71 97Z"/>
      <path stroke="var(--gold)" strokeWidth="3" d="M69 85H72M85 85H88"/>
    </>}
  </>;
}

export const footwear: Record<string, [string, string, string]> = {
  shoe_none: ["paper", "chalk", "paper"],
  shoe_court: ["paper", "blue", "lime"], shoe_hiker: ["brass", "wood", "gold"],
  shoe_loafer: ["navy", "brass", "gold"], shoe_runner: ["sky", "lime", "blue"],
  shoe_high: ["berry", "paper", "coral"], shoe_slip: ["navy", "paper", "chalk"],
  shoe_rain: ["gold", "brass", "paper"], shoe_oxford: ["paper", "brass", "navy"],
  shoe_skate: ["pine", "mint", "paper"], shoe_clog: ["coral", "berry", "gold"],
};

export function Leg({ bottom, shoes, knee, ankle }: {
  bottom: string; shoes: string; knee: number; ankle: number;
}) {
  const [base, trim, accent] = footwear[shoes];
  const tall = ["shoe_rain", "shoe_high", "shoe_hiker"].includes(shoes);
  const denim = bottom === "bot_overalls";
  const short = ["bot_none", "bot_shorts", "bot_pleated", "bot_check"].includes(bottom);
  const fabric: Record<string, string> = {
    bot_cargo: "pine", bot_jeans: "blue", bot_track: "navy", bot_linen: "paper",
    bot_check: "berry", bot_boots: "brass",
  };
  const cloth = `var(--${fabric[bottom] ?? (denim ? "blue" : short ? "wood" : "slate")})`;
  return <>
    <path fill={short ? "var(--skin)" : cloth} d="M-7 114H7V123H-7Z"/>
    <path fill={cloth} d={short ? "M-11 102H11V117L-11 118Z" : "M-11 102H11L10 118L7 122H-8L-12 117Z"}/>
    {!short && <path fill={denim ? "var(--sky)" : "var(--chalk)"} stroke="none"
      d="M-9 108L-6 112L-7 118L-3 122L-7 121L-9 119Z"/>}
    {bottom === "bot_check" && <path stroke="var(--paper)" d="M-10 113H10M-5 107V117M3 107V117"/>}
    {bottom === "bot_track" && <path stroke="var(--coral)" d="M-8 108V119M-4 108V119"/>}
    {bottom === "bot_cargo" && <path fill="var(--mint)" d="M-12 111H-1V120H-12ZM-12 114H-1"/>}
    {bottom === "bot_jeans" && <path stroke="var(--sky)" d="M-5 117H5M-4 120H2"/>}
    <g transform={`rotate(${knee} 0 120)`}>
      <path fill={short ? "var(--skin)" : cloth} d="M-7 119L-8 126L-6 134H6L8 126L7 119"/>
      <path fill={short ? "var(--paper)" : "var(--navy)"} d={short ? "M-7 124H7V135H-7Z" : "M-9 128H8V133H-9Z"}/>
      {denim && <path fill="var(--navy)" d="M-7 116H5V124H-7Z"/>}
      {bottom === "bot_boots" && <path fill="var(--wood)" d="M-9 120H9L7 131H-7Z"/>}
      <g transform={`rotate(${ankle} 0 133)`}>
        {shoes === "shoe_none" ? <path fill="var(--paper)" d="M-7 131H6V142H-12V138L-7 136Z"/> : <g fill={`var(--${base})`}>
          {tall && <path d="M-8 126H7V136H-8Z"/>}
          <path d="M-7 132H7L9 138V143H-15V138L-10 136Z"/>
          <path fill={`var(--${trim})`} d={shoes === "shoe_skate" ? "M-12 137L6 133L1 138Z" : "M-7 133H1L-4 138H-12Z"}/>
          <path strokeWidth="1" d="M-14 140H8M-6 134L-4 136M-8 136L-6 138"/>
          <path fill={`var(--${accent})`} stroke="none" d="M1 137L6 134V138H1Z"/>
          {tall && <path stroke={`var(--${trim})`} d="M-7 129H6"/>}
          {shoes === "shoe_slip" && <path stroke="var(--paper)" d="M-2 134H1M2 137H5M-5 137H-2"/>}
          {shoes === "shoe_clog" && <path d="M-9 138H-7M-4 138H-2M0 138H2"/>}
        </g>}
      </g>
    </g>
  </>;
}

export function Skirt() {
  return <g>
    <path fill="var(--night)" d="M60 104H99L107 120L95 123H61L53 120Z"/>
    <path stroke="var(--chalk)" fill="none" d="M64 110L60 119H100L96 110M72 110L70 119M80 110V119M88 110L90 119"/>
  </g>;
}
