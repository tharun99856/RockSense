// Builds the report. Every test figure is read from app/data/results.json.
import fs from "node:fs";
import puppeteer from "puppeteer-core";
import { fileURLToPath } from "node:url";
import { bars, honestChart } from "../app/js/charts.js";

const at = (p) => new URL(p, import.meta.url);
const r = JSON.parse(fs.readFileSync(at("../app/data/results.json")));
const k = r.rock.main;
const s = r.rock.at10;
const n = (x) => x.toLocaleString("en-IN");
const two = (x) => x.toFixed(2).replace("-", "−");
const one = (x) => x.toFixed(1);
const pc = (x) => Math.round(100 * x) + "%";
const shot = (f, alt) => `<img src="${at(`./shots/${f}.png`)}" alt="${alt}">`;
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>RockSense: report</title>
<link rel="stylesheet" href="${at("../app/vendor/font/font.css")}"><style>
@page { size: A4; margin: 14mm 16mm 14mm; }
:root { --ink:#17211F; --soft:#51605C; --line:#CDD5D2; --brand:#143A3D; --rust:#B4512A; --water:#0B6FB8; }
* { box-sizing: border-box; } body { font: 9.9pt/1.4 "Anek Telugu Variable", sans-serif; color: var(--ink); margin: 0; }
h1 { font-size: 36pt; line-height: 1; font-stretch: 82%; margin: 0 0 6px; } .sub { font-size: 14pt; line-height: 1.3; margin: 0 0 10px; color: var(--soft); }
h2 { font-size: 15.5pt; line-height: 1.15; font-stretch: 88%; margin: 15px 0 5px; break-after: avoid; } h3 { font-size: 11.5pt; margin: 12px 0 3px; break-after: avoid; }
p { margin: 0 0 7px; } ul, ol { margin: 0 0 8px; padding-left: 18px; } li { margin-bottom: 3px; } p, li { orphans: 3; widows: 3; }
table { width: 100%; border-collapse: collapse; margin: 6px 0 12px; font-size: 9.3pt; line-height: 1.34; } th { text-align: left; color: var(--soft); font-weight: 600; } th, td { padding: 5px 12px 4px 0; border-bottom: 1px solid var(--line); vertical-align: top; } tr { break-inside: avoid; }
.key { background: #E3EDEC; border-radius: 8px; padding: 12px 16px 6px; margin: 12px 0; break-inside: avoid; } .limit { background: #FBE9DF; border-radius: 8px; padding: 10px 16px 5px; margin: 10px 0; break-inside: avoid; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; align-items: start; break-inside: avoid; margin: 8px 0; } img { width: 100%; display: block; border-radius: 6px; } figure { margin: 0; break-inside: avoid; } figcaption { font-size: 9pt; color: var(--soft); margin-top: 4px; }
svg { width: 100%; display: block; } svg text { font: 13px "Anek Telugu Variable"; fill: var(--soft); } .grid { stroke: #DCE3E0; } .ref { stroke: #7D8B87; stroke-width: 1.5; } .hit { fill: none; } circle.est { fill: var(--water); }
.bars { display: grid; gap: 5px; margin: 6px 0; } .b { display: grid; grid-template-columns: 118px 1fr 36px; gap: 8px; align-items: center; font-size: 9.6pt; } .bt { height: 11px; background: #EEF2F0; } .bt i { display: block; height: 100%; } .cmp { background: var(--rust); } .grey { background: #7D8B87; } .bv { font-weight: 700; }
.src li { font-size: 9pt; line-height: 1.38; overflow-wrap: anywhere; }
</style><body>
<h1>RockSense</h1><p class="sub">Read the rock. Know when to stop.<br>An AI helper for farmers paying for a borewell by the foot</p>
<p><b>Tharun Rathod</b>, India. DavosAI Global AI Innovation Challenge 2027. Track: Climate & sustainability. Stage: research / prototype.<br><b>Try the app:</b> <a href="https://tharun99856.github.io/RockSense/">https://tharun99856.github.io/RockSense/</a> &nbsp; <b>Code:</b> <a href="https://github.com/tharun99856/RockSense">github.com/tharun99856/RockSense</a></p>
<div class="key"><p><b>The problem.</b> In dry, hard-rock parts of India a borewell costs a farmer ₹1 to 1.5 lakh (roughly US$1,100 to 1,600), and about half fail [1]. The driller is paid by the foot, so the expert at the rig earns more when the hole goes deeper.</p>
<p><b>The answer.</b> RockSense runs on a phone beside the rig. A helper logs the rock as it comes out. The AI combines those layers with nearby borewells, gives the chance of water in the next 100 feet, and says continue or stop. It also checks the driller's billed length against the logged layers.</p>
<p><b>The evidence.</b> The rock model learned from ${n(k.trainWells)} real drillers' logs and was tested on ${n(k.testWells)} wells drilled later. Reading the rock cut prediction error by ${two(k.rockVsNoRock)}%. That is a real but small gain. It has not been tested on Indian rock.</p></div>

<h2>1. Why it matters</h2>
<p>In October and November 2026, more than 10,000 borewells were drilled in four districts of Andhra Pradesh. The groundwater department estimates that over 5,000 failed, and farmers spent more than ₹150 crore, about US$16 million, in those two months [1]. India's last published census counted 37.5 lakh deep tubewells [2].</p>
<p>The most useful evidence is thrown away. Crushed rock from every depth lands beside the rig, and it shows what the drill is passing through at that moment. Nobody records it.</p>

<h2>2. What it does</h2>
<div class="pair"><figure>${shot("hole", "The hole drawn layer by layer, with a 19% chance for the next 100 feet")}<figcaption>The rock between the surface and the drill, logged layer by layer. Made-up example.</figcaption></figure>
<div><figure>${shot("ai", "Chance from nearby borewells and after reading the rock, with reasons")}<figcaption>What the rock changed at 500 feet, and why.</figcaption></figure></div></div>
<ul><li><b>Before drilling</b>, it reads old borewell bills from a photo, checks the sum, and suggests a depth to stop at.</li>
<li><b>While drilling</b>, the helper taps the kind of rock and whether it is rusty. The advice updates, with the reasons shown.</li>
<li><b>Before paying</b>, it compares the billed depth and casing with the log. In the example, a bill for 700 feet against a 600-foot log is ₹18,000 to ask about.</li></ul>
<p>It works in English and Telugu, needs no account, and keeps working without a signal after the first visit.</p>

<h2>3. The AI</h2>
<table><tr><th style="width:22%">Part</th><th>What it does</th><th style="width:33%">Status</th></tr>
<tr><td>Rock-layer model</td><td>120 small decision trees read the rock so far: soil thickness, soft rock, cracks and rust in the last 100 feet, depth, and the chance from nearby borewells</td><td>Trained and tested on real wells. Runs on the phone in a 21 KB file.</td></tr>
<tr><td>Neighbour model</td><td>A statistical model that weighs nearby borewells by distance, age and source, and starts from official district figures</td><td>Tested separately on ${n(r.main.wells)} real wells in Maine, USA</td></tr>
<tr><td>Bill reader</td><td>A text-reading model, whose answer is accepted only if the bill adds up again</td><td>${r.bills.accepted} of ${r.bills.bills} sample bills accepted, all with the right depth. Not real handwriting.</td></tr>
<tr><td>Rock photo</td><td>Measures how rusty brown a photo is and ticks the box. The helper decides.</td><td>First step only. It does not name the rock, and its cut-off is untested.</td></tr></table>
<p><b>What is new here.</b> DrillerDB in the USA estimates geology and well depth from well records [3], and groundwater maps cover large areas. I have not found a tool that stays with the farmer while the drill is running, uses the rock in that hole, and checks the length being charged.</p>

<h2>4. Does reading the rock work?</h2>
<p>I found no public set of Indian drilling logs. British Columbia, Canada, publishes drillers' notes for each layer, with the depth and amount of water [4]. I turned those notes into the same simple choices the app offers. The model learned from wells drilled from 2000 to 2014 and was tested on wells from 2015 on. At every 100 feet it saw only what had already been drilled.</p>
<div class="pair"><figure><h3>The chances are honest</h3>${honestChart(k.honest)}</figure>
<div><h3>Holes with rusty rock did better</h3>${bars(
  k.sameDepth.slice(0, 3).flatMap((x) => [
    { name: `At ${x.at} ft, rusty`, value: x.rust, text: pc(x.rust), kind: "cmp" },
    { name: `At ${x.at} ft, no rust`, value: x.noRust, text: pc(x.noRust), kind: "grey" },
  ]),
  0.4,
  "Share that found water next",
)}<p style="font-size:9pt;color:var(--soft)">Share that found water in the next 100 feet. Part of this gap is already known from nearby wells.</p></div></div>
<table><tr><th>Question</th><th>Result on later wells</th></tr>
<tr><td>Does the rock add anything beyond nearby wells and depth?</td><td><b>Yes, a little.</b> Error ${two(k.rockVsNoRock)}% lower (95% range ${two(k.rockVsRange[0])} to ${two(k.rockVsRange[1])}).</td></tr>
<tr><td>Does that hold for a stronger supply, 10 gallons a minute instead of 5?</td><td><b>Not clearly.</b> ${two(s.rockVsNoRock)}% lower, and it could be zero (${two(s.rockVsRange[0])} to ${two(s.rockVsRange[1])}).</td></tr>
<tr><td>Can the whole system tell good holes from poor ones?</td><td><b>Yes.</b> At 100 feet, its best-rated fifth found water next ${pc(k.sameDepth[0].rockBest)} of the time, its worst-rated fifth ${pc(k.sameDepth[0].rockWorst)}. Most of this comes from nearby wells: without the rock it was ${pc(k.sameDepth[0].noRockBest)} and ${pc(k.sameDepth[0].noRockWorst)}.</td></tr>
<tr><td>Would the length check raise false alarms?</td><td><b>Rarely.</b> On ${n(r.length.lengthWells)} real wells, ${one(100 * r.length.billLongerThanLayersBy20)}% had a recorded depth more than one rod longer than the logged layers.</td></tr></table>
<p><b>A better score I did not keep.</b> An earlier version also used small amounts of water met on the way down. Its gain was about twice as large. But many drillers never write small amounts down, so part of the gain came from who takes notes, and it told the farmer that damp dust was bad news. I removed it after seeing its test score, so the later wells were looked at more than once.</p>
<div class="limit"><h3 style="margin-top:0">What this does not show</h3><ul><li>Canadian rock is not Indian rock. The model must be tested on Indian logs, and probably retrained.</li><li>${n(r.rock.counts["left out: water depth unclear"])} wells were left out because the depth of the water was unclear. For wells with no stated depth, water was placed at the bottom of the hole.</li><li>The length check has not been tried on real disputed bills.</li></ul></div>

<h2>5. Responsible AI</h2>
<ul><li><b>It shows chances, never promises,</b> and gives no advice when there are too few borewells nearby.</li>
<li><b>It explains itself.</b> The farmer sees the chance with and without the rock, and what moved it. Rust and cracks can never lower the chance.</li>
<li><b>Privacy.</b> A borewell is saved only with the owner's consent. No names, phone numbers or photos are kept, places are blurred to 500 metres, and a code deletes the record. Nothing is sent to a server.</li>
<li><b>It asks, it does not accuse.</b> A length gap is worded as a question for the driller, with rods to count together.</li>
<li><b>Groundwater.</b> The app advises keeping borewells 500 metres apart and warns about one over-exploited mandal in its district data. A geologist should take part in any pilot.</li></ul>

<h2>6. From prototype to use</h2>
<table><tr><th style="width:17%">When</th><th>What happens</th><th style="width:36%">Continue only if</th></tr>
<tr><td>Months 1 to 3</td><td>One village. Log the rock at about 20 new borewells with a geologist, giving no advice. Collect about 50 old bills nearby.</td><td>Helpers and the geologist agree on 80% of layers</td></tr>
<tr><td>Months 4 to 8</td><td>Extend to nearby villages, about 100 logs. Retrain on Indian rock and save each prediction before drilling.</td><td>The rock improves predictions on new Indian borewells. If not, it is left out.</td></tr>
<tr><td>Months 9 to 12</td><td>Give advice to farmers who ask. Record how often "stop" missed water.</td><td>Farmers save more than they lose</td></tr></table>
<p><b>Adoption.</b> The first users would be farmers' groups and panchayats, with one trained helper serving many farms. There is no server to pay for, so each extra village costs mostly training time. The app stays free for farmers. Groundwater departments, lenders and insurers could fund it, because each has a reason to want fewer failed borewells. I have not spoken to them yet, and I will not take money from drillers.</p>
<p><b>What it could be worth.</b> If advice had avoided 1 in 10 of the 5,000 failures in those two months, 500 families would have kept ₹5 to 7.5 crore together, about US$0.5 to 0.8 million. This is my calculation, not a result.</p>

<h2>Sources and tools</h2><ol class="src">
<li>Deccan Chronicle, "50 per cent of new borewells fail to yield water in Rayalaseema", December 2026.</li>
<li>Ministry of Jal Shakti, 6th Census of Minor Irrigation Schemes (reference year 2017-18), released August 2023.</li>
<li>The Driller, "DrillerDB Launches AI-Powered Geology Estimator", 26 August 2025.</li>
<li>Government of British Columbia, GWELLS well database, downloaded 31 December 2026. Contains information licensed under the Open Government Licence - British Columbia.</li>
<li>Maine Geological Survey, Water Well Database, downloaded 29 December 2026.</li></ol>
<p style="font-size:9.4pt">RockSense grew out of my entry in the NeuraViz AI Challenge 2026-27, which learned from old bills only. The rock-layer model, the length check and the tests in section 4 are new. Dollar figures use about ₹93 to US$1. The text reader is the open-source Tesseract engine. The software, tests and this report were prepared with the help of Claude, an AI assistant.</p>
</body></html>`;
fs.writeFileSync(at("./report.html"), html);
const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, args: ["--allow-file-access-from-files"] });
const p = await b.newPage();
await p.goto(at("./report.html").href, { waitUntil: "networkidle0" });
await p.evaluate(() => document.fonts.ready);
await p.pdf({ path: fileURLToPath(at("../app/RockSense-report.pdf")), preferCSSPageSize: true, printBackground: true, tagged: true });
await b.close();
