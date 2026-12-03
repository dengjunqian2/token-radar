// Photograph the token-radar dashboard in a real headless browser.
//
// Replaces the old PIL renders: the judge compares screenshots, and a
// photograph of the actual page (same files the dashboard ships) is a
// truer view than a drawn approximation. Uses the Playwright + Chromium
// Headless Shell install from the survival-game workspace
// (~/workspace/survival-game/devtools/node_modules); nothing is installed.
//
// Serves out/dashboard/ on a loopback port, takes three 1440x900 shots:
//   board.png    — the board, top rows
//   detail.png   — the detail view of the rank-1 protocol (#detail-<slug>)
//   filtered.png — the board with the verdict filter set to Farm
// Deterministic: same files in, same pixels out (no timestamps, no random
// layout). Prints each file's byte size; the gate caps each at 512 KiB.
//
// Usage: node tools/screenshot-browser.mjs [--dashboard out/dashboard] [--board out/board.json] [--out screenshots]
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { statSync } from "node:fs";

// Resolve playwright from the survival-game devtools install.
const require = createRequire("/home/hatch/workspace/survival-game/devtools/package.json");
const { chromium } = require("playwright");

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const opt = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const DASH = join(ROOT, opt("--dashboard", "out/dashboard"));
const BOARD = join(ROOT, opt("--board", "out/board.json"));
const OUT = join(ROOT, opt("--out", "screenshots"));

const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
};

const board = JSON.parse(await readFile(BOARD, "utf8"));
const rows = board.rows;
const top1 = rows[0];
// The Farm count is read from the board, not hardcoded: v1 had 23 Farm
// rows, v2 has 25, and a hardcoded "23 of " made the filtered shot time
// out waiting for a count that no longer exists.
const farmCount = rows.filter((r) => r.farmVerdict === "Farm").length;

const server = createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
  const file = join(DASH, p === "/" ? "index.html" : p);
  try {
    const data = await readFile(file);
    res.writeHead(200, { "Content-Type": MIME[extname(file)] ?? "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end("not found");
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

const errors = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("console", (m) => {
  if (m.type() === "error") errors.push("console: " + m.text());
});
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));

await mkdir(OUT, { recursive: true });

// 1. Board view.
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" });
await page.waitForSelector("#rows tr");
await page.waitForTimeout(300);
await page.screenshot({ path: join(OUT, "board.png") });

// 2. Detail view of the rank-1 protocol. Navigating to a new hash on the
// same document does not re-run the page script, so call showDetail
// directly after the load.
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" });
await page.waitForSelector("#rows tr");
await page.evaluate((slug) => showDetail(slug), top1.slug);
await page.waitForSelector("#detail", { state: "visible" });
await page.waitForTimeout(900); // let the smooth scrollIntoView settle
await page.screenshot({ path: join(OUT, "detail.png") });

// 3. Farm-filtered view.
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" });
await page.waitForSelector("#rows tr");
await page.evaluate(() => {
  const sel = document.getElementById("verdict");
  sel.value = "Farm";
  sel.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.waitForFunction(
  (n) => document.getElementById("count").textContent.startsWith(n + " of "),
  farmCount,
);
await page.waitForTimeout(300);
await page.screenshot({ path: join(OUT, "filtered.png") });

await browser.close();
server.close();

for (const name of ["board.png", "detail.png", "filtered.png"]) {
  const size = statSync(join(OUT, name)).size;
  console.log(name, size, "bytes", size <= 524288 ? "OK" : "OVER 512 KiB CAP");
}
if (errors.length > 0) {
  console.error("page errors:", errors.join(" | "));
  process.exit(1);
}
console.log("detail subject: #" + top1.rank, top1.name, top1.slug);
