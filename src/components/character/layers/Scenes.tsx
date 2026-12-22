function Fern({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x} ${y})`}>
    <path fill="var(--pine)" d="M0 0L-12 -9L-15 -22L-6 -18L-3 -12L-4 -29L2 -34L5 -22L3 -13L10 -23L16 -24L12 -9Z"/>
    <path stroke="var(--mint)" d="M0 0V-24M0 -3L-10 -15M0 -4L10 -17"/>
    <path fill="var(--wood)" d="M-11 -5H11L8 12H-8Z"/>
  </g>;
}

export function Scene({ id }: { id: string }) {
  const night = id === "bg_observatory" || id === "bg_arcade";
  const wild = id === "bg_harbor" || id === "bg_ridge";
  return <g stroke="var(--grid)" strokeWidth="1">
    <rect width="160" height="160" fill={night ? "var(--night)" : "var(--wall)"}/>
    {id === "bg_studio" && Array.from({length: 10}, (_, i) =>
      <path key={i} d={`M${8+i*16} 0v160M0 ${8+i*16}h160`}/>)}
    {night && <>
      {Array.from({length: 22}, (_, i) =>
        <path key={i} stroke="var(--paper)" d={`M${(47*i)%160} ${(23*i)%89}h3m-1 -1v3`}/>)}
      {id === "bg_observatory" ? <>
        <circle cx="128" cy="36" r="14" fill="var(--gold)" stroke="none"/>
        <circle cx="122" cy="31" r="13" fill="var(--night)" stroke="none"/>
        <path stroke="var(--slate)" strokeWidth="5" fill="none" d="M0 70L17 21L52 0M160 74L148 22L111 0M0 80H160"/>
        <path fill="var(--navy)" stroke="var(--sky)" d="M4 82L34 55L42 65L12 90ZM20 81L9 125H13L22 87L32 125H36L25 80Z"/>
      </> : [3,119].map(x => <g key={x} transform={`translate(${x} 38)`}>
        <path fill="var(--navy)" stroke="var(--sky)" d="M0 0H37V90H0V53L6 43V19L0 16Z"/>
        <path stroke="var(--coral)" strokeWidth="6" d="M5 9H32M4 54H32"/>
        <path fill="var(--mint)" d="M10 22H32V42H10Z"/>
        <path stroke="var(--night)" strokeWidth="3" d="M14 33H28M17 29H25M18 35V38M24 35V38"/>
      </g>)}
    </>}
    {wild && <>
      <path fill="var(--chalk)" d="M0 0H160V124H0Z"/>
      <circle cx="32" cy="32" r="18" fill="var(--gold)" stroke="none"/>
      <path fill="var(--slate)" d="M0 62L22 47L64 85L123 31L160 70V127H0Z"/>
      <path fill="var(--paper)" d="M107 46L123 31L139 48L126 43L121 49L119 43Z"/>
      {id === "bg_harbor" ? <>
        <path fill="var(--sky)" d="M0 78H160V128H0Z"/>
        <path fill="var(--paper)" d="M8 92L28 60V92ZM31 67V92H42Z"/>
        <path fill="var(--berry)" d="M6 95H45L39 102H13Z"/>
        <path stroke="var(--paper)" d="M3 111H28M119 89H150M132 93H159"/>
      </> : [2,22,40,122,148].map(x=><path key={x} fill="var(--pine)" transform={`translate(${x} ${x%17})`} d="M0 55L-13 81H-7L-19 105H-4V125H4V105H19L8 81H14Z"/>)}
    </>}
    {!night && !wild && id !== "bg_studio" && <>
      <path fill="var(--chalk)" strokeWidth="5" d="M9 11H151V93H9ZM40 11V93M119 11V93M9 44H151"/>
      <path stroke="var(--paper)" strokeWidth="4" d="M14 36L31 19M24 37L32 29M124 33L142 15"/>
      {id === "bg_cafe" && <>
        {Array.from({length:10},(_,i)=><rect key={i} x={16*i} width="16" height="26" rx="4" fill={i%2 ? "var(--paper)" : "var(--berry)"}/>)}
        <path stroke="var(--brass)" strokeWidth="4" d="M0 61H160M0 70H160M0 79H160"/>
      </>}
      {id === "bg_library" && [0,120].map(x=><g key={x} transform={`translate(${x} 0)`}>
        <rect width="40" height="128" fill="var(--brass)"/>
        {[7,45,83].map(y=><g key={y}>{["pine","berry","gold","paper","blue"].map((color,i)=>
          <rect key={color} x={3+i*7} y={y+i%3*4} width="7" height={32-i%3*4} fill={`var(--${color})`}/>)}</g>)}
      </g>)}
      {id === "bg_garden" && <>
        <path fill="none" stroke="var(--pine)" strokeWidth="4" d="M0 60L48 0M160 60L112 0M0 0L48 60M160 0L112 60"/>
        <Fern x={20} y={64}/><Fern x={139} y={64}/>
      </>}
      <path fill="var(--wood)" d="M0 100H160V111H0ZM9 111H15V130H9ZM145 111H151V130H145Z"/>
      {id === "bg_loft" && <><Fern x={20} y={88}/><Fern x={138} y={88}/><Fern x={113} y={38}/></>}
      {id === "bg_desk" && <>
        <path stroke="var(--brass)" strokeWidth="4" fill="none" d="M8 98H35M22 98L12 62L31 52"/>
        <path fill="var(--gold)" d="M26 52L34 46L48 56L31 66Z"/>
        <Fern x={136} y={88}/>
      </>}
    </>}
    <path fill={night ? "var(--navy)" : "var(--surface)"} d="M0 126H160V160H0Z"/>
    <path d="M0 135H160M0 152H160M8 126L0 151M152 126L160 151M42 126L31 160M118 126L129 160"/>
    <ellipse cx="80" cy="143" rx="41" ry="5" fill="var(--line)" opacity=".25"/>
  </g>;
}

export function Companion({ id }: { id: string }) {
  if (!id || id === "comp_none") return null;
  const coats: Record<string, string> = {
    comp_cat: "navy", comp_dog: "wood", comp_fox: "coral", comp_bunny: "paper",
    comp_frog: "mint", comp_bot: "chalk", comp_owl: "brass", comp_bee: "gold",
    comp_wisp: "sky", comp_kettle: "blue",
  };
  return <g transform="translate(129 132)" fill={`var(--${coats[id]})`} strokeWidth="1.5">
    {id === "comp_kettle" && <>
      <path fill="none" strokeWidth="3" d="M-6 -6L-15 -16L-19 -14L-12 -2M8 -8H17V2H10"/>
      <path d="M-11 5V-4L-7 -10H7L12 -4V5L8 9H-7ZM-8 -11H8M-2 -14H2"/>
    </>}
    {id === "comp_bot" && <>
      <path d="M0 -10V-16M-12 -10H12V5H7V10H-7V5H-12Z"/>
      <circle cy="-16" r="3" fill="var(--coral)"/>
      <path strokeWidth="4" d="M-8 -3H8"/>
    </>}
    {id === "comp_bee" && <>
      <path fill="var(--paper)" d="M0 -6L-12 -17L-16 -11L-12 -5H12L16 -11L12 -17Z"/>
      <ellipse rx="12" ry="9"/>
      <path strokeWidth="3" d="M-8 4H8M-7 -6H7"/>
    </>}
    {id === "comp_wisp" && <path d="M0 9L-10 4L-11 -4L-5 -11L-4 -18L3 -10L9 -12L12 1L8 7Z"/>}
    {id === "comp_frog" && <path d="M-13 8L-10 0L-11 -8L-7 -12L-2 -8H3L7 -12L11 -8L10 0L14 8Z"/>}
    {id === "comp_bunny" && <path d="M-10 6L-11 -3L-6 -8L-10 -19L-6 -23L-2 -19L0 -9L4 -23H9L10 -19L6 -7L11 -2L9 7L0 10Z"/>}
    {["comp_cat","comp_dog","comp_owl","comp_fox"].includes(id) && <>
      <path d="M-10 6L-14 0L-12 -14L-5 -8H5L12 -14L14 0L9 8L0 10Z"/>
      {id === "comp_dog" && <path fill="var(--brass)" d="M-11 -12L-17 -5V2H-11L-7 -8ZM11 -12L17 -5V2H11L7 -8Z"/>}
      {id === "comp_owl" && <><circle cx="-5" cy="-1" r="6" fill="var(--paper)"/><circle cx="5" cy="-1" r="6" fill="var(--paper)"/></>}
      <path fill="var(--paper)" stroke="none" d="M-9 4L0 0L9 4L3 8H-3Z"/>
      <path fill="var(--brass)" d="M-2 2H2L0 4Z"/>
    </>}
    <path stroke={["comp_cat","comp_bot","comp_kettle"].includes(id) ? "var(--paper)" : "var(--line)"} strokeWidth="3" d="M-5 -3V1M5 -3V1"/>
  </g>;
}
