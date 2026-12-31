// Screenshots for the report, from the running app (npm start first).
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const out = new URL("./shots/", import.meta.url);
fs.mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const p = await b.newPage();
const shot = async (name, sel) =>
  (await p.$(sel)).screenshot({ path: fileURLToPath(new URL(name + ".png", out)) });
await p.setViewport({ width: 1100, height: 1000, deviceScaleFactor: 2 });
await p.goto("http://localhost:4174/", { waitUntil: "networkidle0" });
await p.click('[data-view="4"]');
await shot("ai", ".ai");
await shot("hole", ".cut");
await p.click('[data-view="5"]');
await shot("stop", ".drill .advice");
await p.evaluate(() => (document.querySelector("#len").closest("section").id = "lenshot"));
await shot("length", "#lenshot");
await b.close();
