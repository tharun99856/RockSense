// Loads the Maine wells and turns them into the same record format the app uses.
import fs from "node:fs";
import { bandsOf, distanceKm } from "../app/js/engine.js";

export const EDGES = [0, 100, 200, 300, 400, 500, 600, 700, 800];

export function loadWells(targetGpm = 10) {
  const [head, ...lines] = fs
    .readFileSync(new URL("./data/maine_wells.csv", import.meta.url), "utf8")
    .trim()
    .split(/\r?\n/);
  const col = Object.fromEntries(head.split(",").map((h, i) => [h, i]));
  const wells = [];

  for (const line of lines) {
    const c = line.split(","); // no quoted commas in the requested columns (checked below)
    if (c.length !== head.split(",").length) {
      continue;
    }

    const num = (k) => (c[col[k]] === "" ? null : +c[col[k]]);
    const lat = num("LATITUDE");
    const lon = num("LONGITUDE");
    const depthFt = num("WELL_DEPTH_FT");
    const t = num("DRILL_DATE");
    if (
      c[col.WELL_TYPE] !== "BEDROCK" ||
      c[col.GEOTHERMAL_WELL] === "YES" ||
      num("WELL_YIELD_GPM") == null ||
      t == null
    ) {
      continue;
    }

    if (
      !(lat > 42.9 && lat < 47.6 && lon > -71.2 && lon < -66.8) ||
      c[col.LOCATION_METHOD] === "DRILLER PROVIDED - INCORRECT"
    ) {
      continue;
    }

    const veins = [1, 2, 3, 4]
      .map((i) => [num(`VEIN${i}_DEPTH_FT`), num(`VEIN${i}_YIELD_GPM`) ?? 0])
      .filter((v) => v[0] > 0 && v[0] <= depthFt)
      .sort((a, b) => a[0] - b[0]);
    if (!veins.length) {
      continue;
    } // same rule for wet and dry wells, so neither is favoured

    const when = new Date(t);
    const year = when.getUTCFullYear();
    if (year < 1985 || year > 2026) {
      continue;
    }

    let sum = 0;
    let waterFt = null;

    for (const [d, y] of veins) {
      sum += y;
      if (sum >= targetGpm) {
        waterFt = d;
        break;
      }
    }

    wells.push({
      lat,
      lon,
      depthFt,
      waterFt,
      year,
      t,
      source: "bill",
      town: c[col.WELL_LOCATION_TOWN],
    });
  }

  return wells.sort((a, b) => a.t - b.t);
}

/** Grid index for fast "wells within r km" lookups. */
export function index(wells, cell = 0.05) {
  const g = new Map();
  const key = (a, b) => a * 100000 + b;

  for (const w of wells) {
    const k = key(Math.floor(w.lat / cell), Math.floor((w.lon + 180) / cell));
    if (!g.has(k)) {
      g.set(k, []);
    }

    g.get(k).push(w);
  }

  return (p, km, beforeT = Infinity) => {
    const da = km / 111.195;
    const db = da / Math.cos((p.lat * Math.PI) / 180);
    const out = [];

    for (let a = Math.floor((p.lat - da) / cell); a <= Math.floor((p.lat + da) / cell); a++) {
      for (
        let b = Math.floor((p.lon + 180 - db) / cell);
        b <= Math.floor((p.lon + 180 + db) / cell);
        b++
      ) {
        for (const w of g.get(key(a, b)) ?? []) {
          if (w.t < beforeT && w !== p && distanceKm(p, w) <= km) {
            out.push(w);
          }
        }
      }
    }

    return out;
  };
}

/** Plain share finding water in each depth range, optionally steadied by a wider figure. */
export function plainRates(wells, edges = EDGES, base = null, pull = 0) {
  const n = edges.length - 1;
  const seen = new Float64Array(n);
  const hit = new Float64Array(n);

  for (const w of wells) {
    bandsOf(w, edges).forEach((b, i) => {
      seen[i] += b.seen;
      hit[i] += b.hit;
    });
  }

  return Array.from(seen, (s, i) => (hit[i] + pull * (base?.[i] ?? 0)) / Math.max(1e-9, s + pull));
}

/** How surprised a prediction is by what really happened in one well (lower is better). */
export function surprise(w, chance, edges = EDGES) {
  let s = 0;
  bandsOf(w, edges).forEach((b, i) => {
    const h = Math.min(0.995, Math.max(0.002, chance[i]));
    s -= b.hit ? Math.log(h) : b.seen * Math.log(1 - h);
  });
  return s;
}

export function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = (a, n, r) => {
  const b = a.slice();

  for (let i = 0; i < Math.min(n, b.length); i++) {
    const j = i + Math.floor(r() * (b.length - i));
    [b[i], b[j]] = [b[j], b[i]];
  }

  return b.slice(0, n);
};

export const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
