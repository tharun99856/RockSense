// The real-well test. Every well drilled from 2015 on is predicted using only wells drilled before it.
// Writes research/results.json, which the app, report and slides all read their numbers from.
import fs from "node:fs";
import { SAMPLE_RATES, advise, bandsOf, costTo, distanceKm, estimate } from "../app/js/engine.js";
import { EDGES, index, loadWells, mean, pick, plainRates, rng, surprise } from "./maine.js";

const TEST_START = Date.UTC(2015, 0);
const results = { edges: EDGES };
const pct = (a, b) => 100 * (1 - a / b);

/** 95% range for "percent better", resampling whole towns because neighbouring wells are alike. */
function range(rows, a, b, reps = 1000) {
  const towns = new Map();

  for (const r of rows) {
    if (!towns.has(r.w.town)) {
      towns.set(r.w.town, [0, 0]);
    }

    const total = towns.get(r.w.town);
    total[0] += r[a];
    total[1] += r[b];
  }

  const townTotals = [...towns.values()];
  const rand = rng(7);
  const out = [];

  for (let k = 0; k < reps; k++) {
    let x = 0;
    let y = 0;

    for (let i = 0; i < townTotals.length; i++) {
      const total = townTotals[Math.floor(rand() * townTotals.length)];
      x += total[0];
      y += total[1];
    }

    out.push(pct(x, y));
  }

  out.sort((p, q) => p - q);
  return [out[Math.floor(0.025 * reps)], out[Math.floor(0.975 * reps)]];
}

function run(gpm) {
  const all = loadWells(gpm);
  const near = index(all);
  const state = plainRates(all.filter((w) => w.t < TEST_START));
  const rows = all
    .filter((w) => w.t >= TEST_START)
    .map((w) => {
      const rec = near(w, 10, w.t);
      const est = estimate({ plot: w, records: rec, edges: EDGES, prior: state, nowYear: w.year });
      const village = plainRates(rec, EDGES, state, 20); // the best plain rate found in tuning: 10 km
      return {
        w,
        rec,
        est,
        model: surprise(
          w,
          est.bands.map((b) => b.chance),
        ),
        village: surprise(w, village),
        state: surprise(w, state),
      };
    });
  return { all, near, state, rows };
}

const summary = (rows) => ({
  wells: rows.length,
  model: mean(rows.map((r) => r.model)),
  village: mean(rows.map((r) => r.village)),
  state: mean(rows.map((r) => r.state)),
  betterThanVillage: pct(mean(rows.map((r) => r.model)), mean(rows.map((r) => r.village))),
  betterThanVillageRange: range(rows, "model", "village"),
  betterThanState: pct(mean(rows.map((r) => r.model)), mean(rows.map((r) => r.state))),
  betterThanStateRange: range(rows, "model", "state"),
});

const main = run(10);
const { all, near, state, rows } = main;
results.wells = all.length;
results.trainWells = all.length - rows.length;
results.success = mean(all.map((w) => +(w.waterFt != null)));
results.main = summary(rows);
results.other = Object.fromEntries([5, 15].map((g) => [g, summary(run(g).rows)]));

// Does the evidence level mean anything?
results.byEvidence = Object.fromEntries(
  ["none", "some", "good"].map((l) => {
    const s = rows.filter((r) => r.est.level === l);
    return [l, summary(s)];
  }),
);

// Are the stated chances honest? Group depth ranges by predicted chance, compare with what happened.
const cells = [];

for (const r of rows) {
  bandsOf(r.w, EDGES).forEach((b, i) => {
    if (b.seen) {
      cells.push([r.est.bands[i].chance, b.hit, b.seen]);
    }
  });
}

cells.sort((a, b) => a[0] - b[0]);
results.honest = Array.from({ length: 10 }, (_, k) => {
  const c = cells.slice(
    Math.floor((k * cells.length) / 10),
    Math.floor(((k + 1) * cells.length) / 10),
  );
  const s = c.reduce((q, x) => q + x[2], 0);
  return {
    said: c.reduce((q, x) => q + x[0] * x[2], 0) / s,
    happened: c.reduce((q, x) => q + x[1], 0) / s,
    n: c.length,
  };
});

// What the advice would have meant, using the proposal's sample rates. Only wells whose own record settles the question.
// `fixed` replaces the advice with one stopping depth for everybody, as a fair comparison.
function policy(value, fixed = null) {
  const totals = {
    value,
    fixed,
    n: 0,
    avoid: 0,
    wet: 0,
    wetKept: 0,
    wetMissed: 0,
    dry: 0,
    dryCut: 0,
    spent: 0,
    spentAdvice: 0,
  };

  for (const { w, est } of rows) {
    const advice = advise(est, { rates: SAMPLE_RATES, value });
    if (advice.kind === "not-enough") {
      continue;
    }

    const stop = fixed ?? (advice.kind === "plan" ? advice.stopFt : 0);
    const end = w.waterFt ?? w.depthFt;
    if (end > 800) {
      continue;
    }

    totals.n++;
    if (advice.kind === "avoid") {
      totals.avoid++;
    }

    const actual = costTo(end, SAMPLE_RATES);
    const withAdvice = costTo(Math.min(end, stop), SAMPLE_RATES);
    totals.spent += actual;
    totals.spentAdvice += withAdvice;
    if (w.waterFt != null) {
      totals.wet++;
      if (w.waterFt <= stop) {
        totals.wetKept++;
      } else {
        totals.wetMissed++;
      }
    } else {
      totals.dry++;
      if (w.depthFt > stop) {
        totals.dryCut++;
      }
    }
  }

  return totals;
}

results.policy = [150000, 200000, 250000, 300000].map((v) => policy(v));
results.fixedStop = [300, 400, 500, 600].map((ft) => policy(150000, ft));

// Same depth, different plots: do plots rated better really do better?
results.sameDepth = [
  [100, 200],
  [200, 300],
  [300, 400],
].map(([from, to]) => {
  const i = EDGES.indexOf(from);
  const s = rows
    .map((r) => ({ p: r.est.bands[i].chance, ...bandsOf(r.w, EDGES)[i] }))
    .filter((x) => x.seen)
    .sort((a, b) => a.p - b.p);
  const k = Math.floor(s.length / 5);
  const f = (g) => ({
    said: mean(g.map((x) => x.p)),
    happened: g.reduce((q, x) => q + x.hit, 0) / g.reduce((q, x) => q + x.seen, 0),
    wells: g.length,
  });
  return { from, to, worstFifth: f(s.slice(0, k)), bestFifth: f(s.slice(-k)) };
});

// Cold start: pretend the place is new and only n bills have been collected within 3 km.
{
  const rand = rng(11);
  const late = rows.filter((r) => near(r.w, 3, TEST_START).length >= 60);
  const sample = pick(late, 2500, rand).map((r) => ({
    w: r.w,
    pool: near(r.w, 3, TEST_START).sort((a, b) => distanceKm(r.w, a) - distanceKm(r.w, b)),
  }));
  results.coldStart = {
    wells: sample.length,
    places: new Set(sample.map((s) => s.w.town)).size,
    points: [0, 1, 3, 5, 10, 20, 30, 50].map((n) => {
      let m = 0;
      let p = 0;
      let z = 0;
      let c = 0;
      const reps = n ? 5 : 1;

      for (const { w, pool } of sample) {
        c += surprise(
          w,
          estimate({
            plot: w,
            records: pool.slice(0, n),
            edges: EDGES,
            prior: state,
            nowYear: w.year,
          }).bands.map((b) => b.chance),
        );

        for (let k = 0; k < reps; k++) {
          const got = pick(pool, n, rand);
          m += surprise(
            w,
            estimate({
              plot: w,
              records: got,
              edges: EDGES,
              prior: state,
              nowYear: w.year,
            }).bands.map((b) => b.chance),
          );
          p += surprise(w, plainRates(got, EDGES, state, n ? 1e-6 : 1));
          z += surprise(w, state);
        }
      }

      return { bills: n, model: pct(m, z), closest: pct(c * reps, z), plainCount: pct(p, z) };
    }),
  };
}

// Privacy: how much is lost if the shared location is rounded to a square instead of the exact spot?
{
  const snap = (w, km) => {
    const s = km / 111.195;
    const c = s / Math.cos((44.3 * Math.PI) / 180);
    return { lat: (Math.floor(w.lat / s) + 0.5) * s, lon: (Math.floor(w.lon / c) + 0.5) * c };
  };

  const base = mean(rows.map((r) => r.state));
  results.privacy = [0, 0.25, 0.5, 1, 2].map((km) => ({
    km,
    better: pct(
      mean(
        rows.map((r) =>
          surprise(
            r.w,
            estimate({
              plot: r.w,
              records: km ? r.rec.map((x) => ({ ...x, ...snap(x, km) })) : r.rec,
              edges: EDGES,
              prior: state,
              nowYear: r.w.year,
            }).bands.map((b) => b.chance),
          ),
        ),
      ),
      base,
    ),
  }));
}

fs.writeFileSync(new URL("./results.json", import.meta.url), JSON.stringify(results, null, 1));
console.log(JSON.stringify(results, (k, v) => (typeof v === "number" ? +v.toFixed(3) : v), 1));
