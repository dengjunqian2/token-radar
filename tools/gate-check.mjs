// Local re-implementation of the competition's seven gate rows, plus a
// byte-exact dossier rebuild check. Reads out/ (as main.ts wrote it) and
// the sealed snapshot (for the house watchlist). No network, no kit CLI.
//
// Usage: node tools/gate-check.mjs [--out out] [--snapshot <kit snapshot.json>]
// Exit 0 when all rows pass, 1 otherwise.
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "../vendor/makefun-board.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const opt = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const OUT = path.resolve(ROOT, opt("--out", "out"));
const SNAP = opt(
  "--snapshot",
  "/home/hatch/workspace/token-radar-kit/token-radar-01-kit/input/snapshot.json",
);

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}

function pngSize(buf) {
  // PNG signature + IHDR: width/height are uint32 BE at offsets 16/20.
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

// --- 1. dashboard_files ---
{
  const dashDir = path.join(OUT, "dashboard");
  const files = fs.readdirSync(dashDir).filter((f) => {
    const st = fs.statSync(path.join(dashDir, f));
    return st.isFile();
  });
  const total = files.reduce((s, f) => s + fs.statSync(path.join(dashDir, f)).size, 0);
  const hasHtml = files.includes("index.html");
  const hasCss = files.some((f) => f.endsWith(".css"));
  const hasJs = files.some((f) => f.endsWith(".js"));
  const namesOk = files.every((f) => /^[A-Za-z0-9._-]{1,128}$/.test(f) && !f.startsWith(".") && !f.startsWith("-"));
  const noNet = files.every((f) => {
    const t = fs.readFileSync(path.join(dashDir, f), "utf8");
    return !t.includes("http://") && !t.includes("https://");
  });
  check(
    "dashboard_files",
    hasHtml && hasCss && hasJs && files.length <= 400 && total <= 4 * 1024 * 1024 && namesOk && noNet,
    `${files.length} files, ${total} bytes, names ok: ${namesOk}, no network refs: ${noNet}`,
  );
}

// --- 2/3/5. board_file, sorted_by_value, farm_steps ---
const board = JSON.parse(fs.readFileSync(path.join(OUT, "board.json"), "utf8"));
const rows = board.rows;
check("board_file", rows.length >= 100 && rows.length <= 4000, `${rows.length} rows`);
{
  let ok = true;
  let why = "";
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.rank !== i + 1) { ok = false; why = `row ${i} rank ${r.rank}`; break; }
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) {
      ok = false; why = `${r.slug}: implied ${r.implied_value_usd}`; break;
    }
    if (i > 0 && r.implied_value_usd > rows[i - 1].implied_value_usd) {
      ok = false; why = `implied rises at rank ${r.rank}`; break;
    }
    if (!(r.expectedValueUsd > 0) || r.launchOdds < 0.02 || r.launchOdds > 0.9) {
      ok = false; why = `${r.slug}: expected/odds out of range`; break;
    }
  }
  check("sorted_by_value", ok, ok ? "ranks 1..n, implied whole dollars, non-increasing" : why);
}
{
  let ok = true;
  let why = "";
  for (const r of rows) {
    const steps = r.farm_steps;
    if (!Array.isArray(steps) || steps.length < 3 || steps.length > 12) {
      ok = false; why = `${r.slug}: ${steps?.length} steps`; break;
    }
    const bad = steps.find((s) => typeof s !== "string" || s.length < 20 || s.length > 600);
    if (bad !== undefined) { ok = false; why = `${r.slug}: step of ${bad.length} chars`; break; }
  }
  check("farm_steps", ok, ok ? "every row 3-12 steps of 20-600 chars" : why);
}

// --- 4. coverage ---
{
  const snap = JSON.parse(fs.readFileSync(SNAP, "utf8"));
  const watchlist = snap.watchlist;
  const have = new Set(rows.map((r) => r.slug));
  const missing = watchlist.filter((s) => !have.has(s));
  check("coverage", missing.length === 0, `${watchlist.length} watchlist slugs, missing: ${missing.join(", ") || "none"}`);
}

// --- 6. screenshots ---
{
  const shotDir = path.join(OUT, "screenshots");
  const files = fs.readdirSync(shotDir).filter((f) => fs.statSync(path.join(shotDir, f)).isFile());
  let ok = files.length >= 3 && files.length <= 4;
  let why = `${files.length} files`;
  for (const f of files) {
    const buf = fs.readFileSync(path.join(shotDir, f));
    if (buf.length > 524288) { ok = false; why = `${f} is ${buf.length} bytes, over 512 KiB`; break; }
    const size = pngSize(buf);
    if (!size) { ok = false; why = `${f} is not a whole PNG`; break; }
    const longSide = Math.max(size.w, size.h);
    const shortSide = Math.min(size.w, size.h);
    if (longSide > 1440 || shortSide < 800) {
      ok = false; why = `${f} is ${size.w}x${size.h}`; break;
    }
    why += `; ${f} ${size.w}x${size.h} ${buf.length}B`;
  }
  check("screenshots", ok, why);
}

// --- 7. dossier_matches (byte-exact rebuild) ---
{
  const rebuilt = buildDossier(OUT, {
    text_max_bytes: 65536,
    screenshots: { max: 4, max_bytes: 524288 },
    dashboard: { max_files: 400, max_bytes: 4194304 },
  });
  // buildDossier returns a Uint8Array; compare bytes, not a string.
  const rebuiltBuf = Buffer.from(rebuilt);
  const onDiskBuf = fs.readFileSync(path.join(OUT, "dossier.json"));
  const sizeOk = onDiskBuf.length <= 1.5 * 1024 * 1024;
  check(
    "dossier_matches",
    Buffer.compare(rebuiltBuf, onDiskBuf) === 0 && sizeOk,
    Buffer.compare(rebuiltBuf, onDiskBuf) === 0
      ? `byte-identical rebuild, ${onDiskBuf.length} bytes`
      : `rebuild is ${rebuiltBuf.length} bytes, on-disk is ${onDiskBuf.length} bytes`,
  );
}

const failed = results.filter((r) => !r.ok);
console.log(failed.length === 0 ? "ALL 7 GATE ROWS PASS" : `${failed.length} ROW(S) FAILED`);
process.exit(failed.length === 0 ? 0 : 1);
