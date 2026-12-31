// Compares what the driller bills with what the helper logged. It raises questions; it does not accuse anyone.
import { costTo } from "./engine.js";

export const ROD_FT = 20;
/** On 46,246 real wells the logged layers and the recorded depth agree within one rod 98.5% of the time
 *  (research/length_check.py), so a gap of more than one rod is worth asking about. */
export const ALLOWED_FT = ROD_FT;
/** Casing holds back soil and soft rock. This much further into hard rock is normal; more is worth a question. */
export const CASING_EXTRA_FT = 40;

export function checkLength(layers, { billedFt, casingFt }, rates) {
  const loggedFt = layers.at(-1)?.to ?? 0;
  if (!billedFt || !loggedFt) {
    return null;
  }

  const extraFt = billedFt - loggedFt;
  const firstHard = layers.find((l) => l.kind === "hard" || l.kind === "broken");
  const casingLimit = firstHard ? firstHard.from + CASING_EXTRA_FT : null;
  const casingOver = casingFt && casingLimit != null ? Math.max(0, casingFt - casingLimit) : 0;
  return {
    loggedFt,
    extraFt,
    rods: Math.ceil(billedFt / ROD_FT),
    kind: extraFt > ALLOWED_FT ? "long" : extraFt < -ALLOWED_FT ? "short" : "match",
    extraCost: extraFt > 0 ? costTo(billedFt, rates) - costTo(loggedFt, rates) : 0,
    hardFrom: firstHard?.from ?? null,
    casingOver,
  };
}
