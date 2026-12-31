import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { cluesAt, layersFrom, readRock, rockChance } from "../app/js/rock.js";
import { checkLength } from "../app/js/length.js";
import { SAMPLE_RATES, costTo } from "../app/js/engine.js";

const json = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const model = json("../app/data/rock-model.json");
const flat = Array.from({ length: 8 }, (_, i) => ({ from: i * 100, to: i * 100 + 100, chance: 0.2 }));

test("the phone gives the same chances as the trained model", () => {
  const check = json("./rock-model-check.json");
  assert.ok(check.clues.length > 80);
  check.clues.forEach((c, i) => assert.ok(Math.abs(rockChance(model, c) - check.chance[i]) < 1e-3));
});

test("nothing from below the current depth is used", () => {
  const above = [{ from: 0, to: 200, kind: "hard" }];
  const below = [
    { from: 0, to: 200, kind: "hard" },
    { from: 200, to: 300, kind: "broken", rust: true },
  ];
  const running = [{ from: 0, to: 300, kind: "broken", rust: true, spots: [250] }];
  const want = cluesAt(200, above, 0.2);
  assert.deepEqual(cluesAt(200, below, 0.2), want);
  assert.deepEqual(cluesAt(200, running, 0.2), want);
});

test("rusty rock raises the chance and is given as a reason", () => {
  const log = (rust) => [
    { at: 40, rock: "soil" },
    { at: 200, rock: "hard", rust },
  ];
  const plain = readRock(model, flat, log(false), 200);
  const rusty = readRock(model, flat, log(true), 200);
  assert.ok(rusty.chance > plain.chance);
  assert.ok(rusty.reasons.find((r) => r.name === "rust").points > 0);
  assert.equal(plain.reasons.length, 0);
});

test("no rock reading outside the depths it was trained on, or without a log", () => {
  assert.equal(readRock(model, flat, [{ at: 60, rock: "soil" }], 60), null);
  assert.equal(readRock(model, flat, [{ at: 750, rock: "hard" }], 750), null);
  assert.equal(readRock(model, flat, [], 200), null);
});

test("rust and broken rock never lower the chance", () => {
  const check = json("./rock-model-check.json");
  for (const c of check.clues) {
    for (const i of [3, 5]) {
      const more = c.map((x, j) => (j === i ? 1 : x));
      const less = c.map((x, j) => (j === i ? 0 : x));
      assert.ok(rockChance(model, more) >= rockChance(model, less) - 1e-9);
    }
  }
});

test("a bill longer than the log is priced and questioned", () => {
  const layers = layersFrom([
    { at: 60, rock: "soil" },
    { at: 600, rock: "hard" },
  ]);
  const r = checkLength(layers, { billedFt: 700, casingFt: 180 }, SAMPLE_RATES);
  assert.equal(r.kind, "long");
  assert.equal(r.extraFt, 100);
  assert.equal(r.extraCost, costTo(700, SAMPLE_RATES) - costTo(600, SAMPLE_RATES));
  assert.equal(r.rods, 35);
  assert.equal(r.casingOver, 80);
  assert.equal(checkLength(layers, { billedFt: 620, casingFt: 80 }, SAMPLE_RATES).kind, "match");
  assert.equal(checkLength(layers, { billedFt: 400 }, SAMPLE_RATES).kind, "short");
  assert.equal(checkLength([], { billedFt: 400 }, SAMPLE_RATES), null);
});
