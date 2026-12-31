// The rock-layer model: what the rock drilled so far says about water further down.
// Trained by research/train_rock.py. The app and the test on real wells both run this same file.

/** What the model is allowed to look at. Everything here can be seen by a helper beside the rig. */
export const CLUES = [
  "area", // chance from nearby borewells, as log-odds
  "depth", // hundreds of feet drilled
  "soil", // feet of soil before rock, on a log scale
  "brokenNear", // broken rock in the last 100 ft
  "brokenAll", // number of broken stretches so far, up to 4
  "rustNear", // rusty colour in rock in the last 100 ft
  "softNear", // share of the last 100 ft that was soft rock
];

const logit = (p) => Math.log(p / (1 - p));
const clamp = (p) => Math.min(0.98, Math.max(0.005, p));

/** The clues at `ft`, using only what had been drilled by then.
 *  `layers`: [{from, to, kind, rust, spots}].
 *  A layer that carries on below `ft` counts as plain rock: its broken or rusty note may describe deeper rock. */
export function cluesAt(ft, layers, areaChance) {
  const near = ft - 100;
  let soil = 0;
  let brokenNear = 0;
  let brokenAll = 0;
  let rustNear = 0;
  let soft = 0;

  for (const l of layers) {
    if (l.from >= ft) {
      continue;
    }

    const done = l.to <= ft;
    const inNear = Math.max(0, Math.min(l.to, ft) - Math.max(l.from, near));
    if (l.kind === "soil") {
      soil = Math.max(soil, Math.min(l.to, ft));
      continue;
    }

    const spots = (l.spots ?? []).filter((d) => d <= ft);
    if ((done && l.kind === "broken") || spots.length) {
      brokenAll++;
      if (spots.some((d) => d > near) || (done && l.kind === "broken" && inNear > 0)) {
        brokenNear = 1;
      }
    }

    if (done && l.rust && inNear > 0) {
      rustNear = 1;
    }

    if (l.kind === "weathered") {
      soft += inNear;
    }
  }

  return [
    logit(clamp(areaChance)),
    ft / 100,
    Math.log1p(soil),
    brokenNear,
    Math.min(4, brokenAll),
    rustNear,
    Math.min(1, soft / 100),
  ];
}

/** Chance of water in the next 100 ft: 120 small yes/no trees added together. */
export function rockChance(model, clues) {
  let score = model.base;

  for (const tree of model.trees) {
    let node = tree[0];
    while (node.length > 1) {
      node = tree[clues[node[0]] <= node[1] ? node[2] : node[3]];
    }

    score += node[0];
  }

  return 1 / (1 + Math.exp(-score));
}

/** How many percentage points each thing seen in the hole added, found by asking the model again without it. */
const GROUPS = { rust: [5], broken: [3, 4], soft: [6] };

export function reasons(model, clues) {
  const all = rockChance(model, clues);
  return Object.entries(GROUPS)
    .filter(([, at]) => at.some((i) => clues[i] > 0))
    .map(([name, at]) => ({
      name,
      points: 100 * (all - rockChance(model, clues.map((x, i) => (at.includes(i) ? 0 : x)))),
    }));
}

/** The helper's entries as layers. Each entry describes the rock from the entry before it down to its own depth. */
export function layersFrom(log) {
  const layers = [];
  let from = 0;

  for (const e of log) {
    if (e.at > from && e.rock) {
      layers.push({ from, to: e.at, kind: e.rock, rust: !!e.rust });
      from = e.at;
    }
  }

  return layers;
}

/** Chance of water between two depths, from a list of depth ranges. */
export function chanceBetween(bands, from, to) {
  let dry = 1;

  for (const b of bands) {
    const share = (Math.min(to, b.to) - Math.max(from, b.from)) / (b.to - b.from);
    if (share > 0) {
      dry *= (1 - b.chance) ** share;
    }
  }

  return 1 - dry;
}

/** Reads the rock logged so far. Returns the chance for the next 100 ft with and without the rock, the reasons,
 *  and depth ranges in which that next stretch uses the rock. `bands`: the nearby-borewell estimate, per 100 ft.
 *  The model was trained at 100 to 700 ft, so it says nothing above or below that. */
export function readRock(model, bands, log, at) {
  const layers = layersFrom(log.filter((e) => e.at <= at));
  if (at < 100 || at > 700 || !layers.length) {
    return null;
  }

  const area = chanceBetween(bands, at, at + 100);
  const clues = cluesAt(at, layers, area);
  const chance = rockChance(model, clues);
  const deeper = bands
    .filter((b) => b.to > at + 100)
    .map((b) => {
      const from = Math.max(b.from, at + 100);
      return { from, to: b.to, chance: chanceBetween([b], from, b.to) };
    });
  return {
    area,
    chance,
    reasons: reasons(model, clues),
    bands: [{ from: at, to: at + 100, chance }, ...deeper],
  };
}
