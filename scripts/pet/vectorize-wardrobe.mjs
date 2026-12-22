// Run from the project root after registering new sprite artwork.
// Keep the original pixel grid. Group solid runs by joint and paint so the
// exported SVG can be edited or animated without the source bitmap.
import { readFileSync, writeFileSync } from "node:fs";
import { decode } from "fast-png";

const root = "public/character/layers";
const { assets, size } = JSON.parse(readFileSync(root + "/registration.json"));

// Inner sleeve edges at armpit and cuff, then last row of each cuff. The
// bottom of an apron or a pocket must stay on the torso when an arm moves.
const seams = {
  top_hoodie:  [79, 73, 113, 110, 121, 125],
  top_sweater: [79, 73, 115, 110, 119, 124],
  top_apron:   [79, 74, 114, 114, 117, 124],
  top_jacket:  [79, 73, 113, 111, 121, 125],
  top_coat:    [78, 72, 115, 110, 124, 127],
  top_tunic:   [78, 73, 114, 111, 122, 125],
  top_varsity: [79, 74, 113, 111, 123, 126],
  top_sailor:  [79, 74, 114, 111, 123, 127],
  top_rain:    [79, 72, 114, 110, 121, 125],
  top_flannel: [79, 73, 113, 110, 121, 125],
  top_studio:  [78, 74, 113, 111, 127, 129],
  base_clean:  [81, 75, 110, 113, 117, 122],
};

// First pixel of the near shoe along the shared outline, y=188 to y=197.
const shoeEdges = {
  shoe_court:   [98, 98, 97, 97, 96, 95, 95, 94, 93, 93],
  shoe_hiker:   [98, 97, 97, 96, 95, 94, 94, 93, 93, 92],
  shoe_loafer:  [98, 98, 97, 96, 96, 95, 95, 94, 93, 93],
  shoe_runner:  [98, 97, 97, 96, 96, 95, 94, 93, 92, 92],
  shoe_high:    [98, 98, 98, 97, 96, 96, 95, 94, 93, 93],
  shoe_slip:    [98, 98, 97, 96, 96, 95, 94, 94, 93, 93],
  shoe_rain:    [99, 99, 98, 97, 96, 96, 95, 95, 94, 94],
  shoe_oxford:  [98, 97, 97, 96, 96, 95, 94, 93, 93, 92],
  shoe_skate:   [98, 98, 97, 96, 96, 95, 95, 94, 93, 93],
  shoe_clog:    [97, 97, 96, 96, 95, 94, 93, 92, 91, 91],
};

function joint(slot, id, x, y) {
  const base = slot === "bodyBase";
  if (base && y < 63) return "head";
  if (base && y >= 118 && y <= 136 && x < 75) return "handL";
  if (base && y >= 123 && y <= 136 && x >= 112) return "handR";
  if ((base || slot === "topOutfit") && y >= 72 && y <= 137) {
    const [l, lc, r, rc, endL, endR] = seams[id];
    const t = Math.max(0, Math.min(1, (y - 89) / 30));
    if (y <= endL && x < Math.round(l + (lc - l) * t)) return y < 102 ? "armL" : "wristL";
    if (y <= endR && x >= Math.round(r + (rc - r) * t)) return y < 102 ? "armR" : "wristR";
    if (!base && y > endL && x < lc) return "hemL";
    if (!base && y > endR && x >= rc) return "hemR";
  }
  if (slot === "shoes") {
    const edge = shoeEdges[id][Math.min(9, Math.max(0, y - 188))];
    return x < edge ? "footL" : "footR";
  }
  if (id === "bot_pleated") return "main";
  if ((base || slot === "bottoms") && y >= 128) {
    if (base && y >= 182) return x < 94 ? "footL" : "footR";
    return (y < 159 ? "thigh" : "shin") + (x < 94 ? "L" : "R");
  }
  return base && y < 114 ? "tee" : "main";
}

function pigment(slot, x, y, r, g, b) {
  const value = (r + g + b) / 3;
  if (slot === "hairStyle") {
    if (value < 24) return "var(--line)";
    if (value < 40) return "var(--hair-shadow)";
    return value < 61 ? "var(--hair)" : "var(--glint)";
  }
  if (slot === "bodyBase") {
    // The face is re-drawn as animated features. Keep the ear and silhouette.
    if ((x >= 77 && x <= 102 && y >= 33 && y <= 49) ||
        (x >= 85 && x <= 95 && y >= 52 && y <= 57)) return "var(--skin)";
    if ((y < 67 || (y > 85 && (x < 81 || x > 108) && y < 138) ||
        (y >= 144 && y < 188)) && r > g + 13 && g > b + 14) {
      return g < 183 ? "var(--shade)" : "var(--skin)";
    }
  }
  if (value < 24) return "var(--line)";
  // Collapse antialiasing shades before clustering. No continuous gradients.
  return [r, g, b].map(c => Math.min(255, Math.round(c / 12) * 12)).join(" ");
}

function trace({ id, slot }) {
  const { data, width, height, channels } = decode(readFileSync(root + "/" + slot + "/" + id + ".png"));
  if (width !== size[0] || height !== size[1] || channels !== 4) throw Error("Unregistered RGB/alpha layer " + id);
  const histogram = new Map();
  const pixels = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 115) continue;
    const x = (i / 4) % width, y = Math.floor(i / 4 / width);
    // Keep the near eye visible beneath longer side locks.
    if (slot === "hairStyle" && x >= 77 && x <= 86 && y >= 39 && y <= 49) continue;
    const paint = pigment(slot, x, y, data[i], data[i + 1], data[i + 2]);
    pixels.push([x, y, joint(slot, id, x, y), paint]);
    histogram.set(paint, (histogram.get(paint) ?? 0) + 1);
  }

  const palette = [], paints = new Map();
  for (const [key] of [...histogram].sort((a, b) => b[1] - a[1])) {
    if (key.startsWith("var")) {
      paints.set(key, key);
      continue;
    }
    const rgb = key.split(" ").map(Number);
    let distance = Infinity, best;
    for (const color of palette) {
      const d = color.reduce((sum, n, i) => sum + (rgb[i] - n) ** 2, 0);
      if (d < distance) { distance = d; best = color; }
    }
    if (distance > 1000 && palette.length < 24) {
      palette.push(rgb);
      best = rgb;
    }
    paints.set(key, "rgb(" + best.join(" ") + ")");
  }

  const groups = {};
  for (const [x, y, part, key] of pixels) {
    const runs = (groups[part] ??= {})[paints.get(key)] ??= [];
    const last = runs.at(-1);
    if (last && last.y === y && last.x + last.w === x) last.w++;
    else runs.push({ x, y, w: 1, h: 1 });
  }
  for (const group of Object.values(groups)) {
    for (const [fill, runs] of Object.entries(group)) {
      const rects = [], columns = new Map();
      for (const run of runs) {
        const k = run.x + "," + run.w, prev = columns.get(k);
        if (prev && prev.y + prev.h === run.y) prev.h++;
        else { rects.push(run); columns.set(k, run); }
      }
      group[fill] = rects.map(({ x, y, w, h }) => "M" + x + " " + y + "h" + w + "v" + h + "h-" + w + "Z").join("");
    }
  }
  return groups;
}

const output = Object.fromEntries(assets.map(asset => [asset.id, trace(asset)]));
writeFileSync("src/components/character/layers/paths.json", JSON.stringify(output, null, 2) + "\n");
console.log("Generated", assets.length, "SVG layers.");
