// The screens. Each view returns HTML, and draw() puts the current one on the page.
import {
  SAMPLE_RATES,
  PARAMS,
  advise,
  bestStop,
  costTo,
  estimate,
  isWet,
  liveAdvice,
  distanceKm,
} from "./engine.js";
import { START_FIGURES } from "./district.js";
import { proposalVillage } from "./samples.js";
import { checkBill, workings } from "./bill.js";
import { Store } from "./store.js";
import { WORDS, fill } from "./words.js";
import { bars } from "./charts.js";
import { chanceBetween, layersFrom, readRock } from "./rock.js";
import { checkLength } from "./length.js";
import { resultsPage } from "./results-page.js";

const DEPTHS = [0, 200, 400, 600, 800];
const HUNDREDS = [0, 100, 200, 300, 400, 500, 600, 700, 800]; // the rock model looks 100 ft ahead
const RUSTY_PHOTO = 0.25; // a photo this brown ticks the rusty box; the helper can untick it. Not tested on real rock.
const rockModel = await (await fetch("data/rock-model.json")).json();
const THIS_YEAR = new Date().getFullYear();
const RATES = SAMPLE_RATES;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const escapeHtml = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const rupees = (n) => Math.round(n).toLocaleString("en-IN");
const outOfTen = (p) => (p > 0 && p < 0.05 ? "½" : String(Math.round(p * 10)));

const storage = (() => {
  try {
    localStorage.setItem("_t", "1");
    localStorage.removeItem("_t");
    return localStorage;
  } catch {
    const m = new Map();
    return {
      getItem: (k) => m.get(k) ?? null,
      setItem: (k, v) => m.set(k, v),
      removeItem: (k) => m.delete(k),
    };
  }
})();
const store = new Store(storage);
const village = proposalVillage();
const state = {
  lang: storage.getItem("rocksense-lang") === "te" ? "te" : "en",
  site: "sample",
  district: "annamayya",
  bills: 0,
  value: 250000,
  me: null,
  meNote: "",
  bill: null,
  drill: freshDrill(),
  note: {},
  results: null,
};

function freshDrill() {
  return {
    at: 0,
    rock: null,
    rust: false,
    billedFt: null,
    casingFt: null,
    demo: false,
    view: null, // which log entry is on screen; null means the latest
    mins: "",
    log: [],
    lock: null,
    started: false,
    brown: null,
    t0: null,
    ended: false,
  };
}

/** Words in the chosen language. `t` looks up one sentence and fills in its values. */
const words = () => WORDS[state.lang];
const t = (k, v) => fill(words()[k], v);

// ---------- the place being looked at ----------
const savedInSampleVillage = () => store.records.filter((r) => distanceKm(village.plot, r) < 5);

function chosenPlace() {
  const prior = START_FIGURES[state.district].chance200;
  if (state.site === "sample") {
    return {
      plot: village.plot,
      records: [...village.records, ...savedInSampleVillage()],
      prior: village.prior,
      name: t("sampleVillage"),
    };
  }

  if (state.site === "new") {
    return {
      plot: village.plot,
      records: village.records.slice(0, state.bills),
      prior,
      name: `${t("newVillage")}, ${START_FIGURES[state.district].name}`,
    };
  }

  return { plot: state.me, records: state.me ? store.records : [], prior, name: t("mine") };
}

function current() {
  const chosen = chosenPlace();
  return {
    ...chosen,
    est: estimate({
      plot: chosen.plot ?? { lat: 0, lon: 0 },
      records: chosen.records,
      edges: DEPTHS,
      prior: chosen.prior,
      nowYear: THIS_YEAR,
    }),
    est100: estimate({
      plot: chosen.plot ?? { lat: 0, lon: 0 },
      records: chosen.records,
      edges: HUNDREDS,
      prior: chosen.prior.flatMap((h) => [1 - Math.sqrt(1 - h), 1 - Math.sqrt(1 - h)]),
      nowYear: THIS_YEAR,
    }),
  };
}

// ---------- the cut-through of the ground ----------
function groundPicture(here, advice) {
  const near = here.records
    .filter((r) => distanceKm(here.plot, r) <= PARAMS.nearKm)
    .sort((a, b) => a.year - b.year);
  const bandHeight = 92;
  const fullWidth = 100;
  const count = near.length;
  const toPixels = (ft) => (ft / 200) * bandHeight;
  const step = fullWidth / count;
  const stop = advice.kind === "plan" ? advice.stopFt : null;
  const wells = near
    .map((r, i) => {
      const left = step * (i + 0.5);
      const end = toPixels(Math.min(r.depthFt, 800));
      const tip = t(isWet(r) ? "wellWet" : r.waterFt != null ? "wellGone" : "wellDry", {
        d: r.depthFt,
        y: r.year,
        w: r.waterFt,
      });
      return `<g class="well ${r.source === "memory" ? "mem" : ""}" style="--i:${i}"><line x1="${left}%" x2="${left}%" y1="0" y2="${end}" class="hole"/>
      ${r.waterFt != null ? `<circle cx="${left}%" cy="${toPixels(r.waterFt)}" r="5.5" class="${isWet(r) ? "wet" : "gone"}"/>` : `<rect x="${left}%" y="${end - 3}" width="11" height="3.5" transform="translate(-5.5 0)" class="dry"/>`}
      <rect x="${step * i}%" y="0" width="${step}%" height="${end + 8}" class="hit" tabindex="0" role="img" aria-label="${escapeHtml(tip)}" data-tip="${escapeHtml(tip)}"/></g>`;
    })
    .join("");
  return `<section class="cut" aria-labelledby="cut-h"><h2 id="cut-h">${t("section")}</h2><p class="help">${t("sectionHelp")}</p>
    <div class="ground"><div class="surface"></div>
      <div class="bands">${here.est.bands
        .map(
          (
            b,
          ) => `<div class="band ${stop && b.from >= stop ? "below" : ""}"><span class="ft">${b.to} ${t("feet")}</span><span></span>
        <span class="facts"><b>${b.reached ? t("lookedFound", { f: b.found, n: b.reached }) : t("nobody")}</b><small>${t("chanceHere", { x: Math.round(b.chance * 100) })}</small><small>${t("drillCost", { c: rupees(costTo(b.to, RATES)) })}</small></span></div>`,
        )
        .join("")}</div>
      <svg class="wells" height="${toPixels(800) + 6}" width="100%">${wells}</svg>
      ${stop ? `<div class="stopline" style="top:${toPixels(stop) + 14}px"><span>${t("stopTag")}</span></div>` : ""}
    </div>
    <p class="legend"><span><i class="k wet"></i>${t("legendWet")}</span>${near.some((r) => r.waterFt != null && !isWet(r)) ? `<span><i class="k gone"></i>${t("legendGone")}</span>` : ""}<span><i class="k dry"></i>${t("legendDry")}</span><span><i class="k mem"></i>${t("legendMemory")}</span></p><p class="help">${t("apart")}</p></section>`;
}

/** The advice as plain sentences. The screen, the print-out and the voice all use these same lines. */
function adviceLines(here, advice) {
  const { est } = here;
  const lines = [];
  if (advice.kind === "not-enough") {
    lines.push(t("haveRecords", { n: est.nearCount }));
    if (est.nearCount > 0 && est.nearCount < 3) {
      lines.push(t("hidden"));
    }

    return { head: t("notEnough"), lines };
  }

  if (est.level === "some") {
    lines.push(t("early", { n: est.nearCount }));
  }

  lines.push(t("nearFound", { found: est.nearFound, n: est.nearCount }));
  if (advice.kind === "avoid") {
    lines.push(
      t("avoidWhy", { ft: 800, x: outOfTen(advice.chance), c: rupees(advice.costAll) }),
      t("promise"),
    );
    return { head: t("avoid"), lines };
  }

  lines.push(
    t("chanceBy", { ft: advice.stopFt, x: outOfTen(advice.chance) }),
    t("costBy", { ft: advice.stopFt, c: rupees(advice.cost) }),
  );
  if (advice.nextFt) {
    const values = {
      n: advice.nextReached,
      f: advice.nextFound,
      a: advice.stopFt,
      b: advice.nextFt,
      c: rupees(advice.nextCost),
    };
    lines.push(
      t(
        !advice.nextReached
          ? "deeperNobody"
          : (advice.nextReached === 1 ? "deeperOne" : "deeper") +
              (advice.nextFound ? "Some" : "None"),
        values,
      ),
      t("more", values),
    );
  }

  lines.push(t("promise"));
  return { head: t("plan", { ft: advice.stopFt }), lines };
}

function districtCard() {
  const district = START_FIGURES[state.district];
  let dry = 1;
  const rows = district.chance200.map((h, i) => {
    dry *= 1 - h;
    return {
      name: `${DEPTHS[i + 1]} ${t("feet")}`,
      value: 1 - dry,
      text: `${Math.round(100 * (1 - dry))}%`,
      kind: "grey",
    };
  });
  return `<section class="card"><h2>${t("districtTitle")}</h2><p>${t("districtLead", { name: district.name })}</p><p class="help">${t("districtChance")}</p>${bars(rows, 0.6, t("districtChance"))}
    <p class="help">${escapeHtml(district.note)} ${t("districtSource")} ${escapeHtml(district.source)}.</p>${district.warning ? `<p class="warn">${escapeHtml(district.warning)}</p>` : ""}</section>`;
}

/** What the rock changed, in the model's own numbers. */
function rockCard({ read, at }) {
  if (!read) {
    return at < 100 ? `<section class="card"><h2>${t("aiTitle")}</h2><p>${t("aiEarly")}</p></section>` : "";
  }

  const percent = (x) => Math.round(100 * x) + "%";
  const why = read.reasons;
  const said = (r) => (Math.abs(r.points) < 0.1 ? "aiSame" : r.points > 0 ? "aiUp" : "aiDown");
  return `<section class="card ai"><h2>${t("aiTitle")}</h2><p>${t("aiNext", { a: at, b: at + 100 })}</p>
    ${bars(
      [
        { name: t("aiNear"), value: read.area, text: percent(read.area), kind: "grey" },
        { name: t("aiRock"), value: read.chance, text: percent(read.chance) },
      ],
      0.4,
      t("aiNext", { a: at, b: at + 100 }),
    )}
    <ul class="why">${
      why.length
        ? why
            .map((r) => `<li>${t(said(r), { r: words().clues[r.name], x: Math.abs(r.points).toFixed(1) })}</li>`)
            .join("")
        : `<li>${t("aiPlain")}</li>`
    }</ul><p class="help">${t("aiLimit")}</p></section>`;
}

/** The hole so far, drawn to scale, with the next 100 feet as the question still open. */
function holePicture(log) {
  const layers = layersFrom(log);
  const last = log.at(-1);
  const read = last.read;
  const end = (layers.at(-1)?.to ?? 0) + (read ? 100 : 0);
  const scale = Math.min(0.75, 520 / Math.max(end, 1));
  const height = (ft) => Math.max(26, ft * scale);
  return `<section class="cut"><h2>${t("holeTitle")}</h2><div class="hole-pic"><div class="surface"></div>
    ${layers
      .map(
        (l) =>
          `<div class="layer ${l.kind} ${l.rust ? "rusty" : ""}" style="height:${height(l.to - l.from)}px"><span class="ft">${l.to} ${t("feet")}</span><b>${words().rocks[l.kind]}${l.rust ? ", " + t("rustShort") : ""}</b></div>`,
      )
      .join("")}
    ${read ? `<div class="layer next" style="height:${height(100)}px"><span class="ft">${last.at + 100} ${t("feet")}</span><b>${t("nextBand", { x: Math.round(100 * read.chance) })}</b></div>` : ""}</div></section>`;
}

function lengthCard(rig) {
  return `<section class="card"><h2>${t("lenTitle")}</h2><p class="help">${t("lenLead")}</p>
    <div class="fields"><label>${t("lenBilled")}<input inputmode="numeric" data-len="billedFt" value="${rig.billedFt ?? ""}"></label><label>${t("lenCasing")}<input inputmode="numeric" data-len="casingFt" value="${rig.casingFt ?? ""}"></label></div>
    <div id="len">${lengthResult(rig)}</div></section>`;
}

function lengthResult(rig) {
  const r = checkLength(layersFrom(rig.log), rig, RATES);
  if (!r) {
    return "";
  }

  const v = {
    b: rig.billedFt,
    l: r.loggedFt,
    x: Math.abs(r.extraFt),
    c: rupees(r.extraCost),
    r: r.rods,
    h: r.hardFrom,
    k: rig.casingFt,
  };
  const head = { long: "lenLong", short: "lenShort", match: "lenMatch" }[r.kind];
  return `<p class="verdict ${r.kind === "match" ? "ok" : "no"}">${t(head, v)}</p>${r.kind === "match" ? "" : `<p>${t("lenRods", v)}</p>`}${r.casingOver ? `<p class="warn">${t("lenCasingAsk", v)}</p>` : ""}`;
}

const SAY = { continue: "cont", stop: "stop", water: "water", "not-enough": "notEnough" };

function logTable(log) {
  return `<section class="logbox"><h2>${t("log")}</h2><table><thead><tr><th>${t("logDepth")}</th><th>${t("logRock")}</th><th>${t("logSay")}</th></tr></thead><tbody>${log
    .map(
      (l) =>
        `<tr><td>${l.at} ${t("feet")}</td><td>${l.rock ? words().rocks[l.rock] : ""}${l.rust ? ", " + t("rustShort") : ""}${l.mins ? `<br><small>${t("min", { x: escapeHtml(l.mins) })}</small>` : ""}</td><td><b>${t(SAY[l.kind])}</b></td></tr>`,
    )
    .join("")}</tbody></table></section>`;
}

const todoCard = () =>
  `<section class="card"><h2>${t("todoTitle")}</h2><ol class="todo">${words()
    .todo.map((x) => `<li>${x}</li>`)
    .join("")}</ol></section>`;

const views = {
  before() {
    const lakh = state.value / 1e5;
    return `<form class="controls">
      <label>${t("place")}<select data-set="site">${[
        ["sample", "sampleVillage"],
        ["new", "newVillage"],
        ["mine", "mine"],
      ]
        .map(
          ([v, k]) => `<option value="${v}" ${state.site === v ? "selected" : ""}>${t(k)}</option>`,
        )
        .join("")}</select></label>
      ${
        state.site !== "sample"
          ? `<label>${t("district")}<select data-set="district">${Object.entries(START_FIGURES)
              .map(
                ([k, d]) =>
                  `<option value="${k}" ${state.district === k ? "selected" : ""}>${d.name}</option>`,
              )
              .join("")}</select></label>`
          : ""
      }
      ${state.site === "new" ? `<label>${t("collected")}: <output id="nb">${state.bills}</output><input type="range" min="0" max="23" value="${state.bills}" data-live="bills"></label>` : ""}
      ${state.site === "mine" ? `<div class="inline"><button type="button" class="quiet" data-act="locate">${t("myPlace")}</button><span class="help">${escapeHtml(state.meNote)}</span></div>` : ""}
      <label>${t("worth")} <output id="wv">${t("lakh", { x: lakh })}</output><input type="range" min="100000" max="500000" step="25000" value="${state.value}" data-live="value"></label>
      <p class="help">${t("worthHelp")}</p></form><div id="out">${this.advice()}</div>`;
  },
  advice() {
    if (state.site === "mine" && !state.me) {
      return `<div class="advice none"><h1>${t("myPlaceNeeded")}</h1></div>${districtCard()}`;
    }

    const here = current();
    const advice = advise(here.est, { rates: RATES, value: state.value });
    const { head, lines } = adviceLines(here, advice);
    return `<div class="two ${advice.kind === "not-enough" ? "thin" : ""}"><div class="advice ${advice.kind}"><h1>${head}</h1>${lines.map((l) => `<p>${l}</p>`).join("")}
      <div class="inline noprint"><button type="button" data-act="listen">${t("listen")}</button><button type="button" class="quiet" data-act="print">${t("print")}</button></div><p class="help" id="voice"></p></div>
      ${advice.kind === "not-enough" ? `<div>${districtCard()}${todoCard()}</div>` : groundPicture(here, advice)}</div>`;
  },

  bill() {
    const entry = (state.bill ??= { advice: false, testing: false, step: 0 });
    if (entry.saved) {
      return `<div class="advice plan narrow"><h1>${t("saved")} <span class="code">${entry.saved}</span></h1><p>${t("savedHelp")}</p><button type="button" data-act="another">${t("another")}</button></div>`;
    }

    return `<div class="narrow"><section class="card"><h2>${t("consentTitle")}</h2><p class="help">${t("consentLead")}</p><p class="say">${t("consentWhat")}</p><p class="say">${t("consentAfter")}</p>
      <button type="button" class="quiet" data-act="listen-consent">${t("listen")}</button><p class="help" id="voice"></p>
      <label class="tick"><input type="checkbox" data-consent="advice" ${entry.advice ? "checked" : ""}>${t("consentAdvice")}</label>
      <label class="tick"><input type="checkbox" data-consent="testing" ${entry.testing ? "checked" : ""}>${t("consentTesting")}</label></section>
      ${entry.advice ? this.billRead(entry) : `<p class="help">${t("needConsent")}</p>`}</div>`;
  },
  billRead(entry) {
    const memory = entry.source === "memory";
    return `<section class="card"><h2>${t("billTitle")}</h2><p class="help">${t("billLead")}</p>
      <div class="inline"><label class="button">${t("takePhoto")}<input type="file" accept="image/*" data-file="bill" class="vh"></label>
      <button type="button" class="quiet" data-act="sample-good">${t("sampleGood")}</button><button type="button" class="quiet" data-act="sample-bad">${t("sampleBad")}</button><button type="button" class="quiet" data-act="no-bill">${t("noBill")}</button></div>
      <p id="reading" role="status">${entry.busy ? t("reading") + "…" : entry.failed ? t("readFail") : ""}</p>
      ${entry.url ? `<img src="${entry.url}" alt="" class="photo">` : ""}
      ${entry.f ? `<div class="fields">${field("depthFt", "depth", entry.f)}${memory ? "" : field("casingFt", "casingFt", entry.f) + field("casingPerFt", "casingRate", entry.f) + field("transport", "transport", entry.f) + field("total", "total", entry.f)}${field("year", "year", entry.f)}</div>${memory ? "" : `<div id="check">${this.check(entry.f)}</div>`}` : ""}</section>
      <div id="after">${this.billAfter(entry)}</div>`;
  },
  check(figures) {
    const result = checkBill(figures, RATES);
    if (result.missing) {
      return `<p class="verdict no">${t("missing")}</p>`;
    }

    const rows = workings(result.bill, RATES);
    return `<h3>${t("checkTitle")}</h3><table><thead><tr><th>${t("item")}</th><th class="r">${t("amount")}</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr><td>${t("lineDrill", { a: r.from ? r.from + 1 : 0, b: r.to })}<input class="rate" inputmode="numeric" aria-label="₹" data-rate="${i}" value="${r.rate}"></td><td class="r">₹${rupees(r.amount)}</td></tr>`).join("")}
      ${figures.casingFt ? `<tr><td>${t("casing", { n: figures.casingFt, r: figures.casingPerFt })}</td><td class="r">₹${rupees(figures.casingFt * figures.casingPerFt)}</td></tr>` : ""}${figures.transport ? `<tr><td>${t("transport")}</td><td class="r">₹${rupees(figures.transport)}</td></tr>` : ""}
      <tr class="sum"><td>${t("calculated")}</td><td class="r">₹${rupees(result.calculated)}</td></tr><tr class="sum"><td>${t("written")}</td><td class="r">₹${rupees(figures.total)}</td></tr></tbody></table>
      <p class="verdict ${result.ok ? "ok" : "no"}">${result.ok ? t("matches") : t("differs", { c: rupees(Math.abs(result.calculated - figures.total)) })}</p>`;
  },
  billAfter(entry) {
    if (!entry.f || !(entry.source === "memory" ? entry.f.depthFt : checkBill(entry.f, RATES).ok)) {
      return "";
    }

    return `<section class="card"><h2>${t("resultTitle")}</h2><fieldset><legend>${t("foundQ")}</legend>${radio("wet", "yes", t("yes"), entry)}${radio("wet", "no", t("no"), entry)}</fieldset>
      ${entry.wet === "yes" ? `<div class="fields">${field("waterFt", "waterAt", entry.f)}</div><fieldset><legend>${t("stillQ")}</legend>${radio("still", "yes", t("yes"), entry)}${radio("still", "no", t("no"), entry)}</fieldset>` : ""}
      <fieldset><legend>${t("whereQ")}</legend>${radio("where", "sample", t("whereSample"), entry)}${radio("where", "here", t("whereHere"), entry)}</fieldset>
      <button type="button" data-act="save-bill" ${entry.where && (entry.wet === "no" || (entry.wet && entry.still)) ? "" : "disabled"}>${t("save")}</button><p class="verdict no" role="alert">${escapeHtml(entry.error ?? "")}</p></section>`;
  },

  drill() {
    const here = current();
    const advice = advise(here.est, { rates: RATES, value: state.value });
    const rig = state.drill;
    if (!rig.started) {
      return `<div class="narrow"><section class="card"><h1>${words().tabs.drill}</h1><p>${t("drillLead", { place: escapeHtml(here.name) })}</p><p class="help">${t("safe")}</p>
      <div class="inline"><button type="button" data-act="lock">${t("lock")}</button><button type="button" class="quiet" data-act="play">${t("playSample")}</button></div></section></div>`;
    }

    const lock = rig.lock?.stopFt
      ? t("locked", { ft: rig.lock.stopFt, x: outOfTen(rig.lock.chance) })
      : t("lockedNone");
    const seen = rig.view == null ? rig.log : rig.log.slice(0, rig.view + 1);
    const last = seen.at(-1);
    return `${rig.demo ? `<section class="hero"><h1>${t("heroTitle")}</h1><p>${t("heroLead")}</p><div class="inline"><span class="tag">${t("demoNote")}</span><button type="button" class="quiet" data-act="own">${t("startOwn")}</button></div></section>` : ""}
      ${rig.log.length > 1 ? `<div class="steps" role="group" aria-label="${t("stepTo")}"><span>${t("stepTo")}</span>${rig.log.map((l, i) => `<button type="button" class="quiet" data-view="${i}" aria-pressed="${l === last}">${l.at}</button>`).join("")}</div>` : ""}
      <div class="two drill"><div>${rig.demo ? "" : `<p class="lockline">${lock}</p>`}
      ${last ? `<div class="advice ${last.kind}" aria-live="polite"><p class="at">${t("atDepth", { ft: last.at })}</p><h2 class="big">${t(SAY[last.kind])}</h2>${last.lines.map((l) => `<p>${l}</p>`).join("")}</div>${rockCard(last)}` : ""}
      ${rig.ended ? `<p class="verdict ok">${t("endSaved")}</p>` : this.entry(rig)}
      <p class="help">${t("safe")}</p></div>
      <div>${rig.log.length ? holePicture(seen) + lengthCard(rig) + logTable(rig.log) : ""}</div></div>`;
  },
  entry(rig) {
    return `<section class="card"><h2>${t("nextEntry")}</h2><div class="depth"><span>${t("nowAt")}</span><input inputmode="numeric" data-drill="at" value="${rig.at}" aria-label="${t("nowAt")}"><span>${t("feet")}</span><button type="button" class="quiet" data-act="rod">${t("addRod")}</button></div>
      <fieldset class="rocks"><legend>${t("rock")}</legend>${Object.entries(words().rocks)
        .map(
          ([k, v]) =>
            `<label class="tick"><input type="radio" name="rock" data-rock="${k}" ${rig.rock === k ? "checked" : ""}><i class="chip ${k}"></i>${v}</label>`,
        )
        .join("")}</fieldset>
      <label class="tick"><input type="checkbox" data-rust ${rig.rust ? "checked" : ""}><i class="chip rusty"></i>${t("rust")}</label>
      <label class="button quiet">${t("rockPhoto")}<input type="file" accept="image/*" capture="environment" data-file="rock" class="vh"></label>${rig.brown != null ? `<p class="help">${t(rig.brown >= RUSTY_PHOTO ? "brownYes" : "brownNo", { x: Math.round(rig.brown * 100) })}</p>` : ""}
      <div class="inline"><button type="button" class="quiet" data-act="timer">${rig.t0 ? t("timerStop") : t("timerStart")}</button><label class="mins">${t("minutes")}<input inputmode="decimal" data-drill="mins" value="${rig.mins}"></label></div>
      <p><button type="button" data-act="tell">${t("tell")}</button></p></section>
      ${rig.demo ? "" : `<section class="card"><h2>${t("endTitle")}</h2><div class="inline"><button type="button" class="quiet" data-act="end-wet">${t("endWater")}</button><button type="button" class="quiet" data-act="end-dry">${t("endDry")}</button></div></section>`}`;
  },

  records() {
    const sourceNames = words().sources;
    const describe = (r) =>
      t("recLine", {
        d: r.depthFt,
        r: r.waterFt == null ? t("recDry") : t(isWet(r) ? "recWet" : "recGone", { w: r.waterFt }),
        y: r.year,
        s: sourceNames[r.source],
      });
    return `<div class="cols"><div>
      <section class="card"><h1>${t("recTitle")}</h1>${store.records.length ? `<ul class="recs">${store.records.map((r) => `<li><span class="code">${r.id}</span> ${describe(r)}${r.uses.testing ? ", " + t("testingToo") : ""}</li>`).join("")}</ul>` : `<p>${t("recNone")}</p>`}</section>
      <section class="card"><h2>${t("delTitle")}</h2><p class="help">${t("delHelp")}</p><div class="inline"><input id="delcode" class="codein" autocomplete="off" maxlength="9" aria-label="${t("code")}" placeholder="ABC-234"><button type="button" data-act="delete">${t("del")}</button></div><p role="status">${escapeHtml(state.note.del ?? "")}</p></section>
      <section class="card"><h2>${t("passTitle")}</h2><p class="help">${t("passHelp")}</p><div class="inline"><button type="button" class="quiet" data-act="export">${t("exportAdvice")}</button><button type="button" class="quiet" data-act="export-test">${t("exportTesting")}</button><label class="button quiet">${t("importFile")}<input type="file" accept="application/json,.json" data-file="import" class="vh"></label></div><p role="status">${escapeHtml(state.note.pass ?? "")}</p></section>
      <section class="card"><h2>${t("predTitle")}</h2>${store.predictions.length ? `<ul class="recs">${store.predictions.map((p) => `<li>${p.stopFt ? t("predSaid", { ft: p.stopFt, x: outOfTen(p.chance) }) : t("notEnough")}. ${p.result ? (p.result.waterFt == null ? `${p.result.depthFt} ${t("feet")}, ${t("recDry")}` : t("recWet", { w: p.result.waterFt })) : t("predOpen")}</li>`).join("")}</ul>` : `<p>${t("predNone")}</p>`}</section></div>
      <div><section class="card"><h2>${t("promisesTitle")}</h2><dl>${words()
        .promises.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`)
        .join("")}</dl></section>
      <section class="card"><button type="button" class="danger" data-act="erase">${state.note.sure ? t("eraseSure") : t("eraseAll")}</button><p role="status">${escapeHtml(state.note.erase ?? "")}</p></section></div></div>`;
  },

  tests() {
    if (!state.results) {
      loadResults();
      return "<p>Loading…</p>";
    }

    return resultsPage(state.results);
  },
};
const field = (k, label, f) =>
  `<label>${t(label)}<input inputmode="numeric" data-f="${k}" value="${f[k] ?? ""}"></label>`;
const radio = (name, v, label, b) =>
  `<label class="tick"><input type="radio" name="${name}" value="${v}" data-pick="${name}" ${b[name] === v ? "checked" : ""}>${label}</label>`;

// ---------- drawing ----------
const tab = () => (location.hash.slice(1) in WORDS.en.tabs ? location.hash.slice(1) : "drill");

function draw(focus) {
  document.documentElement.lang = state.lang;
  $("#name").textContent = t("name");
  document.title = `${words().tabs[tab()]} | ${t("name")}`;
  $$("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.lang === state.lang));
  $("#tabs").innerHTML = Object.entries(words().tabs)
    .map(([k, v]) => `<a href="#${k}" ${k === tab() ? 'aria-current="page"' : ""}>${v}</a>`)
    .join("");
  $("#tabs [aria-current]").scrollIntoView({ block: "nearest", inline: "center" });
  $("#main").innerHTML = views[tab()]();
  $("#main").className = tab();
  $("#foot").textContent = t("foot");
  if (focus) {
    scrollTo(0, 0);
    $("#main").focus({ preventScroll: true });
  }
}

async function loadResults() {
  state.results = await (await fetch("data/results.json")).json();
  if (tab() === "tests") {
    draw();
  }
}

function speak(lines) {
  const out = $("#voice");
  const synth = globalThis.speechSynthesis;
  if (!synth) {
    return;
  }

  const language = state.lang === "te" ? "te" : "en";
  const voices = synth.getVoices().filter((x) => x.lang.toLowerCase().startsWith(language));
  if (state.lang === "te" && !voices.length) {
    out.textContent = t("noVoice");
    return;
  }

  synth.cancel();
  const speech = new SpeechSynthesisUtterance(lines.join(" "));
  speech.lang = language + "-IN";
  speech.voice = voices.find((x) => x.lang.includes("IN")) ?? voices[0] ?? null;
  speech.rate = 0.9;
  synth.speak(speech);
}

// ---------- reading a bill ----------
async function useBill(blob) {
  const entry = state.bill;
  if (entry.url) {
    URL.revokeObjectURL(entry.url);
  }

  Object.assign(entry, {
    url: URL.createObjectURL(blob),
    busy: true,
    failed: false,
    f: null,
    source: "bill",
    wet: null,
    still: null,
    where: null,
    error: "",
  });
  draw();

  try {
    const { readPhoto } = await import("./reader.js");
    const reading = await readPhoto(blob, RATES, (s, p) => {
      const status = $("#reading");
      if (status && entry.busy) {
        status.textContent = `${t("reading")}… ${s === "recognizing text" ? Math.round(p * 100) + "%" : ""}`;
      }
    });
    entry.f = reading.bill;
    entry.failed = !reading.bill.depthFt && !reading.bill.total;
  } catch (e) {
    console.error(e);
    entry.failed = true;
    entry.f = {
      depthFt: null,
      slabs: [],
      casingFt: null,
      casingPerFt: null,
      transport: null,
      total: null,
      year: null,
    };
  }

  entry.busy = false;
  if (state.bill === entry && tab() === "bill") {
    draw();
  }
}

const askLocation = () =>
  new Promise((res, rej) =>
    navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(
          (p) => res({ lat: p.coords.latitude, lon: p.coords.longitude }),
          rej,
          { enableHighAccuracy: true, timeout: 15000 },
        )
      : rej(new Error("none")),
  );

// ---------- while drilling ----------
function addToLog({ at, rock, rust = false, mins = "", water = false }) {
  const { est, est100 } = current();
  const options = { rates: RATES, value: state.value };
  const advice = liveAdvice(est, { atFt: at, rock, water }, options);
  const entry = { at, rock, rust, mins };
  // The rock may change the decision only where there are enough nearby borewells to give advice at all.
  const read = ["continue", "stop"].includes(advice.kind)
    ? readRock(rockModel, est100.bands, [...state.drill.log, entry], at)
    : null;
  if (read) {
    const best = bestStop(read.bands, { ...options, fromFt: at });
    advice.kind = best.stopFt > at ? "continue" : "stop";
    advice.stopFt = best.stopFt;
    advice.chanceBelow = advice.nextFt ? chanceBetween(read.bands, at, advice.nextFt) : 0;
  }

  const lines = [];
  const values = {
    a: at,
    b: advice.nextFt,
    c: rupees(advice.nextCost ?? 0),
    n: advice.wentDeeper,
    f: advice.foundDeeper,
    ft: advice.stopFt,
    x: Math.round(100 * (advice.chanceBelow ?? 0)),
  };
  if (advice.kind === "continue") {
    lines.push(t("contNormal", values));
    if (advice.foundDeeper) {
      lines.push(t("contSome", { ...values, a: est.bands.find((b) => b.to > at).from }));
    }

    if (rock === "broken") {
      lines.push(t("contBroken"));
    }
  }

  if (advice.kind === "stop") {
    if (advice.nextFt) {
      lines.push(
        t("stopWhy", values),
        advice.wentDeeper
          ? t(
              (advice.wentDeeper === 1 ? "stopOne" : "stop") +
                (advice.foundDeeper ? "Some" : "None"),
              values,
            )
          : t("deeperNobody", values),
        t("stopMiss", values),
      );
    } else {
      lines.push(t("stopEnd"));
    }

    if (rock === "broken") {
      lines.push(t("contBroken"));
    }
  }

  if (advice.kind === "not-enough") {
    lines.push(t("drillNotEnough"));
  }

  state.drill.view = null;
  state.drill.log.push({ ...entry, kind: advice.kind, lines, read });
}

function startDrilling(demo = false) {
  const { est } = current();
  const advice = advise(est, { rates: RATES, value: state.value });
  state.drill = {
    ...freshDrill(),
    started: true,
    lock: demo
      ? { stopFt: advice.stopFt, chance: advice.chance }
      : store.predict({ stopFt: advice.stopFt, chance: advice.chance ?? null }),
  };
}

/** The made-up borewell shown to a first-time visitor. The chances and advice are worked out live by the model. */
function playExample() {
  state.site = "sample";
  state.value = 250000;
  startDrilling(true);
  [
    [40, "soil", false, ""],
    [100, "weathered", true, 5],
    [300, "hard", false, 13],
    [400, "hard", false, 14],
    [500, "broken", true, 9],
    [600, "hard", false, 15],
  ].forEach(([at, rock, rust, mins]) => addToLog({ at, rock, rust, mins }));
  Object.assign(state.drill, { at: 600, rock: "hard", demo: true, billedFt: 700, casingFt: 100 });
}

function download(name, data) {
  const link = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }),
    ),
    download: name,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

const actions = {
  listen() {
    const here = current();
    const advice = adviceLines(here, advise(here.est, { rates: RATES, value: state.value }));
    speak([advice.head + ".", ...advice.lines]);
  },
  "listen-consent"() {
    speak([t("consentWhat"), t("consentAfter")]);
  },
  print() {
    print();
  },
  async locate() {
    try {
      state.me = await askLocation();
      state.meNote = t("myPlaceSet");
    } catch {
      state.meNote = t("myPlaceFail");
    }

    draw();
  },
  async "sample-good"() {
    await useBill(await (await fetch("data/bill-good.jpg")).blob());
  },
  async "sample-bad"() {
    await useBill(await (await fetch("data/bill-wrong-sum.jpg")).blob());
  },
  "no-bill"() {
    Object.assign(state.bill, {
      source: "memory",
      url: null,
      failed: false,
      f: { depthFt: null, year: null, slabs: [] },
      wet: null,
      still: null,
      where: null,
    });
    draw();
  },
  another() {
    state.bill = null;
    draw(true);
  },
  async "save-bill"() {
    const b = state.bill;

    try {
      const where =
        b.where === "sample"
          ? village.plot
          : await askLocation().catch(() => {
              throw new Error(t("myPlaceFail"));
            });
      if (b.wet === "yes" && !b.f.waterFt) {
        throw new Error(t("waterAt") + "?");
      }

      const r = store.add({
        depthFt: b.f.depthFt,
        waterFt: b.wet === "yes" ? b.f.waterFt : null,
        still: b.wet === "yes" ? b.still === "yes" : null,
        year: b.f.year,
        source: b.source,
        ...where,
        uses: { advice: b.advice, testing: b.testing },
      });
      if (b.url) {
        URL.revokeObjectURL(b.url);
      }

      state.bill = { saved: r.id };
    } catch (e) {
      b.error = e.message;
    }

    draw();
  },
  lock() {
    startDrilling();
    draw(true);
  },
  play() {
    playExample();
    draw(true);
  },
  own() {
    state.drill = freshDrill();
    draw(true);
  },
  rod() {
    state.drill.at = Math.min(2000, state.drill.at + 20);
    draw();
  },
  timer() {
    const rig = state.drill;
    if (rig.t0) {
      rig.mins = ((Date.now() - rig.t0) / 60000).toFixed(1);
      rig.t0 = null;
      rig.at += 20;
    } else {
      rig.t0 = Date.now();
    }

    draw();
  },
  tell() {
    const rig = state.drill;
    if (rig.at <= (rig.log.at(-1)?.at ?? 0)) {
      rig.log = rig.log.filter((l) => l.at < rig.at); // same or shallower depth: a correction
    }

    addToLog(rig);
    rig.mins = "";
    rig.rust = false;
    rig.brown = null;
    draw();
  },
  "end-wet"() {
    finishDrilling(true);
  },
  "end-dry"() {
    finishDrilling(false);
  },
  delete() {
    const ok = store.remove($("#delcode").value);
    state.note = { del: t(ok ? "delYes" : "delNo") };
    draw();
  },
  export() {
    download("rocksense-records.json", store.share("advice"));
  },
  "export-test"() {
    download("rocksense-records-for-testing.json", store.share("testing"));
  },
  erase() {
    if (!state.note.sure) {
      state.note = { sure: true };
    } else {
      store.erase();
      state.drill = freshDrill();
      state.bill = null;
      state.note = { erase: t("erased") };
    }

    draw();
  },
};

function finishDrilling(wet) {
  const rig = state.drill;
  if (rig.ended || !rig.at) {
    return;
  }

  if (rig.lock.id) {
    store.result(rig.lock.id, { waterFt: wet ? rig.at : null, depthFt: rig.at });
  }

  if (wet) {
    addToLog({ ...rig, water: true });
  }

  rig.ended = true;
  draw();
}

// ---------- taps and typing ----------
document.addEventListener("submit", (e) => e.preventDefault());
document.addEventListener("click", (e) => {
  const l = e.target.closest("[data-lang]");
  if (l) {
    state.lang = l.dataset.lang;
    storage.setItem("rocksense-lang", state.lang);
    state.meNote = "";
    state.note = {};
    if (state.drill.started) {
      state.drill.log = rebuildLog(state.drill.log);
    }

    return draw();
  }

  const step = e.target.closest("[data-view]");
  if (step) {
    state.drill.view = +step.dataset.view;
    draw();
    $(`[data-view="${state.drill.view}"]`).focus({ preventScroll: true });
  }

  const a = e.target.closest("[data-act]");
  if (a) {
    actions[a.dataset.act]();
  }
});

/** Rebuilds the log text after a language change. */
function rebuildLog(log) {
  const before = state.drill.log;
  state.drill.log = [];
  log.forEach((l) => addToLog({ ...l, water: l.kind === "water" }));
  const rebuilt = state.drill.log;
  state.drill.log = before;
  return rebuilt;
}

function onInput(e) {
  const input = e.target;
  const data = input.dataset;
  const toNumber = (v) => {
    const n = parseFloat(String(v).replace(/[^\d.]/g, ""));
    return Number.isFinite(n) ? n : null;
  };

  if (data.live) {
    state[data.live] = +input.value;
    if (data.live === "bills") {
      $("#nb").textContent = input.value;
    } else {
      $("#wv").textContent = t("lakh", { x: state.value / 1e5 });
    }

    $("#out").innerHTML = views.advice();
    $("#out").classList.add("still");
  }

  if (data.f) {
    state.bill.f[data.f] = toNumber(input.value);
    if (data.f !== "waterFt") {
      const c = $("#check");
      if (c) {
        c.innerHTML = views.check(state.bill.f);
      }

      $("#after").innerHTML = views.billAfter(state.bill);
    }
  }

  if (data.len) {
    state.drill[data.len] = toNumber(input.value);
    $("#len").innerHTML = lengthResult(state.drill);
  }

  if (data.drill) {
    state.drill[data.drill] =
      data.drill === "at" ? Math.min(2000, toNumber(input.value) ?? 0) : input.value;
  }
}

async function onChange(e) {
  const input = e.target;
  const data = input.dataset;
  if (data.set) {
    state[data.set] = input.value;
    if (data.set === "site") {
      state.drill = freshDrill();
    }

    draw();
  }

  if (data.consent) {
    state.bill[data.consent] = input.checked;
    draw();
  }

  if (data.pick) {
    state.bill[data.pick] = input.value;
    $("#after").innerHTML = views.billAfter(state.bill);
  }

  if (data.rock) {
    state.drill.rock = data.rock;
  }

  if ("rust" in data) {
    state.drill.rust = input.checked;
  }

  if (data.rate) {
    const c = checkBill(state.bill.f, RATES);
    const rows = workings(c.bill, RATES);
    state.bill.f.slabs = rows.map((r, i) => [
      RATES.slabs.find((s) => s[0] >= r.to)?.[0] ?? r.to,
      i === +data.rate ? +input.value.replace(/\D/g, "") || r.rate : r.rate,
    ]);
    $("#check").innerHTML = views.check(state.bill.f);
    $("#after").innerHTML = views.billAfter(state.bill);
  }

  if (data.file && input.files[0]) {
    if (data.file === "bill") {
      useBill(input.files[0]);
    }

    if (data.file === "rock") {
      try {
        state.drill.brown = await (await import("./reader.js")).brownShare(input.files[0]);
        state.drill.rust = state.drill.brown >= RUSTY_PHOTO;
      } catch {
        state.drill.brown = null;
      }

      draw();
    }

    if (data.file === "import") {
      try {
        const r = store.merge(JSON.parse(await input.files[0].text()));
        state.note = { pass: t("imported", { a: r.added, r: r.removed, x: r.refused }) };
      } catch {
        state.note = { pass: t("importBad") };
      }

      draw();
    }
  }
}

document.addEventListener("input", onInput);
document.addEventListener("change", onChange);

// ---------- hints on the charts ----------
const tip = $("#tip");

function showTip(e) {
  const target = e.target.closest?.("[data-tip]");
  if (!target) {
    tip.hidden = true;
    return;
  }

  const box = target.getBoundingClientRect();
  tip.textContent = target.dataset.tip;
  tip.hidden = false;
  tip.style.left =
    Math.max(
      8,
      Math.min(innerWidth - tip.offsetWidth - 8, box.left + box.width / 2 - tip.offsetWidth / 2),
    ) + "px";
  tip.style.top =
    Math.max(8, Math.min(innerHeight - 60, (e.clientY || box.top + 20) - tip.offsetHeight - 14)) +
    "px";
}

["pointerover", "focusin", "pointerdown"].forEach((n) => document.addEventListener(n, showTip));
document.addEventListener("focusout", () => {
  tip.hidden = true;
});
addEventListener(
  "scroll",
  () => {
    tip.hidden = true;
  },
  { passive: true },
);
addEventListener("hashchange", () => {
  state.note = {};
  draw(true);
});
playExample();
draw();
if ("serviceWorker" in navigator && isSecureContext) {
  navigator.serviceWorker.register("sw.js");
}
