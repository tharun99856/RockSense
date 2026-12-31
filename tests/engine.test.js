import test from "node:test";
import assert from "node:assert/strict";
import {
  SAMPLE_RATES,
  bandsOf,
  costTo,
  estimate,
  advise,
  liveAdvice,
  evidenceLevel,
} from "../app/js/engine.js";
import { proposalVillage } from "../app/js/samples.js";

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not close to ${b}`);
const EDGES = [0, 200, 400, 600, 800];

test("drilling cost matches every figure in the proposal's advice slip", () => {
  assert.equal(costTo(200, SAMPLE_RATES), 22000);
  assert.equal(costTo(400, SAMPLE_RATES), 45000);
  assert.equal(costTo(600, SAMPLE_RATES), 74000);
  assert.equal(costTo(800, SAMPLE_RATES), 113000);
  assert.equal(costTo(420, SAMPLE_RATES), 47700);
});

test("a hole dry at 500 feet says nothing about what is below 500 feet", () => {
  const b = bandsOf({ depthFt: 500, waterFt: null }, EDGES);
  assert.deepEqual(
    b.map((x) => x.hit),
    [0, 0, 0, 0],
  );
  assert.deepEqual(
    b.map((x) => x.seen),
    [1, 1, 0.5, 0],
  );
});

test("a borewell that has dried up counts as dry to its full depth today", () => {
  const b = bandsOf({ depthFt: 500, waterFt: 250, still: false }, EDGES);
  assert.deepEqual(
    b.map((x) => x.hit),
    [0, 0, 0, 0],
  );
  assert.deepEqual(
    b.map((x) => x.seen),
    [1, 1, 0.5, 0],
  );
});

test("a well stops counting below the depth where it found water", () => {
  const b = bandsOf({ depthFt: 700, waterFt: 350 }, EDGES);
  assert.deepEqual(
    b.map((x) => x.hit),
    [0, 1, 0, 0],
  );
  assert.deepEqual(
    b.map((x) => x.seen),
    [1, 1, 0, 0],
  );
});

test("the sample village reproduces the proposal's table: 23, 21, 12, 8 and 2, 7, 2, 0", () => {
  const v = proposalVillage();
  const e = estimate({
    plot: v.plot,
    records: v.records,
    edges: EDGES,
    prior: v.prior,
    nowYear: 2026,
  });
  assert.equal(e.nearCount, 23);
  assert.deepEqual(
    e.bands.map((b) => b.reached),
    [23, 21, 12, 8],
  );
  assert.deepEqual(
    e.bands.map((b) => b.found),
    [2, 7, 2, 0],
  );
});

test("the sample village gets the proposal's advice: stop at 600 feet", () => {
  const v = proposalVillage();
  const e = estimate({
    plot: v.plot,
    records: v.records,
    edges: EDGES,
    prior: v.prior,
    nowYear: 2026,
  });
  const a = advise(e, { rates: SAMPLE_RATES, value: 250000 });
  assert.equal(a.kind, "plan");
  assert.equal(a.stopFt, 600);
  assert.equal(a.nextCost, 39000);
});

test("no bills means no advice, never an invented number", () => {
  const e = estimate({
    plot: { lat: 14, lon: 78 },
    records: [],
    edges: EDGES,
    prior: [0.1, 0.1, 0.1, 0.1],
    nowYear: 2026,
  });
  assert.equal(e.level, "none");
  const a = advise(e, { rates: SAMPLE_RATES, value: 250000 });
  assert.equal(a.kind, "not-enough");
  assert.equal(a.stopFt, null);
});

test("with no bills the estimate is exactly the starting figure", () => {
  const prior = [0.05, 0.2, 0.1, 0.02];
  const e = estimate({
    plot: { lat: 14, lon: 78 },
    records: [],
    edges: EDGES,
    prior,
    nowYear: 2026,
  });
  e.bands.forEach((b, i) => near(b.chance, prior[i]));
});

test("closer, newer and written records count for more", () => {
  const base = { depthFt: 200, waterFt: 100, year: 2026, source: "bill", lat: 14, lon: 78 };
  const run = (r) =>
    estimate({
      plot: { lat: 14, lon: 78 },
      records: [{ ...base, ...r }],
      edges: EDGES,
      prior: [0.1, 0.1, 0.1, 0.1],
      nowYear: 2026,
    }).bands[0].chance;
  assert.ok(run({}) > run({ lat: 14.02 }), "distance");
  assert.ok(run({}) >= run({ year: 1996 }), "age");
  assert.ok(run({}) > run({ source: "memory" }), "source");
});

test("chances stay between 0 and 1 and add up downwards", () => {
  const v = proposalVillage();
  const e = estimate({
    plot: v.plot,
    records: v.records,
    edges: EDGES,
    prior: v.prior,
    nowYear: 2026,
  });
  let last = 0;

  for (const b of e.bands) {
    assert.ok(b.chance >= 0 && b.chance <= 1);
    assert.ok(b.byHere >= last);
    last = b.byHere;
  }
});

test("if every nearby hole is dry, the advice is not to drill", () => {
  const records = Array.from({ length: 40 }, (_, i) => ({
    depthFt: 800,
    waterFt: null,
    year: 2025,
    source: "bill",
    lat: 14 + i * 1e-4,
    lon: 78,
  }));
  const e = estimate({
    plot: { lat: 14, lon: 78 },
    records,
    edges: EDGES,
    prior: [0.05, 0.05, 0.05, 0.05],
    nowYear: 2026,
  });
  assert.equal(advise(e, { rates: SAMPLE_RATES, value: 250000 }).kind, "avoid");
});

test("live advice follows the proposal's drilling table", () => {
  const v = proposalVillage();
  const e = estimate({
    plot: v.plot,
    records: v.records,
    edges: EDGES,
    prior: v.prior,
    nowYear: 2026,
  });
  const o = { rates: SAMPLE_RATES, value: 250000 };
  assert.equal(liveAdvice(e, { atFt: 200, rock: "weathered" }, o).kind, "continue");
  assert.equal(liveAdvice(e, { atFt: 400, rock: "hard" }, o).kind, "continue");
  assert.equal(liveAdvice(e, { atFt: 500, rock: "broken" }, o).kind, "continue");
  const stop = liveAdvice(e, { atFt: 600, rock: "hard" }, o);
  assert.equal(stop.kind, "stop");
  assert.equal(stop.nextCost, 39000);
  assert.equal(stop.wentDeeper, 8);
  assert.equal(stop.foundDeeper, 0);
});

test("rock photos never change the number, because they are not proven yet", () => {
  const v = proposalVillage();
  const e = estimate({
    plot: v.plot,
    records: v.records,
    edges: EDGES,
    prior: v.prior,
    nowYear: 2026,
  });
  const o = { rates: SAMPLE_RATES, value: 250000 };
  assert.equal(
    liveAdvice(e, { atFt: 400, rock: "hard" }, o).chanceBelow,
    liveAdvice(e, { atFt: 400, rock: "broken" }, o).chanceBelow,
  );
});

test("evidence level needs enough nearby records", () => {
  assert.equal(evidenceLevel(0), "none");
  assert.equal(evidenceLevel(4.9), "none");
  assert.equal(evidenceLevel(5), "some");
  assert.equal(evidenceLevel(30), "good");
});
