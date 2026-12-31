import test from "node:test";
import assert from "node:assert/strict";
import { Store, roundPlace, makeRecord } from "../app/js/store.js";
import { distanceKm } from "../app/js/engine.js";

const memory = () => {
  const m = new Map();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, v),
    removeItem: (k) => m.delete(k),
  };
};

const given = {
  depthFt: 420,
  waterFt: null,
  year: 2025,
  source: "bill",
  lat: 14.051234,
  lon: 78.752345,
  uses: { advice: true, testing: false },
};

test("nothing can be saved without consent", () => {
  assert.throws(() => makeRecord({ ...given, uses: { advice: false, testing: true } }), /consent/);
  assert.throws(() => makeRecord({ ...given, uses: undefined }), /consent/);
});

test("only the listed facts are kept, whatever else is passed in", () => {
  const r = makeRecord({
    ...given,
    name: "Ravi",
    phone: "9848012345",
    photo: "data:...",
    survey: "12/3",
  });
  assert.deepEqual(Object.keys(r).sort(), [
    "depthFt",
    "id",
    "lat",
    "lon",
    "source",
    "still",
    "uses",
    "waterFt",
    "year",
  ]);
});

test("the exact spot is never kept: places are rounded to a 500 m square", () => {
  const r = makeRecord(given);
  assert.notEqual(r.lat, given.lat);
  assert.ok(distanceKm(r, given) <= 0.36);
  const near = roundPlace(given.lat + 0.0001, given.lon + 0.0001);
  assert.deepEqual(
    { lat: r.lat, lon: r.lon },
    near,
    "two wells in one square become the same place",
  );
  assert.deepEqual(
    roundPlace(r.lat, r.lon),
    { lat: r.lat, lon: r.lon },
    "rounding twice changes nothing",
  );
});

test("impossible values are refused", () => {
  assert.throws(() => makeRecord({ ...given, depthFt: 9000 }));
  assert.throws(() => makeRecord({ ...given, waterFt: 500 }), /deeper/);
  assert.throws(() => makeRecord({ ...given, year: 1890 }));
  assert.throws(() => makeRecord({ ...given, lat: "x" }));
});

test("a farmer can delete with the code, and the deletion reaches other phones", () => {
  const a = new Store(memory());
  const b = new Store(memory());
  const r = a.add(given);
  b.merge(JSON.parse(JSON.stringify(a.share())));
  assert.equal(b.records.length, 1);
  assert.equal(a.remove(r.id.toLowerCase().replace("-", " ")), true);
  assert.equal(a.records.length, 0);
  b.merge(JSON.parse(JSON.stringify(a.share())));
  assert.equal(b.records.length, 0, "removed on the second phone");
  b.merge({ kind: "borewell-records", records: [r], deleted: [] });
  assert.equal(b.records.length, 0, "an old file cannot bring it back");
});

test("a shared file from someone else is checked and rounded again", () => {
  const s = new Store(memory());
  const res = s.merge({
    kind: "borewell-records",
    deleted: [],
    records: [
      { ...given, id: "ABC-234", name: "Ravi" },
      { ...given, id: "ABC-235", depthFt: -4 },
      { ...given, id: "<b>x</b>" },
      null,
    ],
  });
  assert.deepEqual(res, { added: 1, refused: 3, removed: 0 });
  assert.equal(s.records[0].name, undefined);
  assert.notEqual(s.records[0].lat, given.lat);
  assert.throws(() => s.merge({ hello: 1 }));
});

test("the testing file holds only records whose owner agreed to testing", () => {
  const s = new Store(memory());
  s.add(given);
  s.add({ ...given, uses: { advice: true, testing: true } });
  assert.equal(s.share("testing").records.length, 1);
  assert.equal(s.share().records.length, 2);
});

test("erase removes everything", () => {
  const m = memory();
  const s = new Store(m);
  s.add(given);
  s.predict({ stopFt: 600, chance: 0.5 });
  s.erase();
  assert.equal(new Store(m).records.length, 0);
  assert.equal(new Store(m).predictions.length, 0);
});

test("a prediction is locked before drilling and can only be given a result once", () => {
  const s = new Store(memory());
  const p = s.predict({ stopFt: 600, chance: 0.48 });
  s.result(p.id, { waterFt: 540, depthFt: 600 });
  assert.throws(() => s.result(p.id, { waterFt: null, depthFt: 600 }));
  assert.equal(s.predictions[0].stopFt, 600);
});
