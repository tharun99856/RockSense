// Turns the text read from a bill photo into numbers, then works the bill out again to check it.
import { costTo } from "./engine.js";

// Letters that text readers commonly return in place of digits.
const LOOKS_LIKE = {
  O: "0",
  o: "0",
  Q: "0",
  D: "0",
  U: "0",
  l: "1",
  I: "1",
  i: "1",
  "|": "1",
  Z: "2",
  z: "2",
  S: "5",
  s: "5",
  G: "6",
  b: "6",
  B: "8",
};
const DIGIT_LIKE = "0-9OoQDUlIi|ZzSsGbB";
const NUMBER = new RegExp(`(?<![A-Za-z0-9])[${DIGIT_LIKE}][${DIGIT_LIKE}.,]*(?![A-Za-z0-9])`, "g");
const toNumber = (s) => {
  const digits = [...s]
    .map((letter) => LOOKS_LIKE[letter] ?? letter)
    .join("")
    .replace(/[^0-9]/g, "");
  return digits ? +digits : null;
};

/** Every number in a piece of text. A run of letters only counts if it is at least two long, like "GOO" for 600. */
const numbers = (s) =>
  (s.match(NUMBER) ?? [])
    .filter((x) => /[0-9]/.test(x) || x.length > 1)
    .map(toNumber)
    .filter((x) => x != null);

/** Reads only the figures the estimate needs. Names, phone numbers and addresses are never picked out. */
export function parseBill(text) {
  const bill = {
    depthFt: null,
    slabs: [],
    casingFt: null,
    casingPerFt: null,
    transport: null,
    total: null,
    year: null,
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^(name|phone|mobile|ph|cell|address|village)\b/i.test(line)) {
      continue;
    }

    const [left, right = ""] = line.split(/=(?!.*=)/);
    const yearMatch = line.match(/(20[0-9]{2})\b/);
    if (/^d[ao][tl]e/i.test(line)) {
      if (yearMatch) {
        bill.year = +yearMatch[1];
      }

      continue;
    }

    if (/dep[tl]h|d[rvn][i1l]+ed/i.test(line)) {
      bill.depthFt =
        numbers(line.replace(/^.*?(ed|h)\b\W*/i, "").replace(/f.?\s*$/i, ""))[0] ?? null;
      continue;
    }

    if (/ca[s5][il1]n[gq]/i.test(line)) {
      const n = numbers(left.replace(/^.*?n[gq]/i, ""));
      if (n.length >= 2) {
        bill.casingFt = n[0];
        bill.casingPerFt = n.at(-1);
        bill.casingAmount = numbers(right)[0] ?? null;
      }

      continue;
    }

    if (/^\W*tr[a-z]{3,}/i.test(line)) {
      bill.transport = numbers(line.replace(/^\W*tr[a-z]+/i, "")).at(-1) ?? null;
      continue;
    }

    if (/t[o0]ta[l1i|]/i.test(line)) {
      bill.total = numbers(line.replace(/^.*?t[o0]ta[l1i|]\s*(r[s5y])?/i, "")).at(-1) ?? null;
      continue;
    }

    const [range, rate] = left.split(/f.?(?=\s|@|©|$)/i);
    if (rate == null) {
      continue;
    }

    const to = numbers(range).at(-1);
    const perFoot = numbers(rate).at(-1);
    if (to && perFoot && to % 100 === 0) {
      bill.slabs.push([to, perFoot, numbers(right)[0] ?? null]);
    }
  }

  bill.slabs = bill.slabs.filter(([to], i) => !i || to > bill.slabs[i - 1][0]);
  return bill;
}

/** Each full line also shows its amount, so a rate can be recovered as amount / feet when the rate itself was misread.
 *  The last line is never repaired this way: its amount depends on the depth, which is the figure being checked. */
function variants(bill) {
  let list = [bill.slabs.map(([to, r]) => [to, r])];
  let from = 0;
  bill.slabs.forEach(([to, r, amount], i) => {
    const fromAmount = amount && i < bill.slabs.length - 1 ? amount / (to - from) : null;
    if (
      fromAmount &&
      fromAmount !== r &&
      Number.isInteger(fromAmount) &&
      fromAmount >= 20 &&
      fromAmount <= 2000
    ) {
      list = [...list, ...list.map((v) => v.map((x, k) => (k === i ? [to, fromAmount] : x)))];
    }

    from = to;
  });
  return list.map((slabs) => ({ ...bill, slabs }));
}

/** Rates written on this bill, continued with the area's usual rates for depths the bill does not mention. */
function ratesFor(bill, area) {
  const written = bill.slabs.filter(([, r]) => r >= 20 && r <= 2000);
  const deepest = written.length ? written.at(-1)[0] : 0;
  return { ...area, slabs: [...written, ...area.slabs.filter(([to]) => to > deepest)] };
}

export function calculate(bill, area) {
  const rates = ratesFor(bill, area);
  return (
    costTo(bill.depthFt, rates) +
    (bill.casingFt ?? 0) * (bill.casingPerFt ?? 0) +
    (bill.transport ?? 0)
  );
}

/** The line-by-line sum shown to the farmer. */
export function workings(bill, area) {
  const rates = ratesFor(bill, area);
  const rows = [];
  let from = 0;

  for (const [to, rate] of rates.slabs) {
    if (bill.depthFt <= from) {
      break;
    }

    const ft = Math.min(bill.depthFt, to) - from;
    rows.push({ from, to: from + ft, ft, rate, amount: ft * rate });
    from = to;
  }

  return rows;
}

/** Accepts a bill only if working it out again gives the written total. */
export function checkBill(bill, area) {
  if (!bill.depthFt || !bill.total || bill.depthFt < 30 || bill.depthFt > 2000) {
    return { ok: false, calculated: null, missing: true, bill };
  }

  const good = variants(bill).find((v) => calculate(v, area) === bill.total);
  return {
    ok: !!good,
    calculated: calculate(good ?? bill, area),
    missing: false,
    bill: good ?? bill,
  };
}

/** Page-reading modes tried in turn. The next one is only used when the bill has not passed the check. */
export const READINGS = ["6", "4"];

/** Fills gaps in one reading from another. A figure that was read is never overwritten. */
export function combine(main, other) {
  const merged = {
    ...other,
    ...Object.fromEntries(Object.entries(main).filter(([, v]) => v != null)),
  };
  if (main.casingFt == null) {
    Object.assign(merged, { casingFt: other.casingFt, casingPerFt: other.casingPerFt });
  }

  const slabs = new Map([...other.slabs, ...main.slabs].map((s) => [s[0], s]));
  merged.slabs = [...slabs.values()].sort((x, y) => x[0] - y[0]);
  return merged;
}

/** Reads with `readText(mode)` until a reading passes the check, trying each reading alone and then combined. */
export async function readBill(readText, area) {
  const seen = [];

  for (const mode of READINGS) {
    const bill = parseBill(await readText(mode));
    seen.push(bill);
    const tries = seen.length > 1 ? [bill, combine(seen[0], bill), combine(bill, seen[0])] : [bill];

    for (const t of tries) {
      const check = checkBill(t, area);
      if (check.ok) {
        return { ...check, readings: seen.length, first: seen[0] };
      }
    }
  }

  const bill = combine(seen[0], seen.at(-1));
  return { ...checkBill(bill, area), bill, readings: seen.length, first: seen[0] };
}
