// One row for every 100 ft a real well was still dry: the clues at that depth, and whether water came next.
import fs from "node:fs";
import { estimate } from "../app/js/engine.js";
import { CLUES, cluesAt } from "../app/js/rock.js";
import { index, plainRates } from "./maine.js";

export const EDGES = [0, 100, 200, 300, 400, 500, 600, 700, 800];
export const SPLIT = "2015-01-01";
const at = (p) => new URL(p, import.meta.url);

/** Where a useful supply was reached. Drillers write readings either one by one or as a running total;
 *  if the sum overshoots the well's final yield, they were running totals. */
export function waterDepth(w, target) {
  const sum = w.water.reduce((s, x) => s + x[1], 0);
  const running = sum > 1.3 * w.yield;
  let have = 0;

  for (const [d, g] of w.water) {
    have = running ? Math.max(have, g) : have + g;
    if (have >= target) {
      return d;
    }
  }

  return null;
}

export function loadLogs(target = 5) {
  const wells = [];
  let unclear = 0;

  for (const w of JSON.parse(fs.readFileSync(at("./data/bc_logs.json")))) {
    // Water with no stated depth is placed at the bottom: drillers stop soon after they reach it.
    const placed = !w.water.length && w.yield >= target;
    const waterFt = placed ? w.depthFt : waterDepth(w, target);
    if ((waterFt != null) !== w.yield >= target) {
      unclear++; // the readings and the final yield disagree
      continue;
    }

    wells.push({ ...w, t: +new Date(w.t), waterFt, placed, source: "bill" });
  }

  return { wells, unclear };
}

export function rowsFor(wells, target) {
  const near = index(wells);
  const base = plainRates(wells.filter((w) => w.t < +new Date(SPLIT)), EDGES);
  const rows = [];

  wells.forEach((w, id) => {
    if (w.year < 2000) {
      return; // too few earlier wells to compare with
    }

    const est = estimate({ plot: w, records: near(w, 10, w.t), edges: EDGES, prior: base, nowYear: w.year });

    for (let i = 1; i + 1 < EDGES.length; i++) {
      const ft = EDGES[i];
      if ((w.waterFt ?? w.depthFt) <= ft) {
        break;
      }

      const hit = w.waterFt != null && w.waterFt <= ft + 100 ? 1 : 0;
      const seen = hit ? 1 : Math.min(1, (w.depthFt - ft) / 100);
      rows.push({ id, test: w.t >= +new Date(SPLIT) ? 1 : 0, year: w.year, ft, hit, seen, area: est.bands[i].chance, plain: base[i],
        weight: est.weight, clues: cluesAt(ft, w.layers, est.bands[i].chance) });
    }
  });
  return rows;
}

if (process.argv[1]?.endsWith("rock_rows.js")) {
  for (const target of [5, 10]) {
    const { wells, unclear } = loadLogs(target);
    const rows = rowsFor(wells, target);
    fs.writeFileSync(at(`./data/rock_rows_${target}.json`), JSON.stringify({ clues: CLUES, wells: wells.length, unclear, rows }));
    const k = (v) => rows.filter((r) => r.test === v);
    console.log(target, "gpm:", wells.length, "wells,", unclear, "unclear; rows train", k(0).length, "test", k(1).length,
      "wells train", new Set(k(0).map((r) => r.id)).size, "test", new Set(k(1).map((r) => r.id)).size,
      "hit", (k(1).reduce((s, r) => s + r.hit, 0) / k(1).length).toFixed(3));
  }
}
