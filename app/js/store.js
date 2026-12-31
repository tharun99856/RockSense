// What is kept, where, and how it is deleted. Everything stays in this browser unless a person exports a file.

export const SQUARE_M = 500;
const KEY = "rocksense-records-v1";
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I/L, so codes can be read aloud
const CODE_PATTERN = /^[A-HJKMNP-Z2-9]{3}-[A-HJKMNP-Z2-9]{3}$/;

/** Moves a place to the middle of its 500 m square. The exact spot is not kept anywhere. */
export function roundPlace(lat, lon) {
  const squareDeg = SQUARE_M / 111195;
  const row = Math.floor(lat / squareDeg);
  const mid = (row + 0.5) * squareDeg;
  const squareLon = squareDeg / Math.cos((mid * Math.PI) / 180);
  return {
    lat: +mid.toFixed(6),
    lon: +((Math.floor(lon / squareLon) + 0.5) * squareLon).toFixed(6),
  };
}

function newCode() {
  const random = crypto.getRandomValues(new Uint32Array(6));
  const letters = Array.from(random, (x) => LETTERS[x % LETTERS.length]).join("");
  return letters.slice(0, 3) + "-" + letters.slice(3);
}

const checkNumber = (value, min, max, what) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`Please check the ${what}.`);
  }

  return Math.round(value);
};

/** Builds a record from a fixed list of facts. Anything else passed in (names, phones, photos) is dropped. */
export function makeRecord(facts, id = newCode()) {
  if (facts?.uses?.advice !== true) {
    throw new Error("Not saved: the owner has not given consent.");
  }

  if (
    ![facts.lat, facts.lon].every((v) => typeof v === "number" && Number.isFinite(v)) ||
    Math.abs(facts.lat) > 80 ||
    Math.abs(facts.lon) > 180
  ) {
    throw new Error("Please check the place.");
  }

  const depthFt = checkNumber(facts.depthFt, 30, 2000, "depth");
  const waterFt = facts.waterFt == null ? null : checkNumber(facts.waterFt, 1, 2000, "water depth");
  if (waterFt > depthFt) {
    throw new Error("Water cannot be deeper than the borewell.");
  }

  return {
    id,
    depthFt,
    waterFt,
    still: waterFt == null || typeof facts.still !== "boolean" ? null : facts.still,
    year: checkNumber(facts.year, 1950, new Date().getFullYear() + 1, "year"),
    source: ["bill", "memory", "scheme"].includes(facts.source) ? facts.source : "memory",
    ...roundPlace(facts.lat, facts.lon),
    uses: { advice: true, testing: facts.uses.testing === true },
  };
}

export class Store {
  constructor(storage) {
    this.storage = storage;
    let d = {};

    try {
      d = JSON.parse(storage.getItem(KEY)) ?? {};
    } catch {
      /* unreadable data is treated as empty */
    }

    this.records = d.records ?? [];
    this.deleted = d.deleted ?? [];
    this.predictions = d.predictions ?? [];
  }
  save() {
    this.storage.setItem(
      KEY,
      JSON.stringify({
        records: this.records,
        deleted: this.deleted,
        predictions: this.predictions,
      }),
    );
  }

  add(facts) {
    const record = makeRecord(facts);
    this.records.push(record);
    this.save();
    return record;
  }

  /** Deletes by the code given to the farmer. The code itself is remembered so that no old file can bring the record back. */
  remove(typed) {
    const letters = String(typed)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    const id = letters.slice(0, 3) + "-" + letters.slice(3);
    const had = this.records.some((r) => r.id === id);
    if (!had) {
      return false;
    }

    this.records = this.records.filter((r) => r.id !== id);
    this.deleted.push(id);
    this.save();
    return true;
  }

  /** The file a volunteer passes on. `purpose` "testing" includes only records whose owner agreed to that. */
  share(purpose = "advice") {
    return {
      kind: "borewell-records",
      records: this.records.filter((r) => r.uses[purpose]),
      deleted: this.deleted,
    };
  }

  merge(file) {
    if (
      file?.kind !== "borewell-records" ||
      !Array.isArray(file.records) ||
      !Array.isArray(file.deleted)
    ) {
      throw new Error("This is not a borewell record file.");
    }

    const before = this.records.length;
    const gone = file.deleted.filter((id) => CODE_PATTERN.test(id) && !this.deleted.includes(id));
    this.deleted.push(...gone);
    this.records = this.records.filter((r) => !gone.includes(r.id));
    const removed = before - this.records.length;
    let added = 0;
    let refused = 0;

    for (const x of file.records.slice(0, 5000)) {
      try {
        if (!CODE_PATTERN.test(x?.id)) {
          throw new Error("bad code");
        }

        if (this.deleted.includes(x.id) || this.records.some((r) => r.id === x.id)) {
          continue;
        }

        this.records.push(makeRecord(x, x.id));
        added++;
      } catch {
        refused++;
      }
    }

    this.save();
    return { added, refused, removed };
  }

  predict(advice) {
    const prediction = {
      id: newCode(),
      at: new Date().toISOString(),
      stopFt: advice.stopFt,
      chance: advice.chance,
      result: null,
    };
    this.predictions.push(prediction);
    this.save();
    return prediction;
  }
  result(id, outcome) {
    const prediction = this.predictions.find((q) => q.id === id);
    if (!prediction || prediction.result) {
      throw new Error("This prediction already has a result.");
    }

    prediction.result = { waterFt: outcome.waterFt, depthFt: outcome.depthFt };
    this.save();
    return prediction;
  }
  erase() {
    this.records = [];
    this.deleted = [];
    this.predictions = [];
    this.storage.removeItem(KEY);
  }
}
