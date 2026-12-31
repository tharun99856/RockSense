// The water estimate and the advice built on it. No screen code here.
// The app and the real-well test in research/ both run this same file.

const KM_PER_DEG = 111.195;

/** Settings. The first five were chosen by research/tune2.js using only real wells drilled
 *  before 2015, then tested once on wells drilled later (research/backtest.js). */
export const PARAMS = {
  localKm: 0.3, // a record's weight falls to about a third at this distance
  widePull: 10, // records needed before the wider area outweighs the starting figure
  spotPull: 1, // how cautiously the plot is judged better or worse than its area
  depthPull: 5, // records needed before one depth range is judged on its own
  halfLifeYears: 15, // a record loses half its weight in this many years
  wideKm: 10, // records further than this are ignored
  nearKm: 1, // radius used for the plain counts and the evidence level
  sourceWeight: { bill: 1, memory: 0.5, scheme: 0.5 },
};

/** Sample drilling rates, made up for the example. `[up to this depth, rupees per foot]`. */
export const SAMPLE_RATES = {
  slabs: [
    [300, 110],
    [400, 120],
    [500, 135],
    [600, 155],
    [700, 180],
    [800, 210],
    [900, 245],
    [1000, 285],
  ],
  casingPerFt: 80,
  casingFt: 60,
  transport: 2500,
};

export function distanceKm(a, b) {
  const x = (b.lon - a.lon) * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  return Math.hypot(x, b.lat - a.lat) * KM_PER_DEG;
}

/** Drilling cost from the surface to `ft`, without casing or transport. */
export function costTo(ft, rates) {
  let from = 0;
  let sum = 0;
  let rate = 0;

  for (const [to, r] of rates.slabs) {
    rate = r;
    if (ft <= from) {
      return sum;
    }

    sum += (Math.min(ft, to) - from) * r;
    from = to;
  }

  return ft > from ? sum + (ft - from) * rate : sum;
}

/** True if the borewell found water that is still there. One that has since dried up is evidence that a new
 *  hole to the same depth would be dry today, so it counts as a dry hole. */
export const isWet = (rec) => rec.waterFt != null && rec.still !== false;

/** What one borewell tells us about each depth range.
 *  `seen` is the share of the range that was drilled while still dry; `hit` is 1 where water was found. */
export function bandsOf(rec, edges) {
  const wet = isWet(rec);
  const bands = [];

  for (let i = 0; i + 1 < edges.length; i++) {
    const top = edges[i];
    const bottom = edges[i + 1];
    const hit = wet && rec.waterFt > top && rec.waterFt <= bottom ? 1 : 0;
    const dryTo = wet ? rec.waterFt : rec.depthFt;
    const seen = hit ? 1 : Math.max(0, Math.min(1, (dryTo - top) / (bottom - top)));
    bands.push({ seen, hit });
  }

  return bands;
}

/** `weight` is the number of records within 1 km, with old and from-memory records counting for less. */
export function evidenceLevel(weight) {
  return weight >= 10 ? "good" : weight >= 5 ? "some" : "none";
}

/** Chance of first finding water in each depth range at `plot`. Works in four steps:
 *  1. start from the public figure for the district;
 *  2. correct it with every record within `wideKm`;
 *  3. ask whether the closest wells did better or worse than that area, at all depths together;
 *  4. adjust each depth range by the closest wells that reached it.
 *  With no records it returns the starting figure unchanged. */
export function estimate({ plot, records, edges, prior, nowYear, params = PARAMS }) {
  const bandCount = edges.length - 1;
  const zero = () => new Float64Array(bandCount);
  const wideSeen = zero();
  const wideHit = zero();
  const localSeen = zero();
  const localHit = zero();
  const reached = new Array(bandCount).fill(0);
  const found = new Array(bandCount).fill(0);
  let nearCount = 0;
  let nearFound = 0;
  let weight = 0;

  for (const r of records) {
    const km = distanceKm(plot, r);
    if (km > params.wideKm) {
      continue;
    }

    const age = Math.max(0, nowYear - (r.year ?? nowYear));
    const trust = (params.sourceWeight[r.source] ?? 1) * 0.5 ** (age / params.halfLifeYears);
    const closeness = trust * Math.exp(-km / params.localKm);
    const ranges = bandsOf(r, edges);
    const near = km <= params.nearKm;
    if (near) {
      nearCount++;
      weight += trust;
      if (isWet(r)) {
        nearFound++;
      }
    }

    for (let i = 0; i < bandCount; i++) {
      wideSeen[i] += trust * ranges[i].seen;
      wideHit[i] += trust * ranges[i].hit;
      localSeen[i] += closeness * ranges[i].seen;
      localHit[i] += closeness * ranges[i].hit;
      if (near && ranges[i].seen > 0) {
        reached[i]++;
        found[i] += ranges[i].hit;
      }
    }
  }

  const wide = prior.map(
    (p, i) => (params.widePull * p + wideHit[i]) / (params.widePull + wideSeen[i]),
  );
  let expected = 0;
  let actual = 0;

  for (let i = 0; i < bandCount; i++) {
    expected -= Math.log(1 - wide[i]) * localSeen[i];
    actual += localHit[i];
  }

  const spot = (params.spotPull + actual) / (params.spotPull + expected);

  let dry = 1;
  const bands = wide.map((h, i) => {
    const here = 1 - (1 - h) ** spot;
    const chance = Math.min(
      0.999,
      (params.depthPull * here + localHit[i]) / (params.depthPull + localSeen[i]),
    );
    dry *= 1 - chance;
    return {
      from: edges[i],
      to: edges[i + 1],
      reached: reached[i],
      found: found[i],
      chance,
      byHere: 1 - dry,
    };
  });
  return { bands, nearCount, nearFound, weight, spot, level: evidenceLevel(weight) };
}

/** Best place to stop, starting from `fromFt` with no water yet.
 *  For each possible stop: (chance of water by then x value of a working borewell) - expected drilling cost. */
export function bestStop(bands, { rates, value, fromFt = 0, extraCost = 0 }) {
  let dry = 1;
  let spend = extraCost;
  let best = { stopFt: fromFt, gain: 0, chance: 0, spend: 0 };

  for (const b of bands) {
    if (b.to <= fromFt) {
      continue;
    }

    const start = Math.max(b.from, fromFt);
    const share = (b.to - start) / (b.to - b.from);
    const chance = 1 - (1 - b.chance) ** share;
    const cost = costTo(b.to, rates) - costTo(start, rates);
    spend += dry * cost * (1 - chance / 2); // when water is found, it is on average half way down
    dry *= 1 - chance;
    const gain = (1 - dry) * value - spend;
    if (gain > best.gain) {
      best = { stopFt: b.to, gain, chance: 1 - dry, spend };
    }
  }

  return best;
}

/** Advice before drilling. Says "not enough evidence" instead of guessing. */
export function advise(est, { rates, value }) {
  if (est.level === "none") {
    return { kind: "not-enough", stopFt: null };
  }

  const extraCost = rates.casingFt * rates.casingPerFt + rates.transport;
  const best = bestStop(est.bands, { rates, value, extraCost });
  if (best.stopFt === 0) {
    const last = est.bands.at(-1);
    return {
      kind: "avoid",
      stopFt: null,
      chance: last.byHere,
      costAll: costTo(last.to, rates) + extraCost,
    };
  }

  const i = est.bands.findIndex((b) => b.to === best.stopFt);
  const next = est.bands[i + 1];
  return {
    kind: "plan",
    stopFt: best.stopFt,
    chance: best.chance,
    cost: costTo(best.stopFt, rates) + extraCost,
    nextFt: next?.to ?? null,
    nextCost: next ? costTo(next.to, rates) - costTo(best.stopFt, rates) : null,
    nextChance: next?.chance ?? null,
    nextReached: next?.reached ?? 0,
    nextFound: next?.found ?? 0,
  };
}

/** Advice while the rig is running. The rock type is passed back as a clue for the farmer to read,
 *  but it does not move the number: rock photos have not been shown to improve the estimate yet. */
export function liveAdvice(est, { atFt, rock = null, water = false }, { rates, value }) {
  if (water) {
    return { kind: "water", atFt };
  }

  if (est.level === "none") {
    return { kind: "not-enough", atFt, rock };
  }

  const best = bestStop(est.bands, { rates, value, fromFt: atFt });
  const below = est.bands.filter((b) => b.to > atFt);
  const next = below[0] ?? null;
  const go = best.stopFt > atFt;
  return {
    kind: go ? "continue" : "stop",
    atFt,
    rock,
    stopFt: go ? best.stopFt : atFt,
    chanceBelow: go ? best.chance : (next?.chance ?? 0),
    nextFt: next?.to ?? null,
    nextCost: next ? costTo(next.to, rates) - costTo(atFt, rates) : null,
    wentDeeper: next?.reached ?? 0,
    foundDeeper: next?.found ?? 0,
  };
}
