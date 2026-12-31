// Chooses the engine settings using ONLY wells drilled before 2015. Test wells are never looked at here.
import { estimate, PARAMS } from "../app/js/engine.js";
import { EDGES, index, loadWells, mean, pick, plainRates, rng, surprise } from "./maine.js";

const all = loadWells(10);
const T05 = Date.UTC(2005, 0);
const T15 = Date.UTC(2015, 0);
const before05 = all.filter((w) => w.t < T05);
const state = plainRates(before05);
const near = index(all);
const val = pick(
  all.filter((w) => w.t >= T05 && w.t < T15),
  3000,
  rng(1),
).map((w) => ({ w, rec: near(w, 10, w.t) }));
console.log(
  "wells",
  all.length,
  "| tuning wells",
  val.length,
  "| success",
  mean(all.map((w) => +(w.waterFt != null))).toFixed(3),
);
console.log("state figure only", mean(val.map(({ w }) => surprise(w, state))).toFixed(5));
import { distanceKm } from "../app/js/engine.js";

for (const km of [1, 2, 3, 5, 10]) {
  for (const pull of [5, 20]) {
    console.log(
      "village rate",
      km,
      "km pull",
      pull,
      mean(
        val.map(({ w, rec }) =>
          surprise(
            w,
            plainRates(
              rec.filter((r) => distanceKm(w, r) <= km),
              EDGES,
              state,
              pull,
            ),
          ),
        ),
      ).toFixed(5),
    );
  }
}

const out = [];

for (const localKm of [0.3, 0.5, 1, 2]) {
  for (const localPull of [5, 10, 20, 40]) {
    for (const widePull of [10, 30]) {
      for (const halfLifeYears of [15, 40, 1000]) {
        const params = { ...PARAMS, localKm, localPull, widePull, halfLifeYears };
        out.push([
          mean(
            val.map(({ w, rec }) =>
              surprise(
                w,
                estimate({
                  plot: w,
                  records: rec,
                  edges: EDGES,
                  prior: state,
                  nowYear: w.year,
                  params,
                }).bands.map((b) => b.chance),
              ),
            ),
          ),
          localKm,
          localPull,
          widePull,
          halfLifeYears,
        ]);
      }
    }
  }
}

out.sort((a, b) => a[0] - b[0]);
console.log("best settings [surprise, localKm, localPull, widePull, halfLife]");
out.slice(0, 8).forEach((o) => console.log(o));
console.log("worst", out.at(-1));
