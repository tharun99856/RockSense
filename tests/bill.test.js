import test from "node:test";
import assert from "node:assert/strict";
import { parseBill, checkBill } from "../app/js/bill.js";
import { SAMPLE_RATES } from "../app/js/engine.js";

const TEXT = `SAMPLE BOREWELLS
Date: 14/03/2025
Depth drilled: 420 ft
0 - 300 ft @ 110 = 33,000
301 - 400 ft @ 120 = 12,000
401 - 500 ft @ 135 = 2,700
Casing 60 ft @ 80 = 4,800
Transport 2,500
TOTAL Rs 55,000`;

test("reads the proposal's sample bill", () => {
  const b = parseBill(TEXT);
  assert.equal(b.depthFt, 420);
  assert.equal(b.total, 55000);
  assert.equal(b.year, 2025);
  assert.equal(b.casingFt, 60);
  assert.equal(b.casingPerFt, 80);
  assert.equal(b.transport, 2500);
  assert.deepEqual(
    b.slabs.map((x) => x.slice(0, 2)),
    [
      [300, 110],
      [400, 120],
      [500, 135],
    ],
  );
});

test("420 feet matches the written total of 55,000", () => {
  const c = checkBill(parseBill(TEXT), SAMPLE_RATES);
  assert.equal(c.calculated, 55000);
  assert.equal(c.ok, true);
});

test("620 feet gives 84,900 and is refused, exactly as in the proposal", () => {
  const b = { ...parseBill(TEXT), depthFt: 620, slabs: [] };
  const c = checkBill(b, SAMPLE_RATES);
  assert.equal(c.calculated, 84900);
  assert.equal(c.ok, false);
});

test("copes with common reading slips in numbers", () => {
  const b = parseBill(
    TEXT.replace("420", "42O").replace("55,000", "55.000").replace("@ 110", "@ ll0"),
  );
  assert.equal(b.depthFt, 420);
  assert.equal(b.total, 55000);
  assert.equal(b.slabs[0][1], 110);
});

test("a missing depth or total is never accepted", () => {
  assert.equal(checkBill(parseBill("nothing useful here"), SAMPLE_RATES).ok, false);
  assert.equal(checkBill({ ...parseBill(TEXT), total: null }, SAMPLE_RATES).ok, false);
});

test("names and phone numbers are never part of what is read out", () => {
  const b = parseBill("Name: Ravi Kumar\nPhone: 98480 12345\n" + TEXT);
  assert.ok(!JSON.stringify(b).match(/Ravi|98480/));
});

test("reads through the slips the text reader really makes", () => {
  const b = parseBill(
    "Depth dvilled: 620 f+\n0 - 300 ft 120 = 36,000\n201 - 400 f+ © 130 =13,000\n401 - 500 f+ © 145 = 14,500\n501 - GOO f+ @ 170 = 17,000\n@01 - 700 ft D 195 = 3,900\nCasing GO f+ © 120 = 7,200\nTravysport 2,000\nTOTAL Ry 93,600",
  );
  assert.equal(b.depthFt, 620);
  assert.equal(b.casingFt, 60);
  assert.equal(b.total, 93600);
  assert.equal(checkBill(b, SAMPLE_RATES).ok, true);
});

test("a depth that disagrees with the last line is still refused, even if the amounts add up", () => {
  assert.equal(checkBill(parseBill(TEXT.replace("420 ft", "620 ft")), SAMPLE_RATES).ok, false);
  assert.equal(checkBill(parseBill(TEXT.replace("420 ft", "480 ft")), SAMPLE_RATES).ok, false);
});
