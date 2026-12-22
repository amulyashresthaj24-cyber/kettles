import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { atlasRows, cell, clips, sheet } from "@/lib/rpg/rig";
import type { Look } from "@/lib/rpg/wardrobe";
import { CharacterAvatar } from "./CharacterAvatar";
import type { Capture } from "./motion/MotionAvatar";

// Resolve CSS module properties in the live theme. Each exported character
// is self-contained: no stylesheet, web fonts, image URLs or foreignObject.
function serialize(svg: SVGSVGElement) {
  const style = getComputedStyle(svg);
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.querySelector("[data-scene]")?.remove();
  copy.removeAttribute("class");
  copy.setAttribute("shape-rendering", "crispEdges");
  for (const key of ["fill", "stroke", "stroke-width", "stroke-linejoin"]) {
    copy.setAttribute(key, style.getPropertyValue(key));
  }
  const xml = new XMLSerializer().serializeToString(copy)
    .replace(/var\((--[\w-]+)\)/g, (_, key) => style.getPropertyValue(key).trim());
  return new Blob([xml], { type: "image/svg+xml" });
}

function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(blob);
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

export function saveSvg(svg: SVGSVGElement) {
  download(serialize(svg), "kettles-character.svg");
}

// Trace the actual posed sprite as horizontal pixel runs. This keeps the mesh
// silhouette, head, hands and custom dyes as self-contained SVG paths.
export function saveMotionSvg(capture: Capture) {
  const canvas = document.createElement("canvas");
  canvas.width = cell.width;
  canvas.height = cell.height;
  const ctx = canvas.getContext("2d")!;
  capture(ctx, 0, 0);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = new Uint32Array(data.buffer, data.byteOffset, data.length / 4);
  const runs = new Map<string, string>();
  for (let y = 0; y < cell.height; y++) {
    for (let x = 0; x < cell.width;) {
      const start = x, i = (y * cell.width + x) * 4;
      do { x++; } while (x < cell.width && pixels[y * cell.width + x] === pixels[i / 4]);
      if (!data[i + 3]) continue;
      const fill = `rgba(${data[i]},${data[i + 1]},${data[i + 2]},${data[i + 3] / 255})`;
      runs.set(fill, (runs.get(fill) ?? "") + `M${start} ${y}H${x}v1H${start}Z`);
    }
  }
  const paths = Array.from(runs, ([fill, path]) => `<path fill="${fill}" d="${path}"/>`).join("");
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" width="${cell.width}" height="${cell.height}" viewBox="0 0 ${cell.width} ${cell.height}" shape-rendering="crispEdges">${paths}</svg>`;
  download(new Blob([xml], { type: "image/svg+xml" }), "kettles-character.svg");
}

export async function saveAtlas(look: Look, analog: boolean, parent: HTMLElement, capture?: Capture) {
  const canvas = document.createElement("canvas");
  canvas.width = sheet.cols * cell.width;
  canvas.height = sheet.rows * cell.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas unavailable");
  const host = document.createElement("div");
  host.hidden = true;
  parent.append(host);
  const root = capture ? null : createRoot(host);
  try {
    for (let row = 0; row < atlasRows.length; row++) {
      const animation = atlasRows[row];
      const count = Math.min(sheet.cols, clips[animation].frames);
      for (let col = 0; col < count; col++) {
        const frame = (row - clips[animation].row) * sheet.cols + col;
        if (capture) {
          capture(ctx, col * cell.width, row * cell.height, animation, frame);
          continue;
        }
        flushSync(() => root!.render(<CharacterAvatar {...look} transparent analog={analog}
          animation={animation} frame={frame}/>));
        const svg = host.querySelector("svg")!;
        svg.setAttribute("width", String(cell.width));
        svg.setAttribute("height", String(cell.height));
        // Keep the feet on the same baseline and preserve headroom for jumps.
        svg.setAttribute("viewBox", analog ? "0 -8 160 174" : "7 -4 146 158");
        const image = new Image();
        image.src = URL.createObjectURL(serialize(svg));
        try {
          await image.decode();
          ctx.drawImage(image, col * cell.width, row * cell.height);
        } finally {
          URL.revokeObjectURL(image.src);
        }
      }
    }
    const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve));
    if (!png) throw Error("PNG encoding unavailable");
    download(png, "kettles-wardrobe.png");
  } finally {
    root?.unmount();
    host.remove();
  }
}
