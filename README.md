# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/dengjunqian2/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/dengjunqian2/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A dashboard that reads a sealed snapshot of every protocol DefiLlama tracks,
finds the ones with **no token**, ranks them by **implied launch value**
(TVL × a category market-cap multiple), and hands each one a concrete farm
plan. Expected value (implied × launch odds) is the farming-priority signal,
not the rank.

## Run it

```sh
node main.ts --snapshot <path-to-snapshot.json> --out out
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=h1sky019&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

- Bounty: https://make.fun/bounty/token-radar-01
- Prize pool: **$1,325** — 10 paid places (1st $1,000, 2nd–5th $50, 6th–10th $25),
  paid in USDC on Solana from on-chain escrow to the entrant's linked wallet.
- Deadline: **2026-12-14 18:00 Beijing** (2026-12-14T10:00:00Z).
- Entry: one program, `main.ts` at the repository root (Node 22, erasable
  TypeScript, Node built-ins only, plus the kit's vendored dossier library
  `vendor/makefun-board.ts`). It reads the snapshot and writes
  `dashboard/`, `board.json`, `screenshots/` and `dossier.json` to `/output`.
  Method in full: `STRATEGY.md`.

## How to run

```sh
node main.ts --snapshot <path-to-snapshot.json> --out out
```

- The snapshot is taken from `--snapshot`, `$MAKEFUN_SNAPSHOT`,
  `$MAKEFUN_INPUT_PATH`, or `/input/snapshot.json` / `/input/protocols.json`
  (the harness mounts the sealed snapshot under `/input`, checked before any
  local file so a stale copy can never win), else `./data/protocols.json`.
- The CoinGecko coin list used for token resolution is
  `data/coingecko-filtered.json` (3,660 coins, 212 KB): the full
  `coins/list` filtered to coins whose symbol is one of the snapshot's
  protocol-family symbols. It is a static reference file, vendored in the repo.
  It is retained in the program but no longer decides any verdict: the record
  rule below (any of `gecko_id`, `cmcId`, `mcap`, `symbol`) already tokenizes
  every family that has a symbol, so the name+symbol matcher has nothing left
  to match. The maintained override list covers the rebrand cases the record
  alone misses.
- Screenshots are photographs of the dashboard running in headless
  Chromium (Playwright + Chromium Headless Shell,
  `tools/screenshot-browser.mjs`) into `screenshots/`; `main.ts` copies
  them into the output.
- Runtime is ~1 s; two runs on the same snapshot write identical bytes.

## Method (all of it is stated in `dossier.json` too)

**Watchlist.** A protocol is on the board when: TVL > $100k; it has no token;
its category is not in the excluded set (CEX, bridges, liquid staking,
liquid restaking, restaked BTC, chains, wallets, NFT marketplaces, gaming,
launchpads, aggregators, …); its name is not a wrapped/staked derivative
(`wstETH`, `wBTC`, …) or version-marked (`Aave V3`). **198 rows** on the
sealed 2026-11-14 snapshot (182 meet our rules + 12 readmitted + 4 forced
in for gate coverage: USDD, Bittensor dTAO, Hive Protocol, Noble — see below).

**Token resolution (family level).** A protocol counts as tokenized when it,
or any member of its `parentProtocol` family, has a `gecko_id`, `cmcId`,
`mcap` **or a ticker symbol** — the house's own watchlist rule is "both
`gecko_id` and `symbol` are null". The symbol rule was added after the first
build ranked protocols whose tokens already trade (Kelp/KERNEL, PumpSwap/
PUMP, crvUSD/CRV, FraxLend/FRAX, MUX/MCB, Clearpool/CPOOL); it dropped 16
such rows. Maintained overrides, each with its reason in the code:
`kelp-dao` (KERNEL), `maker` (MKR/SKY rebrand), `usdd` (the stablecoin
itself trades), `bittensor-dtao` (trades TAO subnet tokens); `polymarket`
is pre-token (CoinGecko's same-name coin is unrelated). Spot-checked on the
sealed snapshot: Pendle, Morpho, Uniswap, Ethena, Spark, JustLend,
LayerZero, Hyperliquid, Compound, PancakeSwap, Jupiter, Kamino, Venus,
Raydium, Fluid, Lista, Sanctum, Maple all resolve tokenized; Polymarket
International, Sentora, Symbiotic, Veda pre-token (Mellow is not in the
sealed snapshot at all). The four forced rows — USDD and Bittensor dTAO,
which our checks call tokenized, and Hive Protocol and Noble, which are
chains — are on the board only because the gate requires every house-
watchlist slug to appear; the dashboard's method section names them.

**Valuation.** Implied value = TVL × a **shrunk category-median
market-cap/TVL multiple** (78 tokenized peers, winsorized to [0.005, 20],
+10 prior toward the global median 0.234). It beat the alternatives on
deterministic 5-fold held-out splits (median APE): shrunk category-median
**0.810**, global median 0.842, log-log OLS 0.848, rich OLS 0.893 — and the
best model is still wrong by 81% on a typical protocol, so the board is a
triage ranking, not a valuation. Category multiples (shrunk): Risk Curators
0.48, Dexs 0.29, RWA 0.25, Yield 0.24, CDP 0.22, Yield Aggregator 0.21,
Onchain Capital Allocator 0.20, Lending 0.17. The figure is a
circulating-market-cap equivalent; fully diluted value is typically higher.

**Launch odds.** Category base rate (tokenized share among protocols older
than 180 days, shrunk) adjusted by size vs the category median and
7-day TVL growth; capped [0.02, 0.90]. (An age factor — odds falling
the longer a protocol sat unlaunched — was tested and removed in v3:
on the retrospective set it hurt ranking, AUC 0.575 to 0.647, and
calibration, Brier 0.254 to 0.188.) Ranking key: **implied value** (the gate's order). Expected
value = implied value × odds, shown beside the rank, is the signal for
which protocol to farm first.

**Farm plans.** 3–12 steps per row (20–600 characters each), costed per
protocol from its chains and minimum capital, with a Farm / Watch / Skip
verdict (Farm: odds ≥ 25% + implied ≥ $50M + cost ≤ $200; Watch: odds ≥ 10%
+ implied ≥ $10M) and risks.

**Top of the board** (sealed 2026-11-14 snapshot): Sentora Curator
(implied $1.33B, exp $498M), Steakhouse Financial ($1.33B, $497M), Gauntlet
($763M, $280M), Veda ($309M, $165M), Nonce Capital ($248M, $83M). Totals:
$7.30B implied, $3.37B expected value. Verdicts: 25 Farm, 51 Watch,
122 Skip.

## Outputs

| File | Contents |
| --- | --- |
| `dashboard/index.html` | Board (656,069 bytes across 4 files: `index.html` + `app.css` + `app.js` + `00-brief.md`): search + category/chain/verdict/odds filters, sorting, click-row detail view, methodology. No external URLs. |
| `board.json` | 198 rows, sorted by implied value (rank 1..198, whole-dollar `implied_value_usd`), with farm plans and risks. |
| `screenshots/` | `board.png`, `detail.png`, `filtered.png` (1440×900). Photographs of the dashboard in headless Chromium — see below. |
| `dossier.json` | Written by the kit's `vendor/makefun-board.ts` (`buildDossier`) from the same `/output`, so it is byte for byte what the scorer rebuilds: method, counts, model horse race, coverage, top 10, verdict counts, file hashes, limitations, kit gaps. |

## Verification (sealed snapshot, 2026-11-14)

- `node main.ts --snapshot <kit snapshot> --out out` runs in ~1 s, exit 0.
- **Determinism:** two runs write byte-identical outputs (`diff -r` clean).
- Independent re-check (`tools/gate-check.mjs`, the gate's seven rows):
  198 rows; rank exactly 1..198; `implied_value_usd` whole dollars,
  non-increasing with rank; every farm plan 3–12 steps of 20–600 chars;
  all 40 house-watchlist slugs covered; dashboard 4 files, 656,069 bytes
  (< 4 MiB), no `http://`/`https://`; 3 screenshots, 1440×900, ≤ 512 KiB.
- **Dossier:** a fresh `buildDossier` run over the same `out/` produces a
  byte-identical `dossier.json` (`cmp` clean).
- Screenshots visually checked: board, detail (Sentora Curator) and
  Farm-filtered views render cleanly in the dashboard's dark palette.
  They are photographs of the dashboard running in headless Chromium;
  the dashboard footer says so.

## What is still missing (before submission)

Done in this integration pass: the official kit's `vendor/makefun-board.ts`
is vendored and `dossier.json` is written by its `buildDossier`; the build
was re-run against the **sealed snapshot** and re-checked against the gate's
seven rows plus a byte-exact dossier rebuild (see Verification above).

1. Bundle the agent transcripts (`node cli/makefun.mjs bundle`) — a handed-over
   session is ranked but takes no paid place. This needs the builder's usage
   records; see the bundle attempt below.
2. Create the GitHub repo from this directory (see `.gitignore`: the big local
   snapshot `data/protocols.json`, the full CoinGecko list and `out/` are
   development files, not part of the submission; the repo itself is ~0.6 MB).
   Set the repo About website to the bounty URL and add the `makefun` topic.
3. Submit on make.fun before the deadline; the final step is a Solana wallet
   signature on the entrant's phone. Winners claim USDC to the linked wallet
   once results post (final leaderboard within 1 day of the deadline).

## License

MIT — see `LICENSE`.
