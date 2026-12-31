// Compares model shapes, again using ONLY wells drilled before 2015.
import { bandsOf, distanceKm } from "../app/js/engine.js";
import { EDGES, index, loadWells, mean, pick, plainRates, rng, surprise } from "./maine.js";

const all = loadWells(10);
const T05 = Date.UTC(2005, 0);
const T15 = Date.UTC(2015, 0);
const N = EDGES.length - 1;

for (const w of all) {
  w.b = bandsOf(w, EDGES);
}

const state = plainRates(all.filter((w) => w.t < T05));
const near = index(all);
const val = pick(
  all.filter((w) => w.t >= T05 && w.t < T15),
  3000,
  rng(1),
).map((w) => ({
  w,
  rec: near(w, 10, w.t).map((r) => ({ b: r.b, d: distanceKm(w, r), age: w.year - r.year })),
}));

function model({ rec }, p) {
  const ws = new Float64Array(N);
  const wh = new Float64Array(N);
  const ls = new Float64Array(N);
  const lh = new Float64Array(N);

  for (const r of rec) {
    const tr = 0.5 ** (r.age / p.hl);
    const w = tr * Math.exp(-r.d / p.L);
    const wv = tr * Math.exp(-r.d / p.W);

    for (let i = 0; i < N; i++) {
      ws[i] += wv * r.b[i].seen;
      wh[i] += wv * r.b[i].hit;
      ls[i] += w * r.b[i].seen;
      lh[i] += w * r.b[i].hit;
    }
  }

  const wide = state.map((s, i) => (p.mw * s + wh[i]) / (p.mw + ws[i]));
  let e = 0;
  let o = 0;

  for (let i = 0; i < N; i++) {
    e += -Math.log(1 - wide[i]) * ls[i];
    o += lh[i];
  }

  const g = p.mg ? (p.mg + o) / (p.mg + e) : 1;
  return wide.map((h, i) => {
    const q = 1 - (1 - h) ** g;
    return (p.ml * q + lh[i]) / (p.ml + ls[i]);
  });
}

const out = [];

for (const L of [0.15, 0.3, 0.5, 1]) {
  for (const W of [3, 6, 1e9]) {
    for (const mw of [10, 30]) {
      for (const mg of [0, 1, 2, 4]) {
        for (const ml of [5, 15, 50, 1e6]) {
          for (const hl of [15, 30]) {
            if (!mg && ml === 1e6) {
              continue;
            }

            const p = { L, W, mw, mg, ml, hl };
            out.push([mean(val.map((v) => surprise(v.w, model(v, p)))), JSON.stringify(p)]);
          }
        }
      }
    }
  }
}

out.sort((a, b) => a[0] - b[0]);
out.slice(0, 10).forEach((o) => console.log(o[0].toFixed(5), o[1]));
console.log(
  "best without the good/bad-spot step",
  out.find((o) => o[1].includes('"mg":0'))[0].toFixed(5),
);
console.log(
  "best with only the good/bad-spot step",
  out.find((o) => o[1].includes('"ml":1000000'))[0].toFixed(5),
);
