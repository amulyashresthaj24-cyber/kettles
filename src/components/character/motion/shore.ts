import { Container, Sprite, type Texture } from "pixi.js";

export const width = 432, height = 248;
type Paint = CanvasRenderingContext2D;
type Draw = (ctx: Paint) => void;
type TextureFactory = (w: number, h: number, paint: Draw) => Texture;

// Draw the scenery once on the same pixel grid as the wardrobe. Each plane
// travels at a different speed so the horizon stays quiet behind the face.
export function createShore(stage: Container, style: CSSStyleDeclaration, texture: TextureFactory) {
  const color = (name: string) => style.getPropertyValue("--" + name).trim();
  const cloud = color("foam"), sun = color("paper"), sea = color("lagoon");
  const sky = color("sky-top"), haze = color("sky-base"), ridge = color("headland");
  const blue = color("bay"), shade = color("cloud-shadow"), slate = color("port");
  const grass = color("coast"), roof = color("tile"), rock = color("rock");
  const board = color("board"), grain = color("grain"), edge = color("pier-edge");
  const mist = color("sea-mist"), light = color("sand");
  const plain = stage.addChild(new Sprite(texture(width, height, c => {
    c.fillStyle = color("backdrop");
    c.fillRect(0, 0, width, height);
  })));
  const world = stage.addChild(new Container());
  function plane(paint: Draw, w = width, h = height) {
    return world.addChild(new Sprite(texture(w, h, paint)));
  }
  let seed = 137;
  function random(n: number) {
    seed = (seed * 16807) % 2147483647;
    return Math.floor(seed / 2147483647 * n);
  }

  function rect(c: Paint, fill: string, x: number, y: number, w: number, h: number) {
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
  }
  function puff(c: Paint, x: number, y: number, r: number) {
    for (let j = -r; j < r; j += 2) {
      const dx = Math.round(Math.sqrt(r * r - j * j) * 1.38 / 2) * 2;
      rect(c, j < r * .25 ? cloud : shade, x - dx, y + j, dx * 2, 2);
    }
  }
  plane(c => {
    const gradient = c.createLinearGradient(0, 0, 0, 150);
    gradient.addColorStop(0, sky);
    gradient.addColorStop(.72, haze);
    gradient.addColorStop(1, sun);
    c.fillStyle = gradient;
    c.fillRect(0, 0, width, height);
    for (let i = 0; i < 25; i++) rect(c, haze, random(width), 22 + random(84), random(39), 1);
  });
  const clouds = plane(c => {
    for (const [x, y, size] of [[19, 50, 26], [52, 49, 21], [87, 57, 13], [120, 68, 7], [425, 51, 28],
      [371, 53, 17], [344, 66, 10], [311, 67, 6], [267, 91, 6], [153, 98, 6]]) {
      puff(c, x - size, y + 7, Math.ceil(size * .53));
      puff(c, x + size, y + 5, Math.ceil(size * .58));
      puff(c, x, y, size);
      rect(c, cloud, x - size - 7, y + 4, size * 2 + 26, 2);
      rect(c, shade, x - size, y + Math.ceil(size * .78), size * 2 + 11, 2);
      puff(c, x - size, y + Math.ceil(size * .72), Math.ceil(size * .41));
    }
    for (let i = 0; i < 38; i++) {
      const x = random(498);
      rect(c, cloud, x, 85 + random(30), 4 + random(34), 1 + random(2));
    }
    for (let i = 0; i < 26; i++) puff(c, i * 20, 127 + random(10), 7 + random(14));
  }, 496, 162);

  plane(c => {
    for (let x = 0; x < width; x += 2) {
      const y = 139 - Math.round(4 * Math.sin(x / 26) + 2 * Math.sin(x / 7) + 2 * Math.sin(x / 15) + random(2));
      rect(c, mist, x, y, 2, 150 - y);
      if (x > 288) {
        const h = Math.round((x - 288) / 5 + 3 * Math.sin(x / 11)) + random(2);
        rect(c, ridge, x, 149 - h, 2, h + 1);
      }
    }
    for (let i = 0; i < 42; i++) {
      const x = 335 + random(103), h = 2 + random(5);
      const y = 146 - random(Math.floor((x - 319) / 9));
      rect(c, random(2) ? shade : sun, x, y - h, 4, h);
      rect(c, random(2) ? roof : slate, x - 1, y - h - 1, 6, 1);
      rect(c, blue, x + 1, y - 2, 1, 2);
    }
    const water = c.createLinearGradient(0, 149, 0, 201);
    water.addColorStop(0, blue);
    water.addColorStop(.68, sea);
    water.addColorStop(1, mist);
    c.fillStyle = water;
    c.fillRect(0, 149, width, 54);
    for (let i = 0; i < 390; i++) {
      c.globalAlpha = .12 + random(36) / 100;
      rect(c, random(3) ? mist : blue, random(width), 149 + random(49), 2 + random(21), 1);
    }
    c.globalAlpha = 1;

    // A low, green headland and striped harbor light.
    for (let x = 0; x < 144; x++) {
      const y = Math.round(113 + x * .29 + 3 * Math.sin(x / 14) + random(2));
      rect(c, rock, x, y, 1, 158 - y + random(2));
      rect(c, random(6) ? grass : ridge, x, y, 1, Math.round((156 - y) * .55));
      if (x % 7 === 0 && y < 145) rect(c, slate, x, y + 10, 2, random(5));
    }
    for (const x of [2, 8, 21, 26, 32, 51, 78, 87, 92]) {
      const y = 115 + Math.round(x * .27), h = 14 + random(22);
      for (let i = 0; i < h; i++) {
        const r = Math.round(Math.sqrt(Math.sin(i / h * Math.PI)) * h * .14);
        rect(c, slate, x - r, y - h + i + 3, r * 2 + 1, 1);
        rect(c, grass, x - r, y - h + i + 2, r, 1);
        if (i % 4 === 0) rect(c, ridge, x - r, y - h + i + 2, 2, 1);
      }
    }
    for (let j = 0; j < 47; j++) {
      const dx = 5 + Math.floor(j / 13);
      const stripe = j >= 13 && j < 23;
      rect(c, stripe ? roof : sun, 64 - dx, 83 + j, dx * 2, 1);
      rect(c, stripe ? color("brass") : shade, 64 + dx - 4, 83 + j, 4, 1);
    }
    for (const y of [90, 111, 124]) rect(c, slate, 62, y, 2, 5);
    rect(c, slate, 56, 81, 16, 3);
    rect(c, slate, 59, 73, 10, 8);
    rect(c, sun, 60, 75, 7, 5);
    rect(c, color("gold"), 63, 75, 2, 5);
    rect(c, slate, 64, 64, 1, 8);
    rect(c, roof, 65, 64, 7, 3);
    for (let i = 0; i < 6; i++) rect(c, roof, 62 - i, 68 + i, 4 + i * 2, 1);
    rect(c, sun, 37, 119, 18, 8);
    rect(c, roof, 35, 116, 22, 4);
    rect(c, slate, 42, 122, 4, 5);
    for (let i = 0; i < 100; i++) {
      const x = random(124), y = 115 + Math.round(x * .30 + 3 * Math.sin(x / 14)) + random(7);
      rect(c, grass, x, y, 4, 3);
      rect(c, random(4) ? ridge : mist, x, y - 1, 3, 1);
    }
    for (let x = 0; x < 114; x += 6) {
      const y = 136 + random(6) + Math.floor(x * .16);
      rect(c, slate, x, y, 3 + random(6), 158 - y);
      rect(c, ridge, x, y, 5, 2);
    }
    for (let i = 0; i < 45; i++) rect(c, mist, random(144), 157 + random(9), 1 + random(16), 1);
  });

  const gulls = plane(c => {
    for (const [x, y] of [[5, 12], [21, 3], [32, 14]]) {
      rect(c, slate, x, y, 3, 1);
      rect(c, slate, x + 2, y + 1, 2, 1);
      rect(c, slate, x + 4, y + 2, 1, 1);
      rect(c, slate, x + 5, y + 1, 2, 1);
      rect(c, slate, x + 7, y, 3, 1);
    }
  }, 44, 20);
  const boat = plane(c => {
    rect(c, slate, 16, 0, 1, 29);
    rect(c, roof, 17, 1, 5, 2);
    for (let i = 0; i < 22; i++) {
      const w = Math.floor(i * .61);
      rect(c, sun, 15 - w, i + 3, w, 1);
      if (i > 4) rect(c, shade, 18, i + 3, Math.floor((i - 4) * .6), 1);
    }
    rect(c, slate, 1, 27, 31, 2);
    rect(c, roof, 5, 29, 24, 2);
    rect(c, cloud, 8, 32, 13, 1);
  }, 34, 34);
  const sparkles = [0, 1, 2].map(() => plane(c => {
    for (let i = 0; i < 35; i++) {
      const x = random(width), y = random(32);
      rect(c, cloud, x, y, random(8) + 1, 1);
      if (i % 8 === 0) rect(c, cloud, x + 1, y - 1, 1, 3);
    }
  }, width, 34));
  const pier = plane(c => {
    for (let tile = 0; tile < 3; tile++) {
      seed = 842;
      const x = tile * 216;
      rect(c, edge, x, 0, 216, 54);
      rect(c, light, x, 0, 216, 2);
      for (const y of [3, 13, 25, 39]) {
        const dy = y < 10 ? 9 : y < 22 ? 11 : 13;
        rect(c, board, x, y, 216, dy);
        rect(c, light, x, y, 216, 1);
        for (let i = 0; i < 32; i++) {
          const u = random(216);
          rect(c, i % 2 ? grain : light, x + u, y + 1 + random(dy - 1), Math.min(216 - u, 2 + random(20)), 1);
        }
        const seam = x + 12 + random(189);
        rect(c, edge, seam, y, 1, dy);
        for (const i of [-4, 4]) rect(c, edge, seam + i, y + 4, 1, 2);
      }
    }
  }, 648, 54);
  pier.y = 195;
  return (time: number, distance: number, neutral: boolean) => {
    plain.visible = neutral;
    world.visible = !neutral;
    clouds.x = Math.round(-30 + 16 * Math.sin(time * .042));
    gulls.position.set(Math.round(272 + Math.sin(time * .08) * 24), 32 + Math.round(3 * Math.sin(time * .47)));
    boat.position.set(Math.round(317 + 20 * Math.sin(time * .062)), 128 + Math.round(Math.sin(time * 2)));
    sparkles.forEach((s, i) => {
      s.alpha = .39 + .35 * Math.sin(time * 2.6 + i * 2.1);
      s.position.set(Math.round(3 * Math.sin(time * 1.6 + i)), 161);
    });
    pier.x = Math.round(distance % 216) - 216;
  };
}
