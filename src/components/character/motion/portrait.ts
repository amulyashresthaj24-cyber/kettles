import type { Mood } from "@/lib/rpg/pleats";

type Paint = CanvasRenderingContext2D;
type Token = (key: string) => string;

// All three layers register to the same 192 × 208 bind pose. The face can
// turn a little inside the hairline without taking the ear or jaw with it.
export function portrait(token: Token, longHair: boolean, wink = false, bare = false) {
  const ink = token("hair-deep"), hair = token("hair"), lock = token("hair-light");
  const rim = token("hair-auburn"), copper = token("hair-copper"), glint = token("hair-shine");
  const skin = token("skin"), high = token("skin-light"), mid = token("skin-mid");
  const low = token("skin-low"), edge = token("skin-edge"), pink = token("skin-pink");
  const white = token("foam"), silver = token("chalk");
  function draw(c: Paint, fill: string, d: string) {
    c.fillStyle = fill;
    c.fill(new Path2D(d));
  }

  function head(c: Paint) {
    // The nape is behind the cheek. Keep the neck free to articulate under the jaw.
    if (!bare) {
      draw(c, ink, "M68 26H120V33H125V45H123V51H120V55H116V60H110V63H103V58H83V55H77V50H72V45H68Z");
      draw(c, hair, "M101 53H115V55H112V58H108V60H103Z");
      draw(c, rim, "M109 52H112V55H110V58H107V56H109Z");
    }
    draw(c, edge, "M71 23H110V38H119V40H122V47H120V50H116V52H111V54H108V56H105V58H101V60H97V62H93V63H85V62H82V60H79V58H77V56H75V53H73V49H72V44H71Z");
    draw(c, mid, "M73 22H109V39H118V41H120V46H118V49H115V50H110V52H106V54H103V56H100V58H96V60H92V61H85V60H82V58H79V56H77V53H75V49H74V44H73Z");
    draw(c, skin, "M74 25H101V31H105V35H108V41H110V49H106V52H103V54H100V56H97V58H93V60H84V59H81V57H79V55H77V52H75V48H74Z");
    draw(c, high, "M75 35H78V37H75ZM75 46H77V49H76V47H75ZM82 57H85V58H82Z");
    // Ear cartilage, cast shadow and a small silver hoop.
    draw(c, skin, "M110 41H113V39H117V41H119V45H117V47H115V49H110Z");
    draw(c, low, "M112 42H114V41H117V44H115V43H114V46H112Z");
    draw(c, mid, "M114 44H116V47H114Z");
    // The skull is continuous beneath every cut. No missing crown when
    // the bangs lift, a hat tucks the fringe, or hair is explicitly removed.
    draw(c, edge, "M71 36V23H73V19H76V16H80V13H86V11H98V12H103V14H107V17H111V21H114V26H116V38H110V36Z");
    draw(c, mid, "M73 36V23H75V20H78V17H82V15H87V13H97V14H102V16H106V19H109V23H112V27H114V39H108V36Z");
    draw(c, skin, "M74 36V24H76V20H79V17H84V15H98V17H102V20H105V26H107V36Z");
    if (bare) {
      draw(c, high, "M77 25V22H80V20H84V19H88V21H84V22H81V25Z");
    } else {
      draw(c, ink, "M111 48H115V54H114V56H111Z");
      draw(c, silver, "M112 49H114V54H112Z");
      draw(c, white, "M112 49H114V51H112Z");
    }
  }

  // Shoulder-length locks sit behind both sleeves, with the ends free to swing.
  function lengths(c: Paint) {
    draw(c, ink, "M66 30H125V43H128V60H130V72H133V76H137V79H132V82H125V86H117V89H106V84H99V67H81V77H75V80H65V77H60V74H56V71H60V65H62V51H65Z");
    draw(c, hair, "M68 37H123V52H126V67H128V74H131V78H124V81H117V84H111V78H114V62H109V53H77V65H74V73H68V76H64V72H62V69H65V53H68Z");
    draw(c, lock, "M119 52H123V63H125V73H122V69H120ZM67 52H70V64H68V69H66V61H67Z");
    draw(c, rim, "M115 61H117V71H115V76H112V73H114V65H115ZM124 69H126V74H129V76H125V74H124ZM69 58H71V67H69V71H67V66H69Z");
    draw(c, copper, "M114 70H116V73H114ZM125 73H127V75H125ZM68 67H70V69H68Z");
  }

  function fringe(c: Paint) {
    // Two swept masses with cut-in tips, then lit planes and warm reflected edges.
    draw(c, ink, "M81 4H91V5H97V4H105V5H111V8H115V11H120V15H123V20H126V25H128V28H131V30H128V37H126V42H128V45H131V47H126V50H122V53H119V57H114V59H110V57H114V54H117V51H120V47H122V40H118V38H113V40H111V43H108V39H106V35H104V30H102V28H100V26H98V30H96V32H93V34H90V32H91V30H92V27H93V22H91V25H88V28H84V29H80V30H77V32H75V35H73V39H70V44H68V47H65V45H66V39H63V34H61V31H58V29H61V25H64V20H67V15H71V11H75V8H78V6H81Z");
    draw(c, hair, "M81 6H91V7H97V6H105V7H110V10H114V13H118V17H121V21H124V27H126V33H124V38H119V36H114V34H110V31H106V27H103V24H100V20H98V26H96V29H94V31H92V27H94V20H92V17H90V21H87V24H84V26H79V28H74V30H70V33H66V31H63V27H66V21H69V17H72V13H76V10H79V8H81Z");
    draw(c, lock, "M70 21H72V17H75V14H79V12H83V10H88V12H85V14H81V17H78V20H74V22H70ZM96 8H104V9H108V11H112V14H115V18H112V16H108V14H103V11H98V10H96ZM117 22H120V25H122V31H120V28H117Z");
    draw(c, ink, "M74 25H78V23H81V20H84V18H86V22H83V25H79V27H74ZM96 13H98V16H101V19H103V23H100V20H97V17H96ZM106 18H109V21H111V25H113V30H111V27H109V23H106Z");
    draw(c, glint, "M73 18H77V16H79V19H82V20H75V21H73ZM105 12H109V14H112V16H108V15H105ZM116 23H119V25H116Z");
    draw(c, rim, "M69 30H71V27H75V25H78V27H76V29H73V32H71V36H69ZM86 24H88V22H90V25H87V27H84V29H80V27H84V26H86ZM93 30H96V27H98V29H96V32H93ZM103 26H105V28H108V31H110V36H108V33H106V30H103ZM119 29H121V32H123V37H121V34H119ZM120 48H123V51H120V54H117V52H119V50H120Z");
    draw(c, copper, "M73 28H75V29H73ZM86 25H88V27H86ZM95 29H96V31H95ZM107 30H109V33H107ZM120 50H122V51H120Z");
    if (longHair) {
      draw(c, ink, "M68 33H73V52H75V59H78V62H73V60H70V56H68ZM105 30H109V39H111V54H109V59H106V61H103V58H106V49H108V39H105Z");
      draw(c, rim, "M70 37H72V54H70ZM108 48H110V54H108V57H106V55H108Z");
    }
  }

  function features(c: Paint, mood: Mood, lid: number) {
    const joy = mood === "Joy", smile = mood === "Smile", curious = mood === "Curious", focus = mood === "Focused";
    const shut = joy || lid === 2;
    for (const x of [80, 98]) {
      c.save();
      c.translate(x, 41);
      const near = x === 98;
      // Eyelids sit above the iris. The brow closer to camera lifts on a question.
      c.save();
      if (!near) c.scale(-1, 1);
      if (curious && near) c.translate(0, -2);
      if (joy) c.translate(0, -1);
      draw(c, hair, focus ? "M-6 -9H-3V-10H1V-11H5V-9H2V-8H-2V-7H-6Z"
        : "M-5 -10H-2V-11H4V-10H6V-9H2V-8H-5Z");
      c.restore();
      if (shut || wink && !near) {
        draw(c, ink, joy ? "M-5 1H-4V-1H-2V-2H3V-1H5V2H3V0H-3V2H-5Z"
          : "M-5 0H-2V1H3V0H5V2H3V3H-3V2H-5Z");
      } else {
        const y = lid === 1 ? 0 : curious ? -4 : focus ? -1 : -3;
        c.fillStyle = white;
        c.fillRect(-5, y, 10, 3 - y);
        c.fillStyle = token("pupil");
        c.fillRect(-5, y - 1, 10, 2);
        c.fillRect(near ? 4 : -6, y - 1, 2, 3);
        if (smile) {
          draw(c, mid, "M-5 2H-3V1H3V2H5V3H-5Z");
        }
      }
      draw(c, joy || smile ? pink : mid, near ? "M1 7H7V8H5V9H1Z" : "M-5 6H0V8H-4Z");
      c.restore();
    }
    draw(c, low, "M86 44H87V46H89V47H85V45H86Z");
    draw(c, high, "M85 43H86V45H85Z");
    if (joy) {
      draw(c, edge, "M83 51H95V54H94V56H92V57H86V56H84V54H83Z");
      draw(c, white, "M84 51H94V53H84Z");
      draw(c, token("lip-light"), "M86 55H88V54H92V56H86Z");
    } else if (smile) {
      draw(c, token("lip"), "M83 52H85V53H93V52H95V54H93V55H85V54H83Z");
      draw(c, high, "M87 55H92V56H87Z");
    } else if (curious) {
      draw(c, edge, "M86 52H92V53H93V56H86Z");
      draw(c, token("lip-light"), "M87 54H92V55H87Z");
    } else {
      draw(c, focus ? edge : token("lip"), focus ? "M85 53H92V54H94V55H85Z" : "M85 53H92V52H94V54H85Z");
    }
  }

  function irises(c: Paint) {
    for (const x of wink ? [98] : [80, 98]) {
      c.save();
      c.translate(x, 41);
      draw(c, token("iris"), "M-3 -3H3V2H2V3H-2V2H-3Z");
      draw(c, token("pupil"), "M-3 -3H3V0H2V1H-2V0H-3Z");
      draw(c, token("iris-light"), "M0 1H2V2H0Z");
      draw(c, white, "M-2 -2H0V0H-2Z");
      c.restore();
    }
  }

  function glasses(c: Paint) {
    // One bridge with two hollow rims. No opaque lens pixels on the pupils.
    draw(c, ink, "M70 35H72V34H85V35H87V37H91V35H93V34H105V35H108V37H112V39H108V45H106V47H104V49H94V48H92V46H90V39H88V45H86V47H84V49H76V48H74V46H72V39H70Z");
    c.globalCompositeOperation = "destination-out";
    draw(c, ink, "M75 36H84V37H86V45H84V47H76V46H74V38H75ZM94 36H104V37H106V44H104V46H103V47H95V46H93V44H92V38H94Z");
    c.globalCompositeOperation = "source-over";
    draw(c, glint, "M74 34H80V35H74ZM94 34H101V35H94ZM106 38H107V41H106Z");
  }

  return { head, lengths, fringe, features, irises, glasses };
}

// The journal opens toward the reader. Its right edge is the hand anchor.
export function paintJournal(c: Paint, token: Token) {
  const draw = (key: string, d: string) => {
    c.fillStyle = token(key);
    c.fill(new Path2D(d));
  };
  draw("line", "M0 0L17 5L39 2L42 27L20 31L3 25Z");
  draw("paper", "M2 2L17 6L37 4L39 9L18 10L3 7Z");
  draw("pine", "M2 5L17 9L19 28L5 24Z");
  draw("mint", "M4 7L15 10L17 25L6 22Z");
  draw("lime", "M18 9L37 6L40 25L21 29Z");
  draw("blue", "M28 10L31 15L36 14L33 18L34 23L29 20L25 24L26 19L22 16L27 15Z");
  draw("chalk", "M4 3L16 6V8L4 5ZM19 6L35 4V5L19 8Z");
}

// Palms face the viewer. The base of the wrist is always at (12, 22).
// A single connected silhouette per pose keeps fingers attached in rotation.
const hands = {
  open: [
    ".........oo.............",
    "......oo.ohso...........",
    ".....ohsoohso.oo........",
    ".....ohslohslohso.......",
    "..oo.ohslohslohso.......",
    ".ohsoohslshslohso.......",
    ".ohslohsmshsmohso.......",
    "..osslhsmshsmshso.......",
    "..ohsmhssmssmshso.......",
    "...osshssssssssso..oo...",
    "...osssssssshhsso.ohso..",
    "...omsshssssssssoohsso..",
    "....osssmmsssssmmshso...",
    "....omsssssssmsshsso....",
    "....omsssssmmsshsso.....",
    ".....omssssmssssso......",
    ".....omssssssssso.......",
    "......ommmssssso........",
    ".......ommmmmso.........",
    ".......olmmmmsso........",
    ".......olmmmmso.........",
    ".......ommmmmso.........",
    ".......ommmmmso.........",
  ],
  unfurl: [
    "..........ooo...........",
    ".......oo.ohso..........",
    "......ohsoohsooo........",
    ".....ohhsoohsohso.......",
    ".....ohsmohssohso.......",
    "....oossmohsmosso.......",
    "....ohmsmmssmhsso.......",
    "....ohsmsssssssso.......",
    "....omssshhssssso.oo....",
    "....omsssssmmmsssohso...",
    "....omsssmmsssssmmso....",
    ".....omsssssmmsssso.....",
    ".....omsssmmsssso.......",
    "......ommmsssssso.......",
    ".......ommmmmso.........",
    ".......olmmmmsso........",
    ".......olmmmmso.........",
    ".......ommmmmso.........",
    ".......ommmmmso.........",
  ],
  rest: [
    "..........ooo...........",
    "........oossooo.........",
    ".......oslsmlso.........",
    ".......osmsmshso........",
    "......oomsssshso........",
    "......omssssssso........",
    "......omsssshmsso.......",
    "......omsssshmlso.......",
    "......omssshhmlso.......",
    ".......ossshhmomo.......",
    ".......ossssssoo........",
    ".......omsssssso........",
    ".......olmmmmso.........",
    ".......olmmmmso.........",
    ".......ommmmmso.........",
    ".......ommmmmso.........",
  ],
  fist: [
    "........oooooo..........",
    "......oossshssoo........",
    ".....oslssmshhhso.......",
    ".....ommsmsssssso.......",
    ".....omssslllmsso.......",
    ".....omsmlshhhhsso......",
    ".....olmmshsssmmso......",
    "......ommmssssmso.......",
    ".......omsssssso........",
    ".......olmmmmso.........",
    ".......olmmmmso.........",
    ".......ommmmmso.........",
    ".......ommmmmso.........",
  ],
};

export type Hand = keyof typeof hands;
export function paintHand(c: Paint, token: Token, pose: Hand) {
  const palette: Record<string, string> = {
    o: token("skin-edge"), l: token("skin-low"), m: token("skin-mid"),
    s: token("skin"), h: token("skin-light"),
  };
  const rows = hands[pose];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === ".") continue;
      c.fillStyle = palette[row[x]];
      c.fillRect(x, 23 - rows.length + y, 1, 1);
    }
  });
}
