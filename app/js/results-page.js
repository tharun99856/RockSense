// The "Test results" screen. Every figure comes from data/results.json.
import { bars, coldChart, honestChart } from "./charts.js";

export function resultsPage(results) {
  const oneDecimal = (x) => x.toFixed(1);
  const percent = (x) => Math.round(x * 100) + "%";
  const shallow = results.sameDepth[0];
  const ourAdvice = results.policy.find((x) => x.value === 150000);
  const fixedDepth = results.fixedStop.find((x) => x.fixed === 400);
  const saved = (x) => oneDecimal(100 * (1 - x.spentAdvice / x.spent)) + "%";
  const missed = (x) => oneDecimal((100 * x.wetMissed) / x.wet) + "%";
  const tenBills = results.coldStart.points.find((x) => x.bills === 10);
  const rounded = results.privacy.find((x) => x.km === 0.5);
  const exact = results.privacy[0];
  const rock = results.rock.main;
  const strict = results.rock.at10;
  const two = (x) => x.toFixed(2).replace("-", "−");
  const whole = (x) => x.toLocaleString("en-IN");
  return `<div class="proof" lang="en"><div class="lead"><h1>Does reading the rock help?</h1>
      <p>Yes, by a small amount, on real wells. The AI learned from ${whole(rock.trainWells)} drillers' logs in British Columbia, Canada, drilled from 2000 to 2014. It was then tested on ${whole(rock.testWells)} wells drilled later. At every 100 feet it saw only the rock drilled so far and had to say how likely water was in the next 100 feet.</p>
      <p class="warn"><b>This is Canadian rock, not Indian rock.</b> No public set of Indian drilling logs was found. A village pilot has to show whether it works there, and no farmer should rely on it before then.</p></div>
      <section class="card"><h2>What the rock adds</h2><p>Prediction error was <b>${two(rock.rockVsNoRock)}% lower</b> with the rock than with nearby wells and depth alone (95% range ${two(rock.rockVsRange[0])} to ${two(rock.rockVsRange[1])}).</p>
        <p>With a stricter meaning of water, 10 gallons a minute instead of 5, the gain was ${two(strict.rockVsNoRock)}% and could be zero (${two(strict.rockVsRange[0])} to ${two(strict.rockVsRange[1])}). Nearby borewells still do most of the work.</p></section>
      <section class="card"><h2>Holes with rusty rock did better</h2><p>Share of holes that found water in the next 100 feet, in the later wells.</p>
        ${bars(
          rock.sameDepth.slice(0, 3).flatMap((x) => [
            { name: `At ${x.at} ft, rusty`, value: x.rust, text: percent(x.rust), kind: "cmp" },
            { name: `At ${x.at} ft, no rust`, value: x.noRust, text: percent(x.noRust), kind: "grey" },
          ]),
          0.4,
          "Share that found water next, rusty rock against no rust",
        )}<p class="help">Rusty holes: ${rock.sameDepth.slice(0, 3).map((x) => `${x.rustN} at ${x.at} ft`).join(", ")}. Part of this gap is already known from nearby wells, because rusty areas are often better areas. So rust or cracks usually move the AI's chance by only 1 to 3 points.</p></section>
      <section class="card"><h2>Its chances are honest</h2><p>When the AI gave a chance, water was found about that often.</p>${honestChart(rock.honest)}</section>
      <section class="card"><h2>Sorting good holes from poor ones</h2><p>At 100 feet, the fifth of holes it rated best found water next ${percent(rock.sameDepth[0].rockBest)} of the time. The fifth it rated worst did so ${percent(rock.sameDepth[0].rockWorst)} of the time.</p><p class="help">Most of this comes from nearby wells. Without the rock the figures were ${percent(rock.sameDepth[0].noRockBest)} and ${percent(rock.sameDepth[0].noRockWorst)}.</p></section>
      <section class="card"><h2>A clue that was thrown out</h2><p>An earlier version also used small amounts of water met on the way down, and scored about twice as well. It was removed. Many drillers never write small amounts down, so part of that gain came from who takes notes, not from the ground.</p></section>
      <section class="card"><h2>The length check rarely cries wolf</h2><p>On ${whole(results.length.lengthWells)} real wells, the logged layers and the recorded depth agreed within one 20-foot rod ${oneDecimal(100 * results.length.within20ft)}% of the time. Only ${oneDecimal(100 * results.length.billLongerThanLayersBy20)}% would have been questioned for a depth longer than the log.</p><p class="help">It has not been tried on real disputed bills. The casing question uses a simple rule, not a tested one.</p></section>
      <div class="lead part"><h1>Does learning from nearby borewells work?</h1>
      <p>The first part of the method was tested separately on ${results.wells.toLocaleString("en-IN")} real hard-rock wells recorded by the Maine Geological Survey in the USA. Each of the ${results.main.wells.toLocaleString("en-IN")} wells drilled from 2015 on was predicted using only wells drilled before it.</p></div>
      <section class="card"><h2>Plots rated better really did better</h2><p>Between ${shallow.from} and ${shallow.to} feet, water was found in ${percent(shallow.bestFifth.happened)} of the plots rated best and ${percent(shallow.worstFifth.happened)} of the plots rated worst.</p>
        ${bars(
          results.sameDepth.flatMap((x) => [
            {
              name: `${x.from} to ${x.to} ft, best`,
              value: x.bestFifth.happened,
              text: percent(x.bestFifth.happened),
            },
            {
              name: `${x.from} to ${x.to} ft, worst`,
              value: x.worstFifth.happened,
              text: percent(x.worstFifth.happened),
              kind: "cmp",
            },
          ]),
          0.4,
          "Share of plots that found water, best-rated fifth against worst-rated fifth",
        )}
        <p class="help">Best and worst fifth of plots at the same depth. Water means 10 gallons a minute or more, about 0.6 litres a second.</p></section>
      <section class="card"><h2>The chances are honest</h2><p>When the model gave a low chance, water was rare. When it gave a higher chance, water was found about that often.</p>${honestChart(results.honest)}</section>
      <section class="card"><h2>It beats the village's usual success rate, by a little</h2><p>Prediction error was ${oneDecimal(results.main.betterThanVillage)}% lower than using the area's usual rate (95% range ${oneDecimal(results.main.betterThanVillageRange[0])} to ${oneDecimal(results.main.betterThanVillageRange[1])}). With plenty of nearby records it was ${oneDecimal(results.byEvidence.good.betterThanVillage)}% lower.</p>
        ${bars(
          [
            ["Few records nearby", "none"],
            ["Some records nearby", "some"],
            ["Plenty nearby", "good"],
          ].map(([name, k]) => ({
            name,
            value: results.byEvidence[k].betterThanVillage,
            text: oneDecimal(results.byEvidence[k].betterThanVillage) + "%",
          })),
          4.5,
          "Improvement over the area's usual rate, by how many records are nearby",
        )}
        <p class="help">Water in cracked rock changes over short distances, so this gain is real but small.</p></section>
      <section class="card"><h2>Better than one stopping depth for everyone</h2><table><thead><tr><th>Rule</th><th class="r">Drilling money saved</th><th class="r">Good wells missed</th></tr></thead><tbody><tr><td>This advice</td><td class="r">${saved(ourAdvice)}</td><td class="r">${missed(ourAdvice)}</td></tr><tr><td>Everyone stops at 400 feet</td><td class="r">${saved(fixedDepth)}</td><td class="r">${missed(fixedDepth)}</td></tr></tbody></table>
        <p class="help">Uses the sample drilling rates, with a working borewell valued at ₹1.5 lakh. At ₹2.5 lakh the advice is more cautious about stopping: it saves ${saved(results.policy.find((x) => x.value === 250000))} and misses ${missed(results.policy.find((x) => x.value === 250000))}. Covers ${ourAdvice.n.toLocaleString("en-IN")} wells with enough records nearby.</p></section>
      <section class="card"><h2>Starting in a new village</h2><p>Asking for the closest bills first pays off fastest. The 10 closest bills helped as much as about 40 picked at random.</p>${coldChart(results.coldStart.points)}
        <p class="help">Improvement over the public figure. Simply counting percentages from 10 random bills was ${Math.round(-tenBills.plainCount)}% worse than the public figure, which is why this app never does that.</p></section>
      <section class="card"><h2>Privacy costs very little</h2><p>Rounding every location to a 500 m square kept ${Math.round((100 * rounded.better) / exact.better)}% of the benefit.</p>
        ${bars(
          results.privacy.map((x) => ({
            name: x.km
              ? x.km < 1
                ? `${x.km * 1000} m square`
                : `${x.km} km square`
              : "Exact spot",
            value: x.better,
            text: oneDecimal(x.better) + "%",
            kind: x.km === 0.5 ? "est" : "grey",
          })),
          5,
          "Improvement over the state-wide figure at each level of rounding",
        )}<p class="help">Improvement over the state-wide figure.</p></section>
      <section class="card"><h2>The bill check catches misreadings</h2><p>On ${results.bills.bills} sample bills, the reader alone got the depth right ${results.bills.firstReadingDepthRight} times. It accepted ${results.bills.accepted} bills after working them out again, and all ${results.bills.acceptedDepthRight} had the right depth.</p>
        <p class="help">These bills use handwriting-style fonts, not real handwriting. Real Telugu, Kannada or Tamil handwriting has not been tested, and this reader handles English letters and numbers only.</p></section>
      <section class="card"><h2>Not built or not proven yet</h2><ul><li>Naming rock types from photos needs about 1,000 photos labelled by a geologist. For now the helper names the rock, and the app only measures how rusty brown a photo is. The cut-off that ticks the rusty box has not been tested.</li><li>Any result from Indian rock or a real village.</li></ul></section>
      <p><a href="RockSense-report.pdf">Read the full report (PDF)</a></p><p class="help">Rock logs: Government of British Columbia, GWELLS, downloaded 31 December 2026. Contains information licensed under the Open Government Licence - British Columbia. Well data: Maine Geological Survey, Water Well Database, downloaded 29 December 2026. District figures: Central Ground Water Board aquifer mapping reports.</p></div>`;
}
