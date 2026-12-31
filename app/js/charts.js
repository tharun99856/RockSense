// Small SVG charts for the test results. Blue is always the water estimate, rust is always the comparison.
const escapeHtml = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
const percent = (x) => Math.round(x * 100);

/** Predicted against actual. Points on the line are honest chances. */
export function honestChart(rows) {
  const width = 420;
  const height = 300;
  const left = 48;
  const bottom = 44;
  const max = 0.4;
  const x = (v) => left + (v / max) * (width - left - 16);
  const y = (v) => height - bottom - (v / max) * (height - bottom - 14);
  const ticks = [0, 0.1, 0.2, 0.3, 0.4];
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Predicted chance against what happened. All ten groups sit close to the line.">
    ${ticks.map((t) => `<line x1="${left}" x2="${width - 16}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${left - 8}" y="${y(t) + 4}" text-anchor="end">${percent(t)}%</text><text x="${x(t)}" y="${height - bottom + 18}" text-anchor="middle">${percent(t)}%</text>`).join("")}
    <line x1="${x(0)}" y1="${y(0)}" x2="${x(max)}" y2="${y(max)}" class="ref"/><text x="${x(0.3)}" y="${y(0.34)}" text-anchor="end">perfectly honest</text>
    ${rows.map((r) => `<circle cx="${x(r.said)}" cy="${y(r.happened)}" r="5" class="est"/><circle cx="${x(r.said)}" cy="${y(r.happened)}" r="14" class="hit" tabindex="0" data-tip="${escapeHtml(`Said ${(r.said * 100).toFixed(1)}%, happened ${(r.happened * 100).toFixed(1)}%`)}"/>`).join("")}
    <text x="${(left + width) / 2}" y="${height - 6}" text-anchor="middle">What the model said</text><text transform="translate(12 ${(height - bottom) / 2}) rotate(-90)" text-anchor="middle">What happened</text></svg>`;
}

/** Bills collected against improvement, for the closest bills and for random ones. */
export function coldChart(points) {
  const width = 420;
  const height = 300;
  const left = 52;
  const bottom = 44;
  const right = 84;
  const max = 2.4;
  const x = (v) => left + (v / 50) * (width - left - right);
  const y = (v) => height - bottom - (v / max) * (height - bottom - 14);
  const line = (key) =>
    points
      .map(
        (p, i) => `${i ? "L" : "M"}${x(p.bills).toFixed(1)} ${y(Math.max(0, p[key])).toFixed(1)}`,
      )
      .join("");
  const last = points.at(-1);
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Improvement over the public figure as bills are collected. The closest bills help sooner than random ones.">
    ${[0, 0.8, 1.6, 2.4].map((t) => `<line x1="${left}" x2="${width - right}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${left - 8}" y="${y(t) + 4}" text-anchor="end">${t}%</text>`).join("")}
    ${[0, 10, 20, 30, 40, 50].map((t) => `<text x="${x(t)}" y="${height - bottom + 18}" text-anchor="middle">${t}</text>`).join("")}
    <path d="${line("model")}" class="line cmp"/><path d="${line("closest")}" class="line est"/>
    ${points.map((p) => ["closest", "model"].map((key) => `<circle cx="${x(p.bills)}" cy="${y(Math.max(0, p[key]))}" r="4" class="${key === "closest" ? "est" : "cmp"}"/><circle cx="${x(p.bills)}" cy="${y(Math.max(0, p[key]))}" r="12" class="hit" tabindex="0" data-tip="${p.bills} ${key === "closest" ? "closest" : "random"} bills: ${p[key].toFixed(1)}% better"/>`).join("")).join("")}
    <text x="${width - right + 8}" y="${y(last.closest) - 2}" class="lab">closest</text><text x="${width - right + 8}" y="${y(last.model) + 14}" class="lab">random</text>
    <text x="${(left + width - right) / 2}" y="${height - 6}" text-anchor="middle">Bills collected</text></svg>`;
}

/** Horizontal bars. `rows`: [{ name, value, text, kind }] */
export function bars(rows, max, label) {
  return `<div class="bars" role="img" aria-label="${escapeHtml(label)}">${rows.map((r) => `<div class="b"><span class="bn">${escapeHtml(r.name)}</span><span class="bt"><i class="${r.kind ?? "est"}" style="width:${((100 * Math.max(0, r.value)) / max).toFixed(1)}%"></i></span><span class="bv">${escapeHtml(r.text)}</span></div>`).join("")}</div>`;
}
