// Walks through the whole app in a real browser and checks each step (npm start first).
import puppeteer from "puppeteer-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const b = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const p = await b.newPage();
const bad = [];
const outside = [];
p.on("pageerror", (e) => bad.push(e.message));
p.on("request", (r) => {
  if (!/^(http:\/\/localhost:4174|data:|blob:)/.test(r.url())) {
    outside.push(r.url());
  }
});
const click = (s) => p.$eval(s, (e) => e.click());
const text = (s) => p.$eval(s, (e) => e.innerText);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const type = (s, v) =>
  p.$eval(
    s,
    (e, v) => {
      e.value = v;
      e.dispatchEvent(new Event("input", { bubbles: true }));
    },
    v,
  );
const tab = async (h) => {
  await p.evaluate((h) => {
    location.hash = h;
  }, h);
  await wait(300);
};

const ok = (m) => console.log("ok  ", m);
await p.goto("http://localhost:4174/");
await p.waitForSelector(".advice");
assert.match(await text(".drill .advice"), /600 feet[\s\S]*Stop here/);
assert.match(await text("#len"), /100 feet longer than your log[\s\S]*18,000/);
await click('[data-view="4"]');
assert.match(await text(".drill .advice"), /500 feet[\s\S]*Continue/);
assert.match(await text(".ai"), /Broken rock raised it/);
await type("[data-len=billedFt]", "620");
assert.match(await text("#len"), /They agree/);
ok("first screen: the example, the rock's reasons and the length check");

await tab("before");
assert.match(await text(".advice"), /stop at 600 feet[\s\S]*11 of the 23/);
ok("sample village advice comes from the records");

await tab("bill");
assert.equal(await p.$("[data-file=bill]"), null);
ok("no bill can be added before consent");

await click("[data-consent=advice]");
await click("[data-act=sample-bad]");
await p.waitForSelector("#check");
assert.match(await text("#check"), /differ by ₹29,900/);
assert.equal(await p.$("[data-act=save-bill]"), null);
ok("bill that does not add up is refused");

await click("[data-act=sample-good]");
await p.waitForFunction(() => document.querySelector("#check")?.innerText.includes("match."), {
  timeout: 60000,
});
ok("good bill is read from the photo and accepted");

await click("[data-pick=wet][value=yes]");
await type("[data-f=waterFt]", "380");
assert.equal(await p.$eval("[data-act=save-bill]", (e) => e.disabled), true);
await click("[data-pick=still][value=no]");
await click("[data-pick=where][value=sample]");
await click("[data-act=save-bill]");
await wait(300);
const code = await text(".code");
const kept = await p.evaluate(() => localStorage.getItem("rocksense-records-v1"));
assert.doesNotMatch(kept, /Sample Farmer|00000|14\.05,|photo|image/);
ok("saved record holds no name, phone, photo or exact spot");

await tab("before");
assert.match(await text(".advice"), /11 of the 24/);
assert.ok(await p.$(".gone"));
ok("a dried-up borewell counts as dry");

await tab("bill");
await click("[data-act=another]");
await click("[data-consent=advice]");
await click("[data-act=no-bill]");
await type("[data-f=depthFt]", "500");
await type("[data-f=year]", "2010");
await click("[data-pick=wet][value=no]");
await click("[data-pick=where][value=sample]");
await click("[data-act=save-bill]");
await wait(300);
ok("a borewell can be added from memory");

await tab("records");
assert.match(await text(".recs"), /from memory/);
await type("#delcode", code);
await click("[data-act=delete]");
await wait(200);
assert.doesNotMatch(await text(".recs"), new RegExp(code));
ok("the owner's code deletes the record");

const f = path.join(os.tmpdir(), "borewell-import.json");
fs.writeFileSync(
  f,
  JSON.stringify({
    kind: "borewell-records",
    deleted: [],
    records: [
      {
        id: "ABC-234",
        depthFt: 300,
        waterFt: null,
        year: 2020,
        source: "bill",
        lat: 14.05,
        lon: 78.75,
        uses: { advice: true },
        name: "<img src=x onerror=alert(1)>",
      },
      {
        id: code,
        depthFt: 420,
        waterFt: 380,
        year: 2025,
        source: "bill",
        lat: 14,
        lon: 78,
        uses: { advice: true },
      },
    ],
  }),
);
await (await p.$("[data-file=import]")).uploadFile(f);
await wait(500);
assert.match(await text("#main"), /1 added, 0 removed, 0 refused/);
fs.unlinkSync(f);
ok("a shared file is merged, and a deleted record does not come back");

await tab("drill");
await click("[data-act=own]");
await click("[data-act=lock]");
await wait(200);
await type("[data-drill=at]", "20");
await click("[data-rock=soil]");
await click("[data-act=tell]");
await wait(200);
await type("[data-drill=at]", "200");
await click("[data-rock=hard]");
await click("[data-act=tell]");
await wait(200);
const plain = await text(".ai");
await click("[data-rust]");
await click("[data-act=tell]");
await wait(200);
assert.match(await text(".ai"), /Rusty rock raised it/);
assert.notEqual(await text(".ai"), plain);
assert.equal((await p.$$(".logbox tbody tr")).length, 2);
ok("rusty rock changes the chance, and re-entering a depth corrects it");
await type("[data-drill=at]", "620");
await click("[data-rock=hard]");
await click("[data-act=tell]");
await wait(200);
assert.match(await text(".drill .advice"), /Stop here/);
await click("[data-act=end-dry]");
await wait(200);
await tab("records");
assert.match(await text("#main"), /Said: stop at 600 feet[\s\S]*620 ft, no water/);
ok("prediction is saved first and the result is stored beside it");

await click("[data-lang=te]");
assert.match(await text("h1"), /రికార్డులు/);

for (const h of ["before", "bill", "drill", "records", "tests"]) {
  await tab(h);
  assert.doesNotMatch(await text("body"), /undefined|NaN|\{\w+\}/, h);
}

ok("every screen works in Telugu");

await p.setViewport({ width: 360, height: 740 });

for (const l of ["en", "te"]) {
  await click(`[data-lang=${l}]`);
  await tab("drill");
  await click("[data-act=own]").catch(() => {});
  await wait(100);
  await click("[data-act=play]").catch(() => {});

  for (const h of ["before", "bill", "drill", "records", "tests"]) {
    await tab(h);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), h);
    assert.doesNotMatch(await text("body"), /undefined|NaN|\{\w+\}/, h);
  }
}

ok("nothing runs off a 360-pixel phone screen");

await tab("records");
await click("[data-lang=en]");
await click("[data-act=erase]");
await click("[data-act=erase]");
await wait(200);
assert.equal(await p.evaluate(() => localStorage.getItem("rocksense-records-v1")), null);
ok("erase removes everything");

await tab("before");
await p.select("[data-set=site]", "new");
await wait(200);
assert.match(await text(".advice"), /Not enough evidence/);

for (const n of [2, 5, 9]) {
  await type("[data-live=bills]", n);
  console.log("    ", n, "bills:", await text(".advice h1"), "|", await text(".advice p"));
}

ok("new village starts with no advice");

await p.goto("http://localhost:4174/");
await p.evaluate(() => navigator.serviceWorker.ready);
await p.reload();
await wait(1500);
const read = async () => {
  await tab("bill");
  if (!(await p.$eval("[data-consent=advice]", (e) => e.checked))) {
    await click("[data-consent=advice]");
  }

  await click("[data-act=sample-good]");
  await p.waitForFunction(() => document.querySelector("#check")?.innerText.includes("match."), {
    timeout: 60000,
  });
};

await read();
await wait(500);
await p.setOfflineMode(true);
await p.goto("http://localhost:4174/");
await p.waitForSelector(".ai");
assert.match(await text(".drill .advice"), /Stop here/);
await read();
await tab("tests");
await wait(500);
await p.setOfflineMode(false);
ok("opens and reads a bill with no signal");

assert.deepEqual(bad, []);
assert.deepEqual(outside, []);
ok("no script errors and no request to any other website");

await b.close();
