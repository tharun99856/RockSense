// Reads a bill photo inside the browser. The photo is never uploaded and never stored.
import { cleanPhoto } from "./photo.js";
import { readBill } from "./bill.js";

let worker;

async function getWorker(onStep) {
  if (worker) {
    return worker;
  }

  const { default: Tesseract, createWorker } =
    await import("../vendor/tesseract/tesseract.esm.min.js");
  const base = new URL("../vendor/tesseract/", import.meta.url).href;
  worker = await (createWorker ?? Tesseract.createWorker)("eng", 1, {
    workerPath: base + "worker.min.js",
    corePath: base.replace(/\/$/, ""),
    langPath: base.replace(/\/$/, ""),
    workerBlobURL: false,
    logger: (m) => onStep?.(m.status, m.progress),
  });
  return worker;
}

/** Draws the photo at the size the reader likes, evens out the light and straightens the lines. */
async function prepare(blob) {
  const img = await createImageBitmap(blob);
  const width = 1500;
  const height = Math.round((img.height * width) / img.width);
  const canvas = new OffscreenCanvas(width, height);
  const draw = canvas.getContext("2d", { willReadFrequently: true });
  draw.drawImage(img, 0, 0, width, height);
  img.close();
  const pixels = draw.getImageData(0, 0, width, height);
  const { grey, tilt } = cleanPhoto(pixels.data, width, height);

  for (let i = 0; i < grey.length; i++) {
    pixels.data[i * 4] = pixels.data[i * 4 + 1] = pixels.data[i * 4 + 2] = grey[i];
    pixels.data[i * 4 + 3] = 255;
  }

  draw.putImageData(pixels, 0, 0);
  const straight = new OffscreenCanvas(width, height);
  const drawStraight = straight.getContext("2d");
  drawStraight.fillStyle = "#fff";
  drawStraight.fillRect(0, 0, width, height);
  drawStraight.translate(width / 2, height / 2);
  drawStraight.rotate((-tilt * Math.PI) / 180);
  drawStraight.drawImage(canvas, -width / 2, -height / 2);
  return straight.convertToBlob({ type: "image/png" });
}

export async function readPhoto(blob, area, onStep) {
  const [reader, photo] = await Promise.all([getWorker(onStep), prepare(blob)]);
  return readBill(async (mode) => {
    await reader.setParameters({ tessedit_pageseg_mode: mode });
    return (await reader.recognize(photo)).data.text;
  }, area);
}

/** Share of the middle of a rock photo that is rusty brown. A colour measurement, not a rock identification. */
export async function brownShare(blob) {
  const img = await createImageBitmap(blob);
  const size = 160;
  const canvas = new OffscreenCanvas(size, size);
  const draw = canvas.getContext("2d", { willReadFrequently: true });
  const crop = Math.min(img.width, img.height) * 0.7;
  draw.drawImage(
    img,
    (img.width - crop) / 2,
    (img.height - crop) / 2,
    crop,
    crop,
    0,
    0,
    size,
    size,
  );
  img.close();
  const pixels = draw.getImageData(0, 0, size, size).data;
  let brown = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max ? (max - min) / max : 0;
    if (r === max && g >= b && sat > 0.28 && max > 40 && max < 235) {
      brown++;
    }
  }

  return brown / (size * size);
}
