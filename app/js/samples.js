// Made-up sample data. Nothing here is a real farmer, village or borewell.
// The 23 nearby wells are arranged to match the sample advice slip in the proposal.
import { START_FIGURES } from "./district.js";

const PLOT = { lat: 14.05, lon: 78.75 };

function spread(i, n, minKm, maxKm, seed) {
  const angle = i * 2.399963 + seed; // even, non-repeating spacing
  const r = Math.sqrt(minKm ** 2 + ((i + 0.5) / n) * (maxKm ** 2 - minKm ** 2));
  return {
    lat: PLOT.lat + (r * Math.cos(angle)) / 111.195,
    lon: PLOT.lon + (r * Math.sin(angle)) / (111.195 * Math.cos((PLOT.lat * Math.PI) / 180)),
  };
}

// [drilled depth, depth where water was found or null, year, source]
const NEAR = [
  [260, 180, 2019, "bill"],
  [240, 165, 2014, "memory"],
  [330, 250, 2021, "bill"],
  [360, 290, 2023, "bill"],
  [340, 270, 2018, "bill"],
  [400, 330, 2024, "bill"],
  [380, 310, 2016, "memory"],
  [420, 380, 2022, "bill"],
  [450, 390, 2025, "bill"],
  [400, null, 2017, "bill"],
  [380, null, 2012, "memory"],
  [520, 460, 2024, "bill"],
  [600, 540, 2025, "bill"],
  [600, null, 2020, "bill"],
  [550, null, 2019, "bill"],
  [800, null, 2025, "bill"],
  [780, null, 2023, "bill"],
  [720, null, 2024, "bill"],
  [800, null, 2026, "bill"],
  [700, null, 2021, "memory"],
  [750, null, 2022, "bill"],
  [800, null, 2024, "bill"],
  [650, null, 2018, "bill"],
];
const ORDER = [15, 3, 9, 12, 0, 18, 5, 21, 7, 13, 16, 1, 11, 6, 19, 2, 14, 8, 20, 4, 17, 10, 22];

const FAR = [
  [350, 260, 2020],
  [600, null, 2021],
  [420, 350, 2019],
  [700, null, 2024],
  [300, 210, 2015],
  [500, 440, 2023],
  [650, null, 2022],
  [380, 300, 2018],
  [800, null, 2025],
  [450, null, 2016],
  [320, 240, 2022],
  [560, 510, 2024],
];

export function proposalVillage() {
  const near = ORDER.map((k, i) => {
    const [depthFt, waterFt, year, source] = NEAR[k];
    return {
      id: `s${i + 1}`,
      depthFt,
      waterFt,
      year,
      source,
      sample: true,
      ...spread(i, ORDER.length, 0.12, 0.92, 0.4),
    };
  });
  const far = FAR.map(([depthFt, waterFt, year], i) => ({
    id: `f${i + 1}`,
    depthFt,
    waterFt,
    year,
    source: "bill",
    sample: true,
    ...spread(i, FAR.length, 1.3, 3.5, 1.1),
  }));
  return {
    plot: { ...PLOT },
    records: [...near, ...far],
    prior: START_FIGURES.annamayya.chance200,
  };
}

/** A new village with no bills, and the same village after a few have been collected. */
export function newVillage(bills = 0) {
  const v = proposalVillage();
  return { ...v, records: v.records.slice(0, bills) };
}
