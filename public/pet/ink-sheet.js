// Preserve the existing frame grid. Cut the ink with an ordered
// threshold to retain outlines and highlights at the overlay's small size.
/** @param {string} source */
export async function makeInkMask(source) {
  const image = new Image();
  image.src = source;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth / 3;
  // Use a four-pixel grid vertically so 208px frames always start on a row.
  canvas.height = image.naturalHeight / 4;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const rgba = pixels.data;
  const stride = 4 * canvas.width;
  const thresholds = [88, 154, 174, 110];
  const alpha = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const point = y * canvas.width + x;
      const i = y * stride + 4 * x;
      const value = 0.213 * rgba[i] + 0.715 * rgba[i + 1] + 0.072 * rgba[i + 2];
      const edge = alpha[point - 1] < 96 || alpha[point + 1] < 96 ||
        alpha[point - canvas.width] < 96 || alpha[point + canvas.width] < 96;
      const dark = value < thresholds[(y % 2) * 2 + x % 2];
      rgba[i] = rgba[i + 1] = rgba[i + 2] = 255;
      rgba[i + 3] = alpha[point] >= 96 && (dark || edge) ? 255 : 0;
    }
  }
  context.putImageData(pixels, 0, 0);
  return canvas.toDataURL("image/png");
}

let cachedSource;
let cachedMask;

/** @param {string} source @returns {Promise<string>} */
export function inkSheet(source) {
  if (source.endsWith("/analog-cat.png")) return Promise.resolve(source.replace(".png", "-ink.png"));
  if (/(?:^|\/)assets\/(?:spritesheet(?:\.orig)?|sprite-2-v2\.clean)\.webp$/.test(source) && !source.includes("staging/")) {
    return Promise.resolve(source.replace(/\.webp$/, "-ink.png"));
  }
  if (source !== cachedSource) {
    cachedSource = source;
    cachedMask = makeInkMask(source).catch((error) => {
      if (source === cachedSource) cachedSource = undefined;
      throw error;
    });
  }
  return cachedMask;
}
