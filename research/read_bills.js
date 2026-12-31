// Reads the sample bills with the same clean-up, reader and check the app uses, and scores the result.
// Set 2026 was used while building the reader. Set 2027 was only read once the reader was finished.
import fs from "node:fs";
import { createWorker } from "tesseract.js";
import sharp from "sharp";
import { SAMPLE_RATES } from "../app/js/engine.js";
import { readBill } from "../app/js/bill.js";
import { cleanPhoto } from "../app/js/photo.js";

const seed = process.argv[2] ?? "2027";
const dir = new URL(`./data/bills${seed}/`, import.meta.url);
const truth = JSON.parse(fs.readFileSync(new URL("truth.json", dir)));
const lang = decodeURIComponent(
  new URL(
    "../node_modules/@tesseract.js-data/eng/4.0.0_best_int",
    import.meta.url,
  ).pathname.replace(/^\/([A-Z]:)/, "$1"),
);

async function prepare(file) {
  const { data, info } = await sharp(fs.readFileSync(new URL(file, dir)))
    .resize({ width: 1500 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const c = cleanPhoto(data, info.width, info.height);
  return sharp(Buffer.from(c.grey), {
    raw: { width: info.width, height: info.height, channels: 1 },
  })
    .rotate(-c.tilt, { background: "#fff" })
    .png()
    .toBuffer();
}

const queue = truth.slice();
const rows = [];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    const w = await createWorker("eng", 1, { langPath: lang, cacheMethod: "none" });

    for (let t; (t = queue.shift());) {
      const img = await prepare(t.file);
      const r = await readBill(async (psm) => {
        await w.setParameters({ tessedit_pageseg_mode: psm });
        return (await w.recognize(img)).data.text;
      }, SAMPLE_RATES);
      rows.push({
        ...t,
        first: r.first.depthFt,
        accepted: r.ok,
        readings: r.readings,
        read: r.bill.depthFt,
        bill: r.bill,
      });
    }

    await w.terminate();
  }),
);
const n = rows.length;
const acc = rows.filter((r) => r.accepted);
const left = rows.filter((r) => !r.accepted);
if (process.env.SHOW) {
  left.slice(0, 14).forEach((r) => console.log("LEFT OUT", JSON.stringify(r)));
}

const out = {
  set: seed,
  bills: n,
  firstReadingDepthRight: rows.filter((r) => r.first === r.depthFt).length,
  accepted: acc.length,
  acceptedOnSecond: acc.filter((r) => r.readings > 1).length,
  acceptedDepthRight: acc.filter((r) => r.read === r.depthFt).length,
  leftOut: left.length,
  leftOutDepthWasWrong: left.filter((r) => r.read !== r.depthFt).length,
  byStyle: Object.fromEntries(
    ["print", "ink", "script"].map((s) => {
      const q = rows.filter((r) => r.style === s);
      return [
        s,
        {
          bills: q.length,
          firstReadingDepthRight: q.filter((r) => r.first === r.depthFt).length,
          accepted: q.filter((r) => r.accepted).length,
        },
      ];
    }),
  ),
  wrongAccepted: acc
    .filter((r) => r.read !== r.depthFt)
    .map(({ file, depthFt, read }) => ({ file, depthFt, read })),
};
fs.writeFileSync(
  new URL(`./bill_results_${seed}.json`, import.meta.url),
  JSON.stringify(out, null, 1),
);
console.log(JSON.stringify(out));
