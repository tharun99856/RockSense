// Copies the measured results into the app, so the app, report and slides all quote the same file.
import fs from "node:fs";

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url)));
const r = read("./results.json");
const b = read("./bill_results_2027.json");
const rock = read("./rock_results.json");
const length = read("./length_results.json");
const n = (x, d = 4) => +x.toFixed(d);
const round = (v) => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === "number" ? n(x) : x)));
fs.writeFileSync(
  new URL("../app/data/results.json", import.meta.url),
  JSON.stringify(round({ ...r, bills: b, rock, length }), null, 1),
);
console.log("app/data/results.json written");
