// Public starting figures for places with no bills yet.
// Share of water-bearing cracks by depth: Central Ground Water Board aquifer mapping reports.
// These describe a whole district from a small number of test wells. They say nothing about one plot.

const FT = 3.28084;

/** Half of new borewells in these districts failed in Oct-Nov 2026 (Deccan Chronicle, 17 Dec 2026). */
export const DISTRICT_SUCCESS = 0.5;

/** Turns "x% of cracks are above y metres" into the chance of first finding water in each range,
 *  scaled so that the overall chance equals DISTRICT_SUCCESS. Even spread within each reported range. */
export function startingChances(shares, edges, success = DISTRICT_SUCCESS) {
  const points = [[0, 0], ...shares.map(([m, s]) => [m * FT, s])];
  const at = (ft) => {
    for (let i = 1; i < points.length; i++) {
      const [a, pa] = points[i - 1];
      const [z, pz] = points[i];
      if (ft <= z) {
        return pa + ((pz - pa) * (ft - a)) / (z - a);
      }
    }

    return 1;
  };

  const out = [];

  for (let i = 0; i + 1 < edges.length; i++) {
    const a = success * at(edges[i]);
    const z = success * at(edges[i + 1]);
    out.push((z - a) / (1 - a));
  }

  return out;
}

const E = [0, 200, 400, 600, 800];
// [depth in metres, share of cracks found above it]
const RAW = {
  annamayya: {
    name: "Annamayya",
    shares: [
      [100, 0.43],
      [150, 0.71],
      [200, 1],
    ],
    testWells: 28,
    exploredM: 200,
    note: "Cracks run deep here: 29% were below 150 m.",
    source: "CGWB, Aquifer Mapping Report, Annamayya District, p. 13",
    warning:
      "Test wells here only went to 200 m (656 feet). Nothing is known from them about deeper rock.",
  },
  kadapa: {
    name: "YSR Kadapa",
    shares: [
      [100, 0.8],
      [200, 1],
    ],
    testWells: null,
    exploredM: 200,
    note: "About 80% of cracks were within 100 m.",
    source: "CGWB, Aquifer Mapping Report, YSR Kadapa District, 2025, pp. 14, 28, 47",
    warning:
      "Pulivendla mandal is listed as over-exploited (2023 figures). A new borewell there takes water from existing ones.",
  },
  nandyal: {
    name: "Nandyal",
    shares: [
      [60, 0.82],
      [100, 0.92],
      [150, 1],
    ],
    testWells: null,
    exploredM: 200,
    note: "Cracks are shallow here: about 82% were within 60 m.",
    source: "CGWB, Aquifer Mapping Report, Nandyal District, 2023, pp. 15, 53",
  },
};
export const START_FIGURES = Object.fromEntries(
  Object.entries(RAW).map(([k, v]) => [
    k,
    { ...v, edges: E, chance200: startingChances(v.shares, E) },
  ]),
);
