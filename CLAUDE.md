# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Torii Financiero (named Portal Financiero until 2026-12-18; the brand lives in `src/app/_components/brand.tsx`): a single-owner Next.js 16 portal for researching global companies, CEDEAR access, fundamentals comparison, and reproducible valuations with visible provenance. Spanish-language UI and documentation; English code identifiers and `AGENTS.md`.

The code is public; the data is not. The app is **personal-first**: it serves real data only from a private runtime, and there is no public demo deployment. See [ADR 0004](docs/architecture/adr/0004-personal-first-runtime.md).

The application is early: shell, config health, security headers, the PostgreSQL/Drizzle persistence base, the persisted identity graph with its universe-constitution rule, SEC companyfacts ingestion into point-in-time observations kept to a five-fiscal-year window, issuer succession with a read-time reporting lineage, rule-verified stock splits with a `latest_adjusted` read, venue transfers, delistings and renames reconciled against dated SEC evidence, declared acquisitions and ticker changes, durable ingestion jobs with a per-source lease driving a hand-run universe backfill, per-source daily request budgets with an owner kill switch, a hand-run refresh that probes `submissions` and re-downloads only the filers that filed something relevant, a deterministic FCFF engine with its reference run, a frozen corpus of real SEC extracts as regression oracle, the declared sector classification with its population resolved at `as_of`, raw daily price series with dated splits and dividends, the CEDEAR registry of both issuers with each CEDEAR as its own security, a pure `sortino-1.0.0` over a total-return base with the metric catalog it belongs to, an on-demand company assessment that observes the SEC SIC, selects an archetype from versioned signals, measures completeness and rigor and builds the cost of capital from dated Damodaran releases, the AI layer's controls before any task —an egress door that takes `POST` with a credential it adds itself, a dollar spend ledger per task and per day, a breaker and a declared model ladder measured by a smoke call—, its first task, which resolves an ambiguous Damodaran industry from targeted 10-K sections and stores it as an assertion the assessment reads, the operations mix it transcribes from the 10-K to weight the country risk premium, and a valuation snapshot that carries those qualitative decisions so a stored run replays both hashes without the model, Tavily as the industry task's last resort, evals over a frozen 10-K corpus that chose the model ladder, and the BCRA Estadísticas Monetarias v4 catalog with its methodology plus 35 declared series with point-level revisions (`F9-01`) and their constant-peso and dollar readings (`F9-02`), the BCRA's official FX quotes (`F9-03`), an ADR-implied CCL next to them (`F9-07`), and activity from the INDEC's own API with fiscal and trade totals from the Series de Tiempo distributor (`F9-04`), exist. The first surface that reads real data is the sector risk matrix (`/sectores`, `/sectores/[sector]`), which reads stored prices, the sector population and the CEDEAR registry from the personal database at request time and, when opened, downloads only the prices it is missing through the project's first Server Action. Since `F9-06`, `/argentina` reads the Phase 9 series at one cutoff, and since `F9-12` it brings them up to date on open (see below). Scheduled refresh, live market data, screener, and AI features beyond those tasks —hand-run, or run by the valuation job since `F6-13`— are **not** implemented; nothing may be presented in the UI as if it were. `/valuacion` (`F6-01`) enqueues an assessment and, since `F6-07`, records a `fcff_base` run with derived assumptions; since `F6-05` the job first downloads what is missing —the SEC window, the SIC, the day's close— and audits its subject (see below). `/valuacion/[ticker]` (`F6-03`) is the first surface that shows a value per share and SEC figures: it reads the ticker's latest **recorded** run at request time —never recomputes it, never enqueues, opens no network— with its rigor, the origin of every datum (reported, Damodaran reference, derived by rule, AI proposal, owner declaration, declared absent) and the identity at the run's cutoff. Since `F6-09` ([ADR 0048](docs/architecture/adr/0048-market-price-implied-expectations.md)) it compares the value with the stored raw close **at the run's `as_of`** (`market-price-comparison-1.0.0`; another day never stands in, a split between the share basis and the close refuses) and solves a reverse DCF with the same engine, one driver at a time —growth of years 1–5, EBIT margin, terminal ROIC, a single discount rate— by fixed 48-step bisection over declared bounds (`market-implied-1.0.0`), next to what the company showed. Both are computed at read time and never enter the snapshot or its hashes. Since `F6-04` it also reads the CEDEAR registry **at the run's cutoff** —program, depositary, ratio— and converts the value per share into a value per CEDEAR in USD (`cedear-equivalent-1.0.0`); the BYMA price and the peso value (from the CEDEAR's own implied CCL, since MEP/CCL needs a contractual feed) are `F6-08`.

`AGENTS.md` holds the full contributor contract and takes precedence over this file where they overlap.

## Commands

```bash
pnpm dev                 # local dev server
pnpm build               # production build (Cache Components enabled)
pnpm lint                # eslint, --max-warnings=0
pnpm typecheck           # tsc --noEmit
pnpm test                # vitest run, src/**/*.test.ts
pnpm test:watch
pnpm test:integration    # tests/integration/**, requires DATABASE_TEST_URL
pnpm test:e2e            # Playwright + axe over one build served as personal and locked
pnpm walkthrough         # serves one build as personal and undeclared for the owner's manual session
pnpm format:check
```

Run a single unit test file or case:

```bash
pnpm vitest run src/modules/configuration/domain/config-health.test.ts
pnpm vitest run -t "partial name of the test"
```

Before handing off a change, run the same sequence CI runs (`.github/workflows/quality.yml`):
`pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build`, plus
`pnpm test:e2e` for the separate gate job.

The unit suite runs behind a network guard (`tests/setup/no-network.ts`): `fetch`,
`http`, `https`, and raw TCP all throw. A test that needs a provider needs a fixture.

`pnpm test:e2e` builds once and serves that same artifact under two environments —
personal and locked — then runs Playwright and `axe-core` across desktop, mobile,
dark theme, and reduced motion. The build runs with sentinel values in place of
every secret and fails if any sentinel appears anywhere in `.next/` (except
`cache/`); both servers are then checked for sentinels in HTML, headers and the
RSC payload of every route. It needs no PostgreSQL and opens no network. Full
workflow: [docs/runbooks/e2e-accessibility-gate.md](docs/runbooks/e2e-accessibility-gate.md).
On a route with `loading.tsx`, look text up inside `<main>` with
`withinMain(page)` (`tests/e2e/support/streaming.ts`): React keeps the resolved
content in a hidden `S:…` div outside `<main>` until it moves it, and
`getByText`, unlike `getByRole`, counts it (`F6-40`).

`pnpm walkthrough` is not a gate: it prepares the owner's manual session for `F1-08`
by serving one build on `127.0.0.1:3120` with the real `.env.local` and on
`127.0.0.1:3121` with the mode variables blanked. It measures nothing on its own —
the output is a written record. Protocol and template:
[docs/runbooks/owner-walkthrough.md](docs/runbooks/owner-walkthrough.md).

### Database

```bash
pnpm db:generate     # emit versioned SQL from src/server/db/schema.ts; never drizzle-kit push
pnpm db:up           # the project's PostgreSQL 17 on 127.0.0.1:55432 (needs .env.docker.local)
pnpm db:down
pnpm db:migrate      # controlled job; reads DATABASE_DIRECT_URL only
pnpm db:status:neon  # read-only: migrations pending on Production's Neon; exits 1 if any
pnpm db:migrate:neon # applies them; run right before merging a PR that adds one
```

One container, two databases on it. `finance_portal_personal` holds the owner's data;
`finance_portal_test` exists only because the integration suite deletes every row of the
tables it touches — `universe-repository.test.ts` empties all nine identity tables
unfiltered — so it cannot share a database with the constituted universe. It does not
need its own server: `scripts/init-test-db.sh` creates it when the volume is first
initialised.

```bash
pnpm universe:constitute            # dry run: fetches, parses and reports, writes nothing
pnpm universe:constitute --apply    # constitutes the S&P 500 into the personal database
```

Constituting is a hand-run job, never a gate: a rebalance **closes memberships**. The
constituents list is pinned to a commit in `live-universe-source.ts`; changing that pin
is a reviewable diff, and the runtime never resolves "latest" on its own.

The same run also records the **sector** (`F7-02`,
[ADR 0025](docs/architecture/adr/0025-declared-sector-classification.md), migration
`0017`). A classification is an assertion with taxonomy, version and validity in
`classification_assignments` — never a column on an entity — because the sector
(`F7-02`), the valuation archetype (`F3-01`) and Damodaran's industry (`F3-05`) are
three different questions about the same company. The first taxonomy is
`sp500-wikipedia-gics-sector`, named that way because it is **not** official GICS but
the column the PDDL package derives from Wikipedia. Its version is the pin and its
`available_at` is the pin's `committedAt`, so an `as_known` before that commit does not
see it. A new pin **supersedes**; it never closes in a date the source never published,
and a company the list stops carrying keeps its sector — absence from an index list is
not evidence of a sector change. The subject is the legal entity, so two share classes
are two securities and one sector. Measured on the personal database: 500 assertions
over the eleven sectors, 0 rejected, 376 kB.

```bash
pnpm prices:ingest --ticker AAPL                   # dry run: downloads and reports, writes nothing
pnpm prices:ingest --ticker AAPL --ticker NVDA --apply
pnpm prices:ingest --sector communication-services --apply   # the sector's population today
pnpm prices:ingest --benchmark sp500-total-return --apply    # the declared reference series
```

Also hand-run (`F7-01`, [ADR 0026](docs/architecture/adr/0026-daily-prices-source.md),
migrations `0018` and `0019`). One request per security brings five years plus 14
days of daily closes (the 5-year window's base close sits on or before its start)
plus dated splits and dividends.

The source is **Yahoo**, and the registry says what that is: there is no
contractual grant of any kind. That forced a vocabulary decision — the rights gate
demands `allowed`, and marking Yahoo that way would have corrupted the value the
whole gate rests on, since `allowed` means "a primary source covers this use". So
rights gained **`owner_accepted`**: nobody grants it, the owner decided to proceed
anyway, dated and with a reason. It enables a run but **never** a public surface,
where `publicDisplay` must still be `allowed`.

The series is stored **raw**, and that is the slice's central decision. The source
publishes it adjusted for later splits and **rewrites it backwards on every one**:
measured on NVDA, the 2024-06-05 close comes back as 122.44 when 1,224.40 is what
traded, because the series is divided by the 10:1 of 2024-06-10. Storing that
would put look-ahead in the database and make a stored row stop matching itself
after the next split. The same response carries the dated splits, so un-adjusting
is deterministic (`raw(t) = close(t) × Π ratio(s) for s later than t`) and the row
becomes immutable, the re-download idempotent, and adjustment a read-time policy
again — exactly as ADR 0012 did for per-share values. Dividends are stored dated,
**unapplied**, and un-adjusted with the same factor (`price-unadjust-1.1.0`): the
source divides them by later splits too, and `1.0.0` stored NVDA's $0.04 as
0.004. An event re-downloaded with another value is reported
(`eventsConflicting`), never overwritten.

The row keeps a close, not an OHLCV, and no source/parser columns — those come
from its run (ADR 0018), and the un-adjust factor rebuilds from `price_events`.
Measured: **158 bytes per row**, so a sector of ~70 securities is ~14 MB and the
whole index would be ~100 MB, above ADR 0016's 60–80 MB estimate. The product only
needs per sector.

The risk matrix's formula lives in `src/modules/metrics/` (`F7-04`,
[ADR 0028](docs/architecture/adr/0028-sortino-parameters-total-return.md)), pure
and with no command yet. The owner fixed its parameters and they are part of the
version: `mar = 0`, daily returns with `k = 252`, **total return**
(`total-return-1.0.0`, the dividend reinvested at its ex-date close, a split carried
into the holding), `^SP500TR` as reference, calendar windows whose base is the last
close on or before `as_of − n years`. Everything after `as_of` is ignored, exactly,
because the stored series is raw. It returns `null` with a reason, never zero or
infinity: `no_close_at_as_of`, `insufficient_history` (the window is never
shortened), `missing_period` (consecutive closes more than 5 calendar days apart),
`no_downside_observations`, `currency_mismatch`, `non_positive_close`.
`metric-catalog-1.0.0` holds only matrix metrics: the two Sortinos implemented, the
divergence ones `planned` with no formula version. Calendar arithmetic shared by
the SEC window and these windows lives in `temporal/domain/calendar-date.ts`.

The sector matrix (`F7-05`,
[ADR 0029](docs/architecture/adr/0029-reference-series-sector-risk-matrix.md)) reads
through `loadSectorRiskMatrix`, everything at one cutoff: the `as_of` close. The
reference is **not a security** — an index has no issuer, and the graph demands
one — so `^SP500TR` lives in `benchmark_prices` (migration `0021`) under a
code-declared ID (`sp500-total-return`), and its ingestion refuses a response with
splits or dividends. A read at a past cutoff needs the graph's **closed** versions
too: `loadState({ versions: "all" })`; the default `"open"` is the constitution
planner's view, and with it a 2024 point would carry today's ticker. The last bar
is stored only once its session settled (`settled-session-1.0.0`: priced after the
bell and fetched an hour later) — a raw row is immutable, so an intraday price
stored as a close could never be corrected. Points are securities, the quadrant
against the reference is `null` when either side lacks a window, and the fit
(`sector-fit-ols-1.0.0`) excludes the reference, needs 3 points and publishes `n`.

The surface (`src/app/sectores/`) is the first Recharts chart: Recharts draws axes,
grid and lines, and the points are a custom layer of focusable buttons, because a
hover tooltip is not an accessible equivalent. The matrix is **always as of
today**: the `as_of` is the reference's last stored close and there is no date
parameter. Without a database the routes render
`DataUnavailableNotice` — the E2E gate asserts exactly that, since its personal
server points at a closed port — and the runtime client has **no reconnection
backoff**: postgres.js's default made the third failing request wait 35 s.
`/sectores/[sector]` builds as `◐` because it has a dynamic segment, but its shell
is empty (`hasHtml: false`); `dynamicParams` is not allowed with Cache Components,
so an unknown sector renders the not-found surface with `noindex` and status 200.

Opening a sector **is** asking for what it lacks (`F7-08`,
[ADR 0030](docs/architecture/adr/0030-sector-prices-on-open.md), migration `0022`).
The render only reads (`readSectorPriceReadiness`); the client then calls
`refreshSectorPrices`, the project's **first Server Action**, which is one
idempotent step: report the open price job, or plan what is missing, or answer
`fresh`. The worker runs after the response with `after()` and the page polls the
same action. What is missing is `sector-price-freshness-1.0.0`, with no holiday
calendar (since `F12-05`, `2.0.0` reads the NYSE calendar, see below): a session is settled at 22:00 UTC; the reference is current if it has
the last settled weekday **or** a job checked it after that instant (a holiday);
a security is current if it has the **reference's last session** or was checked
after it settled (a halted stock). Two phases never planned together —reference
first, then only the stale securities— as a `yahoo_prices_refresh` durable job
reusing the ADR 0015 lease and the ADR 0020 admission, one request per item. A
failure checked after the session is **not replanned on its own**: the page names
it and offers «Reintentar» (`retryFailures`), so no visit loops against a symbol
the source rejects. The action resolves the mode in the request, takes a closed
schema (a taxonomy code and a boolean, never a ticker or URL), and returns counts
and codes only. Measured: six sectors, 200 items, 0 failed, 200 requests.

The personal export (`F7-06`) is `GET /sectores/[sector]/export`. It reuses
`loadSectorRiskMatrix`, so the CSV is the displayed sector at the last stored
reference close, without a date override. `sector-risk-export-1.0.0` writes one
reference row and every security row with exact numbers, null reasons, formulas,
parameters, effective date, `as_known` identity cutoff, provenance and source
attribution. The route accepts only a declared sector with no query string,
requires a healthy `personal` runtime and valid export rights for DataHub,
Yahoo, Comafi and Caja, and returns a private, uncached attachment. Failures
carry an `X-Request-Id` but no storage details; the download control reports
them inline and permits retry. The declared source registry is the rights
authority; the PostgreSQL copy can lag a code change until the next job.

The divergence matrix (`F8-02`) is `/sectores/[sector]/divergencias`, a sibling
route with a «Riesgo · Divergencias» selector. `divergence-views-1.0.0` computes
market cap vs diluted EPS (the owner's main view), market cap vs net income and
price vs EPS as CAGRs between strictly positive endpoints; a non-positive
earnings end is a category, never a rate. Market cap uses close shares at both
ends or, failing either, average diluted shares at both, never mixed, and names
the basis; a `|share_count_bias_pp|` above 2 pp is marked (both owner decisions).
`dilution-bridge-1.0.0` checks EPS against its numerator within printed rounding.
The page reads stored data only; a sector without SEC fundamentals states the
worst-case request cost against today's SEC quota. The owner downloads with a
button ([ADR 0064](docs/architecture/adr/0064-sector-divergence-download.md),
`sector-divergence-download-1.0.0`): `downloadSectorDivergenceData`, the second
Server Action, takes the same closed schema as `refreshSectorPrices` and runs
one idempotent step — companyfacts of the sector's filers without an anchored
run first, then seven years of prices (`fiscal-price-history-1.0.0`) for the
securities whose earlier fiscal close has no price. A seven-year price run
records `selectionAnchorOn` = the first day requested, so a security asked that
far is never asked again; five-year runs keep no anchor. Each filer is admitted
with its 66-request worst case, so a short quota stops the job without spending
attempts and the page offers «Seguir descargando»; a failure is named and
retried only on «Reintentar». Measured in Production on Neon: Consumer
Staples went from no fundamentals to 33 securities with fiscal years (23
comparable at 2 years, 22 at 5) for 74 SEC requests over 31 filers and 32
Yahoo requests, in about 100 s. Since `F8-03` the surface filters by CEDEAR, market cap at the latest fiscal
close (fixed US$ floors, in millions, since «B» reads as a long-scale billón)
and a reconciled EPS bridge at both ends —an active filter drops a row lacking
the deciding datum—; chart, panels and table read the same set, and the table
leads with the view's raw axis CAGRs, marking a clipped point the way the chart
does. `divergence-views-1.1.0` publishes the market cap level. `F8-04` pins the chain with a golden dataset whose expected numbers were
computed outside the code (Python `Decimal`) and seeded property tests, over a
synthetic filer in `divergences/infrastructure/`; formulas, limits and the
golden sheet are in [docs/data/divergence-golden.md](docs/data/divergence-golden.md),
`pending_owner` until the owner reviews it, which closes Phase 8's gate.

```bash
pnpm cedears:record                                # dry run: both issuers, one request each, writes nothing
pnpm cedears:record --source comafi-cedear --apply # records one issuer's programs and ratios
pnpm cedears:record --apply --accept-withdrawals   # the owner accepts a mass withdrawal the guard refused
```

Also hand-run (`F7-03`, [ADR 0027](docs/architecture/adr/0027-cedear-registry-sources.md),
migration `0020`). The CNV authorizes **two** CEDEAR issuers, Banco Comafi and
Caja de Valores, with no underlying in common: Caja is the only issuer of F, UAL,
MU, OXY, UBER, PANW, MOS and ABNB, so a registry of one issuer would assert
absences that are false. Both rows are `owner_accepted`: Comafi's terms
**prohibit** storing its content in writing, and its registry row quotes the
clause instead of summarizing it; Caja publishes no terms. Nothing but normalized
facts is stored, and test fixtures are synthetic.

Comafi publishes its registry twice and the two disagree (`3.1` ratios, stale
ISINs); the record is the JSON behind its table (`getproducts.aspx`), whose errors
are the kind a parser rejects by name. Caja's record is the server-rendered HTML
table, whose headers are checked before any row is read.

Each CEDEAR is a `depositary_receipt` security **issued by the depositary** (two
declared legal entities with fixed IDs), identified by ISIN and Caja de Valores
code; `depositary_program_versions` links it to the underlying and
`depositary_ratios` holds the exact fraction, versioned apart so a ratio change
does not erase the program. Only programs whose underlying resolves to a security
the graph **already has** are recorded; the rest are counted by reason, never
constituted from a depositary's list. The ticker identifies and the declared
market corroborates: a stale US venue is flagged (`origin_market_stale`), a
foreign venue leaves the row out, and two tickers in one row that reach different
securities are rejected (`underlying_ticker_conflict`).

Neither publication dates what it publishes, so `available_at` and `valid_from`
are the observation (`availability_is_observation` on the run): a cutoff before
the first capture answers `not_effective_at_cutoff`, never "no CEDEAR". Changes
**supersede** at the observation —the effective date lives in the issuer's
notices, which are not read yet—, a program the issuer stops listing is withdrawn
without a successor, and a run that would withdraw more than a tenth of an
issuer's programs is refused (`withdrawal_guard`). Read at a cutoff through
`resolveCedearAccess`. Measured: 162 programs over 162 distinct index securities,
320 kB.

```bash
pnpm valuation:assess --ticker AAPL                # observes its SIC (1 request) and assesses it, writes nothing
pnpm valuation:assess --ticker AAPL --apply        # also records the observed SIC
pnpm valuation:assess --ticker AAPL --offline      # stored data only: no network, no writes
```

The Phase 3 gate is **on demand** (`F3-01`,
[ADR 0031](docs/architecture/adr/0031-on-demand-company-assessment.md)): a
company gets its archetype when it is assessed, never by precomputing the
universe. The SIC comes from the same `submissions` request the refresh probes
and is stored as a `sec-sic` assertion in `classification_assignments`, dated at
its observation like the CEDEAR registry: a cutoff before the first capture sees
no SIC and abstains. `method-selection-0.2.0` applies strict precedence —bank,
insurer or REIT; holding; distress; commodity; cyclical; persistent losses; high
growth— and `non_financial_mature` is the **residual**, chosen only when every
other profile has explicit negative evidence. Signals come from
`sec-sic-profile-2.0.0` (SEC SIC codes; a SIC outside 6000–6799 rules out the
financial profiles, an unmapped one inside proves nothing) and
`fundamental-profile-signals-1.0.0` over `annual-fundamentals-1.0.0` (coverage
below Damodaran's 1.25 two years running; losses two of three years and 15 %
compound growth, both project decisions). `confidence` is ordinal
(`high`/`medium`/`low`), never a probability. A company without ingested
fundamentals is named (`annual_fundamentals`), not an error. The assessment also measures
`completeness-profile-1.0.0` (nine named checks; the geographic revenue mix is
never ingested, since companyfacts has no dimensions) and derives
`rigor-level-1.0.0`. A valuation run carries all three in
`ValuationInput.assessment` (methodology `0.3.0`), and the engine **recomputes**
the rigor and rejects one written by hand. The industry comes from
`sic-damodaran-industry-1.0.0`: a SIC with several Damodaran candidates is
`ambiguous` and names them; only an owner declaration by CIK with a rationale in
`declared-industry-assignments.ts` (empty) resolves one. The WACC is `cost-of-capital-1.0.0`: nine
dated Damodaran parameters (risk-free net of the sovereign default spread,
industry beta relevered with Hamada to the industry D/E, implied ERP plus CRP of
the primary listing country, cost of debt from the synthetic rating, terminal
beta 1); banks, insurers and REITs get none. A run carries it in
`ValuationInput.costOfCapital` (methodology `0.4.0`) and
`wacc_built_from_components` recomputes it: period and terminal WACC are never
raw inputs.

The engine capitalizes operating leases and R&D (`F4-01`,
[ADR 0037](docs/architecture/adr/0037-lease-rd-capitalization.md), engine
`fcff-1.1.0`, methodology `0.7.0`). Leases use the reported ASC 842 liability
—the total, or both parts of the same close, never one part— as debt and add
`liability × preTaxCostOfDebt` to EBIT (`lease-capitalization-1.0.0`). R&D uses
Damodaran's straight-line research asset with a life per industry from
`rd-amortizable-life-1.0.0`, which maps each of the 96 betas industries to a row
of his `R&DConv.xls` look-up sheet (a test checks every life against its row);
it capitalizes from 1 % of sales and otherwise names why it stays reported
(`immaterial`, `insufficient_history`, …), never zero and never a shortened
life. `ValuationInput.capitalization` carries the dated facts and the bridge
over EBIT, invested capital (as a delta: reported capital is `F4-03`) and debt;
`capitalization_recomputed` recomputes it with the run's industry and cost of
debt and requires the lease debt to be the bridge's own `leaseDebt` claim,
never folded into `debt`. Margins and reinvestment remain assumptions. The
window keeps ten fiscal years of R&D (`sec-core-concepts-4.0.0`,
`sec-history-5fy-2.0.0`, prune `1.1.0` with `concept_cuts`, migration `0029`),
including `ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost`, which
is Johnson & Johnson's recurring R&D. `pnpm valuation:assess --offline` prints
the bridge.

Terminal growth is capped by the risk-free rate (`F4-02`, engine `fcff-1.2.0`,
methodology `0.8.0`): `terminal_growth_versus_risk_free` rejects
`terminal.growth > costOfCapital.derived.riskFree` —the run's own dated
risk-free, the Treasury net of the currency's sovereign default spread, never a
constant—, inclusive at the edge. It is Damodaran's economic rule and does
**not** replace the `0.005` buffer against the WACC, which stays as the
arithmetic guard; both always run. The sensitivity grid applies it first, so a
growth above the ceiling rejects the whole column with one reason. Measured:
3.96 % in dollars; `valuation:assess --offline` prints it.

The base year is normalized reported → adjusted (`F4-03`,
[ADR 0038](docs/architecture/adr/0038-reported-adjusted-normalization.md),
engine `fcff-1.3.0`, methodology `0.9.0`). `ValuationInput.normalization`
carries the facts **with their concept** and a ledger where every adjustment
—applied or not— states target, status, reason, amount, rule and evidence.
Debt has no single XBRL concept and the ones there are overlap, so
`reported-debt-1.0.0` takes the first of three non-overlapping recipes and
names it; a short-term amount equal to the cent to current maturities is the
same balance twice (Devon), and with no recipe debt is `unresolved`, never
zero. All cash is excess, noncurrent marketable securities included; invested
capital is equity + minority + debt − cash, goodwill in, at the base close.
Restructuring and impairment (`sec-core-concepts-5.0.0`,
`annual-fundamentals-1.2.0`) are reversed only when none of the four previous
years had one —one concept per year, never a sum, because the impairment
concepts overlap—; SBC is an expense and stays. `normalization_recomputed`
requires `bridge.debt` and `bridge.excessCash` to be exactly the derived ones.
Measured: debt resolves for 14 of 20 non-financials.

Bear and bull are coherent sets of assumptions, never a multiplier (`F4-04`,
[ADR 0039](docs/architecture/adr/0039-coherent-valuation-scenarios.md), engine
`fcff-1.4.0`, methodology `0.10.0`). The base is the run itself;
`ValuationInput.scenarios` (`scenario-set-1.0.0`) carries a thesis and drivers
—growth, margin and reinvestment per period, terminal `g`, margin and ROIC—
each with its value and rationale. They never move the cost of capital, the tax
rate, the base facts or the bridge. Each scenario is **materialized** into a
full snapshot and goes through the same checks and the same engine as the
base: a `reject` rejects the run with `scenarios.<key>:<path>` subjects, a
`require_review` puts it in review. `scenario_drivers_declared` rejects a
driver that misses a period, uses another convention or changes nothing;
`scenario_value_order` asks for review when `bear <= base <= bull` fails. No
probabilities. The reference surface shows the range and each scenario's
drivers.

```bash
pnpm valuation:employee-equity --ticker JNJ            # transcribes options and units from the 10-K note and reports (it spends)
pnpm valuation:employee-equity --ticker JNJ --apply    # also stores the proposal and its evidence
```

Employee options are a claim, not a dilution guess (`F4-05`, in progress,
[ADR 0040](docs/architecture/adr/0040-failure-probability-employee-options.md),
migration `0030`, engine `fcff-1.5.0`, methodology `0.11.0`). The AI
transcribes from the share-based compensation note
(`sec-10k-equity-compensation-1.0.0`) the options outstanding, strike, life
—in years, as an expiration year, or per strike range for the code to
average— and unvested RSU/PSU, each with a verbatim quote
(`employee-equity-1.2.0`); the policy corroborates against the XBRL **of the
same 10-K** within the printed rounding and accepts "no options" only without
an option table. `ValuationInput.employeeEquity` freezes that decision, the
cover-page share count (`shares-outstanding-cover-1.0.0`:
`dei:EntityCommonStockSharesOutstanding`, never
`us-gaap:CommonStockSharesOutstanding`) and the market at `as_of` (5-year
`equity-volatility-1.0.0` over split-adjusted price returns, trailing dividend
yield); the code values the options with dilution-adjusted Black-Scholes
(`option-value-dilution-1.0.0`, normal CDF in decimal), the bridge subtracts
them as `employeeOptions`, and value per share divides by shares outstanding
plus unvested units. `employee_equity_recomputed` recomputes all of it with
the run's risk-free. An unknown strike is valued at zero, its upper bound.
Measured: ten of ten notes accepted for USD 0.029; options take 0.01 % (AMT)
to 6.05 % (MRNA) of market cap. `failure-adjustment-1.0.0` exists in the
domain but is not wired: Damodaran's server refuses the Ginzu workbook that
holds the default table. FixtureCo: 13.39 USD, scenarios 9.38 / 17.40.

A ticker job values what is stored (`F6-07`,
[ADR 0046](docs/architecture/adr/0046-derived-valuation-assumptions.md),
migration `0032`). `derived-assumptions-1.0.0` builds the `fcff_base`
assumptions: ten years, the CAGR of three to six consecutive fiscal years held
five years then converging linearly to the risk-free, the base year's adjusted
margin and sales-to-capital throughout, applied tax → marginal and WACC →
terminal WACC, terminal ROIC equal to the terminal WACC, no scenarios.
Since `F6-10` ([ADR 0049](docs/architecture/adr/0049-derived-assumptions-v2.md))
new runs use `derived-assumptions-2.0.0`: the starting growth is the log-linear trend of
the history, the terminal ROIC is `terminal-return-on-capital-1.0.0`
—`min(industry ROC from damodaran.eva-us, the company's adjusted ROIC)`, floored at the
terminal WACC and named when a reference is missing—, and bear/bull are measured (lowest
and highest of trend and window CAGRs; terminal ROIC at the WACC or at the company's own),
with the industry row frozen in the snapshot; `1.0.0` still reads and replays.
`damodaran-html-1.1.0` reads an Excel error cell as null like `NA`.
`ValuationInput.derivedAssumptions` freezes the revenue history and
`assumptions_derived_recomputed` rebuilds periods, terminal and grid; it is
optional, so earlier snapshots keep their hashes and the engine stays
`fcff-1.6.0`. `valuation-snapshot-1.0.0` assembles the snapshot from the
assessment, the accepted employee-equity transcription at the cutoff, the cover
share count and the stored prices; without a transcription it names
`employee_equity_not_proposed` and does not ask the AI. Non-operating assets and
other claims are declared absent naming the rule. `valuation-job-1.1.0` ends in
`run_recorded` (the run and its status) or `snapshot_not_assembled` with a
`snapshot_gap`; a rejected run is still recorded. The view returns the run's
status, never its ID or value. Measured on a replica: AAPL and AMZN `computed`
and replayed; the personal database has no transcriptions yet.

The job downloads what it lacks before valuing (`F6-05`,
[ADR 0051](docs/architecture/adr/0051-on-demand-valuation-data.md),
`valuation-job-1.2.0`, migration `0034`). `valuation-data-1.0.0` decides on the
assessment: no annual series → companyfacts of the CIK and its reporting
predecessors as a `sec_companyfacts_backfill` durable job; no visible `sec-sic`
→ one `submissions` probe without a lease; no close of the last settled weekday
and no price check after it (`ticker-price-freshness-1.0.0`, `2.0.0` since
`F12-05`) → a one-item
`yahoo_prices_refresh`. A plan equal to an open one returns it, which is the
resumption; a busy, exhausted, disabled or backed-off source ends the job
`ingestion_pending` with reason and time, a rejected subject `ingestion_failed`,
and nothing retries on its own; inline waits cap at one minute; prices never
block. **Every** job then audits its entity and predecessors with the five
claims of `pnpm gate:point-in-time` through the paged reader filtered by
`subject_id`; a failed claim ends `point_in_time_audit_failed` naming claim,
concept and date, `not_exercised` does not block. A job that downloaded
anything ends `data_ingested` and, in the same transaction, enqueues a follow-up
with a fresh cutoff (`follows_job_id`) that the same worker runs and that
**never downloads**. Jobs beat every 30 s (`heartbeat_at`). Measured on a
replica: MSFT went from nothing to an assessed follow-up in 6.3 s.

Since `F6-44` (ADR 0051's 2026-11-24 amendment, `valuation-data-1.1.0`, no
migration) a job whose window is present and current also runs ADR 0022's refresh
for the requested CIK as a one-item `sec_companyfacts_refresh` job: one
`submissions` request against the `ingestion_refresh_state` watermark, companyfacts
only if something relevant was filed since. The `filings` part is `current`,
`refreshed`, `not_in_companyfacts`, `pending` or `failed`; it **never blocks**, and
only `refreshed` (new filing **and** something published) ends `data_ingested`
with a follow-up. `sec-refresh-probe-1.1.0` keeps the watermark still when a new
original 10-K/10-Q is not in `source_documents` after the download (companyfacts
has not integrated it yet), for `pnpm fundamentals:refresh` too. A filer's first
probe is `never_probed` and re-downloads once. Measured first: 7 of 21 valued
companies in Production had a newer periodic report and none had a watermark.

Since `F6-46` (ADR 0038's 2026-11-24 amendment, no migration)
`reported-debt-1.3.0` adds `noncurrent_plus_short_term`: noncurrent debt plus
`ShortTermBorrowings` when that is the only current debt published **and** the
sum is within 0.5 % of a total the filer publishes at the same close
(`NotesPayable`, `DebtInstrumentCarryingAmount`,
`DebtLongtermAndShorttermCombinedAmount`, from the debt guard). Without a
closing control it stays `unresolved` (CAT's borrowings are the finance arm's;
AMD is 22.7 % off). The controls travel in the optional
`normalization.facts.debtControls` only when used, so earlier runs keep their
hashes. Measured: NFLX `rejected` → `computed`.

Since `F6-13` ([ADR 0052](docs/architecture/adr/0052-qualitative-decisions-in-valuation-job.md),
`valuation-job-1.3.0`, migration `0035`) the job asks the AI what is missing
before the snapshot, for an `fcff_base` method and only after the data step
passed: the ambiguous industry, the employee-equity transcription and the
operations mix, in that order, as the very functions their commands run
(`apply`, no `again`), sharing one `submissions` and 10-K fetch per job and one
breaker. `valuation-qualitative-1.0.0` records each task (`present`, `skipped`,
`accepted`, `abstained`, `stopped`, `not_run`, `failed`) and the dollars charged
in `qualitative_step`; any accepted decision ends the job `qualitative_resolved`
and enqueues a follow-up with a fresh cutoff (chain of three at most). A stored
`stopped` or `ai_budget_exhausted` answer no longer counts as «already asked»
(`isTransientAiAnswer`), in the job and in the commands. Only the worker under
`src/server/jobs/` imports `@/server/ai`; the action does not, and ESLint still
closes `src/app/`. `sec-10k-equity-compensation-1.1.0` also reads «Outstanding
on …» and small-caps balance rows. Measured on a replica: 5 of 10 new
non-financials reached a `computed` run (1 without the slice) for USD 0.238;
the rest stop on a debt with no recipe (KO), missing interest coverage (WMT), a
rejected transcription (HD, COST) or classification evidence (NKE). The
market-expectations reading stays a hand-run command.

Since `F6-14` ([ADR 0053](docs/architecture/adr/0053-reported-concept-coverage.md))
the SEC selection (`sec-core-concepts-6.0.0`) and the series
(`annual-fundamentals-1.3.0`) read the equivalent concepts measured on 80 index
filers: current maturities with finance leases, D&A with accretion, and interest
as its own items (debt, finance leases, net, paid). `interest-expense-1.0.0` picks
gross → debt + finance leases → net when it is an expense → paid, and names the
basis; `fundamental-profile-signals-1.1.0` uses it for the coverage and the
fallback EBIT, `completeness-profile-1.3.0` counts that EBIT, and the coverage
carries `interestBasis` (declared by the cost of capital) only when it is not
gross, so earlier runs keep their hashes. A stored window ingested under another
selection is downloaded once more (`selectionOutdated`), never blocking.
Measured on a replica: WMT, CDW, GD, IEX and AAPL `computed`, ZBH
`requires_review`.

Debt is zero only with evidence (`F6-15`,
[ADR 0054](docs/architecture/adr/0054-zero-debt-evidence-derived-ebit.md)).
`sec-core-concepts-7.0.0` and `annual-fundamentals-1.4.0` read fourteen **guard**
concepts no recipe sums —the maturity schedule, notes payable, line of credit—
each as its own item, because D.R. Horton owes ~5 B in `NotesPayable`,
capitalizes its interest and is only betrayed by the schedule; the series now
reads 68 concepts, so the reader splits the lineage read into batches of 64.
`zero-debt-evidence-1.0.0` needs five fiscal years with revenue, no borrowing or
guard item other than zero, and interest absent or with coverage at or above the
**top band floor** of the run's rating table; it is frozen in
`normalization.facts.zeroDebtEvidence` only when used. `reported-debt-1.1.0`
applies it only when no recipe closes: `finance_leases_only` or
`zero_with_evidence` (bridge claim `declared_absent`, naming the rule); with a
recipe the output is `1.0.0` byte for byte. Without interest in those years the
coverage is the top floor (`no_interest_expense`, declared), and
`zero_debt_evidence_consistent` requires the floor to be the run's
`company_default_spread` row and release —absent when there is no evidence.
`cash_and_debt` stays unmet, so rigor never reaches `full`. Without
`OperatingIncomeLoss` the bridge takes pretax plus `netInterestForEbit`
(`ebit-from-pretax-1.0.0`), frozen in `capitalization.ebitDerivation` and
recomputed. Engine and methodology versions do not move: every new field is
optional. Measured on a replica: ADP and ETN `computed` with derived EBIT; ALGN,
DECK and EXPD resolve zero debt; DHI stays unresolved; 16 stored runs replay.

Employee options no longer stop a run (`F6-16`,
[ADR 0055](docs/architecture/adr/0055-employee-options-fallback.md)).
`sec-10k-equity-compensation-1.2.0` reads balance rows without a preposition,
«Nonvested, <date>», «Unvested as of …» and «at the end of <year>», and an
equity-statement body (net income near dividends or buybacks) scores zero.
`employee-equity-1.3.0` (prompt `1.4.0`) gives units their own `unitsScale`
—`scale` may be null with no options—; policy `1.2.0` reads «fiscal <year − 1>»
as a January/February close and rejects units more than 10× off the XBRL of the
same 10-K (`units_scale_contradicts_xbrl`). `employeeEquity.decision` is a union
by `basis`: the accepted transcription (unchanged, byte for byte); else
`xbrl_same_10k` (`employee-options-xbrl-1.0.0`, count and strike from one filing
at the base fiscal-year end, ingested by `sec-core-concepts-8.0.0`, valued at a
ten-year term because companyfacts has no remaining term: the upper bound,
owner's decision); else `not_subtracted`, a `declared_absent` claim that says the
value per share is an upper bound and lowers rigor one level
(`employee_options_not_subtracted`), which `rigor_derived_from_completeness`
recomputes from the frozen basis. The job no longer ends in
`employee_equity_not_proposed`. Measured on a replica: KO, HD, COST, WM,
Cencora, ALGN, DECK, EXPD and MRK reach a run with the basis named; 44 stored
runs replay. The next slice is `F6-08`.

The base year rolls forward to the last 10-Q (`F6-24`,
[ADR 0081](docs/architecture/adr/0081-ttm-base-period.md)). For an `fcff_base`
run, `ttm-base-period-1.0.0` builds revenue, EBIT (or pretax plus the interest
of its `interest-expense-1.0.0` basis), pretax, tax and SBC as fiscal year +
current year-to-date − the comparable one, **one concept across the three
legs**, edges within 10 days and lengths within 7 (a quarter is never a
half-year's comparable). Without every leg the whole run stays annual and names
the item (`ttm_leg_missing`); also with no 10-Q after the 10-K or a reversed
non-recurring charge. The balance goes by blocks (owner's decision with the
measured table): debt, cash, equity and minority at the 10-Q close when the debt
recipe closes there and every 10-K item is present, else at the 10-K; operating
leases at the 10-Q only with the total or both parts. Revenue history, R&D
capitalization, charge history, zero-debt evidence, coverage and options stay on
10-K fiscal years; cycle, growth, financial and REIT runs stay annual. A TTM fact
has no observation of its own (`ttm` flag, last leg's availability); the legs
live in the optional `ValuationInput.basePeriod`, and `capitalization.basePeriod`
/ `normalization.facts.basePeriod` carry each block's close, so earlier runs keep
their hashes. `base_period_recomputed` rebuilds every flow and requires the
snapshot to use exactly those facts; annual readers use `baseFiscalYearEndOf`.
Measured on a replica: AAPL 151.76 → 176.23, JNJ 184.72 → 133.36 (FY2025 held
the talc reversal), AMZN debt doubled in the half-year; 16 stored runs replay.

A captive finance arm is separated, not consolidated (`F6-23`,
[ADR 0082](docs/architecture/adr/0082-captive-finance-split.md), migration
`0054`, owner's decision with the measured table): the debt subtracted is the
**industrial** one; the arm stays inside the business as net capital, its profit
after its own interest already in EBIT. companyfacts has no dimensions and GM,
F, PCAR, TXT and DE's long-term debt are not in any undimensioned `us-gaap`
concept, so the job reads the 10-K's XBRL instance (`<primary>_htm.xml`, two
metered requests) through `sec-xbrl-instance-1.0.0` —closed: no `DOCTYPE`,
prefixes resolved by namespace, single-explicit-member contexts, a concept with
two values dropped by name—. `captive-finance-declarations-1.0.0` declares per
CIK the axis and member of the industrial debt, the industrial interest and the
arm's debt (CAT, GM, F, PCAR, TXT; DE with no tagged split).
`captive-finance-split-1.0.0` applies `reported-debt-1.0.0`'s recipes to the
industrial member's facts and `interest-expense-1.0.0` to its interest, and
needs the published operating income; the rating coverage is EBIT over the
industrial interest (`coverage_interest_industrial_only`), cash stays
consolidated and named, the base year stays annual (`captive_finance_split`),
and a declared issuer never uses zero-debt evidence. The split is frozen in the
optional `normalization.facts.captiveFinance` and checked by
`captive_finance_split_consistent`; without it the job names
`captive_finance_{not_tagged,filing_unavailable,debt_unresolved,interest_missing,ebit_derived}`
before asking the AI. Measured on a replica: CAT 43,330 → 10,713 M of debt, AAA,
393.45; GM 16,247 M, A3/A−, 130.06; DE and TXT named; 18 stored runs replay.

Since `F6-33` ([ADR 0084](docs/architecture/adr/0084-followed-filers-outside-sp500.md),
migration `0056`) a ticker outside the graph is constituted on demand: an owner's
job asks the SEC tickers table and the CIK's `submissions` (two metered requests),
and `followed-filer-eligibility-1.0.0` admits it only with the S&P 500's own
`constituent-match-1.0.0` and a latest original annual report that is a 10-K or
10-KT filed within 18 months —a 20-F or 40-F is `foreign_private_issuer`—. It
enters the declared index `owner-followed` through an **additive** plan (no
index exits), dated at the observation; the job ends `identity_constituted`
and its follow-up, the only one allowed to download, resolves it at a fresh
cutoff (chain of four). A refusal ends `unresolved_ticker` with its
`identity_refusal`. It has no S&P 500 sector. Measured on a replica: MELI
constituted and audited in 64 s; TSM refused; GLD refused by the selector.

```bash
pnpm consensus:ingest --ticker AAPL            # dry run: one Alpha Vantage request, plans the revisions
pnpm consensus:ingest --ticker AAPL --apply    # records the run and the changed fiscal years
```

Analyst consensus and the forward P/E (`F6-29`,
[ADR 0083](docs/architecture/adr/0083-consensus-estimates-forward-pe.md),
migration `0055`). The source is Alpha Vantage's `EARNINGS_ESTIMATES` with the
owner's free key (25 requests/day, `approved_personal`: its terms license
private investment analysis). It only takes the key in the URL, so the door
gained a fourth credential kind, `env_query`: the allowlist names the variable
(`ALPHA_VANTAGE_API_KEY`) and the parameter (`apikey`), the door appends it
after authorizing the destination, refuses a URL already carrying it
(`credential_in_url`) and the source follows no redirects. A response is two
fiscal years plus 40 undated quarters; `av-earnings-estimates-1.0.0` keeps the
fiscal years, counts and drops the quarters, reads every number from its text
and names the API's 200-status errors. Each fiscal year of each security is a
revision chain in `consensus_estimates` (a revision only when a number moves,
`available_at` = the capture, a year that stops coming is withdrawn); every
capture records a run —`duplicate` when nothing moved— and the runs date the
consensus a read uses, so there is no history before the first capture. The
EPS is the street's, possibly adjusted, never compared silently with the GAAP
P/E. `forward-pe-1.0.0` prices the close on the NTM EPS, FY1 and FY2 weighted
by the days left in FY1 (FY1 is the first fiscal year ending after the close;
an ended, unreported one is not FY1), and refuses a price and a consensus more
than 7 days apart; `peg-1.0.0` divides by the FY1→FY2 consensus growth in
points and is `null` with a non-positive one (both owner decisions). Opening a
valuation captures it once per New York day (`consensus-freshness-1.0.0`) as an
`alpha_vantage_consensus_refresh` one-item job; `refreshConsensus` and
`declareForwardPeThreshold` take only a ticker with a recorded run. The page's
«Forward P/E» card reads apart from the run (never the snapshot): today's
multiples, the consensus per fiscal year, and one point per close since the
first capture with the consensus as known when its session settled, drawn
with the owner's threshold (`owner_multiple_thresholds`, append-only, a null
value removes it) and the trailing GAAP median as labelled dashed lines.
Measured: AAPL and AMZN captured, 48 kB.

Since `F6-39` ([ADR 0085](docs/architecture/adr/0085-consensus-near-term-growth.md))
new `fcff_base` runs use `derived-assumptions-3.0.0`: years 1 and 2 come from
the stored revenue consensus (`consensus-revenue-path-1.0.0`), a level path
FY0 → FY1 → FY2 dated on the company's own fiscal calendar and interpolated
geometrically, so a TTM base starts from its own revenue instead of applying
the fiscal year's rate twice. From year 3 it is `2.0.0`; bear and bull take the
analysts' low and high for those two years. Without a usable consensus the run
is `2.0.0` but for the version and names why (`no_consensus`,
`stale_consensus` beyond 7 days of the `as_of`, `insufficient_horizons`,
`fiscal_year_gap`, `revenue_incomplete`, `non_positive_revenue`,
`currency_mismatch`). `assumptions_derived_recomputed` re-decides the frozen
consensus against the run's cutoff; cyclical and growth runs stay `2.0.0`. The
job asks for the consensus in its data step (optional `consensus`, never
blocking; a fresh capture asks for a follow-up), and `market-implied-1.1.0`
solves growth on that shape too. Measured first: the consensus does **not**
explain the price/value bias (median 1.92 → 1.91 over 11 Production runs).

```bash
pnpm valuation:business-mix --ticker GOOGL             # offers the 10-K's XBRL revenue lines to the ladder and reports (it spends)
pnpm valuation:business-mix --ticker GOOGL --apply     # also stores the proposal, its lines and evidence
```

Since `F6-48` ([ADR 0086](docs/architecture/adr/0086-business-mix-beta.md),
migration `0057`) a company with more than one business gets a **business-mix
beta**, as Damodaran weights a multibusiness firm. `sec-xbrl-business-lines-1.0.0`
reads from the 10-K's XBRL instance the fiscal year's revenue on
`StatementBusinessSegmentsAxis` and `ProductOrServiceAxis` (alone or with
`OperatingSegmentsMember`), because neither axis is enough: Apple segments by
geography and Corning tags its segments as products. The AI (`business-mix-1.0.0`)
picks one axis, lines that partition revenue, and one Damodaran industry per line
with an Item 1 quote; it never writes an amount, and `business-mix-policy-1.0.0`
rejects unoffered, repeated or cross-axis lines, keys outside the betas release,
quotes outside Item 1 and lines more than 2 % off the year's revenue. An answer
with one industry is stored but never enters a run. `business-mix-weights-1.0.0`
weights each industry by revenue × its EV/Sales (`damodaran.ev-sales-us`, the
`psdata.html` page) and blends the cash-corrected unlevered beta and the target
D/E with those weights; Hamada relevers as usual. Only beta and structure move:
margins, terminal ROC, R&D life and sales-to-capital keep the company's own
industry. An owner declaration by CIK in `declared-business-mixes.ts` (empty) is
the lock. `costOfCapital.businessExposure` and `qualitativeDecisions.businessMix`
are frozen **only with a mix** (`cost-of-capital-1.2.0`,
`qualitative-decisions-1.2.0`); without one the run is `1.1.0` byte for byte.
The job asks it as the fourth qualitative task (`valuation-qualitative-1.1.0`),
one more SEC request for the instance. Measured on a replica at one cutoff,
without → with: GOOGL 12.00 → 8.70 % (P/V 1.18 → 0.87), AAPL 10.78 → 8.93 %, AMZN
7.49 → 7.64 % (worth more: the mix's D/E lowers the terminal WACC), GLW 8.36 →
8.69 %; USD 0.044 for the four. The mapping decides the number (the iPhone as
`telecom-equipment`, cloud as `computer-services`); the owner corrects it by
declaration.

Since `F6-49` a filer that publishes shares and EPS only by class is valued.
Without an undimensioned diluted count in the series, the job reads the
10-K's XBRL instance (`sec-xbrl-share-facts-1.0.0`: shares, USD, USD/share and
`pure`, with `decimals`, two metered requests, the current CIK and then its
declared predecessors) and `diluted-shares-reconciled-1.0.0` takes the **one**
count whose diluted EPS reproduces net income within the printed rounding —a
class's diluted shares (Visa's class A: 23,504 / 1,907 = 12.32; HSY, STZ), or
basic shares that reconcile the undimensioned diluted EPS (ExxonMobil)—; none or
two are named, classes are never summed. `completeness-profile-1.4.0` counts and
freezes it only when used; otherwise the profile is `1.3.0` byte for byte. A CIK
that declares its conversion (`DECLARED_SHARE_CLASS_CONVERSIONS`, Visa) gets
`shares-outstanding-classes-1.1.0`: each cover class weighed by the rate its own
filing tags in its extension, the valued class at one, preferreds at their
as-converted shares, and the total within 1 % of the filing's as-converted
total (measured −0.19 %). Equity published only including noncontrolling
interests is zero NCI only with evidence (`noncontrolling-interest-evidence-1.0.0`,
ADR 0054 amendment): the equity statement of the balance's own filing adds up
with no NCI component. Capex also reads `PaymentsToAcquireProductiveAssets`,
`…OtherPropertyPlantAndEquipment` and `PaymentsForCapitalImprovements`
(`sec-core-concepts-12.0.0`, `annual-fundamentals-1.9.0`; 31 of the 43 filers
without the PP&E concept). Measured on a replica: V `requires_review` 524.03
(61 % terminal margin), HSY and STZ `computed`, XOM `requires_review`.

Since `F6-52` a lineage segment is read in pages of 1,000 through a keyset
cursor (`after`: revision group, revision number) up to 20,000 revisions
(`lineage-read-pages-1.0.0`), still failing instead of truncating: GE held
1,598. GE is declared `aerospace-defense` by the owner (SIC 3600 has no row).
A filer that publishes only domestic and foreign pretax income gets
`pretax-income-1.0.0` (`sec-core-concepts-13.0.0`, `annual-fundamentals-1.10.0`,
owner's decision with the measured table): their sum, only without a published
total, for a full fiscal year at 21 % and when the federal statutory tax of the
rate reconciliation ÷ 0.21 is within 0.5 % (Quest, Iron Mountain and Tesla
publish parts that do not add up to the total). The item carries the concept
`derived:PretaxIncomeDomesticPlusForeign`, no observation and the flag
`pretax_domestic_plus_foreign`; `normalization.facts.pretaxComposition` freezes
the three parts only when used. Measured on a replica: PSX `normalized_fcff`
73.60 against 236.95, GE `fcff_three_stage` 193.83 against 318.03.

Since `F6-50` (ADR 0061 amendment, owner's option (a)) an insurer whose 10-K
tables the HTML reader does not recognize gets its financial base from the
same 10-K's XBRL instance (`financial-xbrl-evidence-1.0.0`, one more metered
request): parent `StockholdersEquity` only with preferred stock **published** at
zero, `NetIncomeLoss` only if some basic EPS reproduces it, distributions from
the cash flow (an unpublished one is zero only if clean surplus closes within 2 %
of income), and statutory capital, claim reserves or credit allowance as dated
diagnostics; JPM and PRU still read their HTML tables. Without a transcription
or XBRL options the financial assembler uses `not_subtracted`, as FCFF does.
Measured on a replica: BRK-B `excess_return` 393.38 against 577.21, `screening`.

Since `F6-53` (ADR 0061 amendment, owner's decisions) SIC 6211 is the
`broker_dealer` profile (`sec-sic-profile-3.0.0`), valued with the same
`excess_return` model and its own selection version (`method-selection-0.7.0`);
a `broker_dealer` without evidence reads absent when `bank` is absent, so
`2.0.0` snapshots replay. Migration `0058` lets `valuation_jobs` store it. A
broker-dealer goes straight to the 10-K XBRL: `financial-xbrl-evidence-1.1.0`
takes parent equity (or the total less `MinorityInterest`), subtracts preferred
stock published at both closes —`us-gaap` or the same name in the filer's
extension (MS)—, reads income available to common through the basic-EPS bridge
(within 1 % naming `participating_allocation_unpublished`, GS), and the payout
of the 10-K's three fiscal years capped at one
(`financial-payout-three-years-1.0.0`, frozen in the optional
`derivedFinancial.payoutBasis` and recomputed by the policy). A year the 10-K no
longer tags comes from `companyconcept` (one more request); undisclosed
dividends are zero only if retained earnings roll exactly with income (HOOD).
Missing regulatory capital or allowances are named, not blocking, for a
broker-dealer only. Measured on a replica: HOOD 15.23 (P/V 4.32), SCHW 34.50,
GS 456.43 (payout 100.6 % → 100 %), MS 82.82, RJF 93.45; IBKR stays without
repurchase evidence (Up-C).

`F6-54` ([ADR 0087](docs/architecture/adr/0087-foreign-private-issuers.md),
measurement only) decided how 20-F filers enter: value in the reporting
currency with that currency's risk-free and convert only the value per share at
the same day's Yahoo FX pair; SPOT, NVO and TSM first (`F6-55`), ASML next, NU
out. Measured: `companyfacts` lacked the April 2026 20-Fs of TSM and NU (the
filing's instance has them), no 6-K carries XBRL since 2021 (annual base only),
and the ADS ratio is not in the XBRL. Since `F6-55` (done 2026-11-26; NVO was `F6-58`) increment 1
`followed-filer-eligibility-1.1.0` admits a 20-F only for a CIK in
`DECLARED_FOREIGN_FILERS` (Spotify, EUR) and `sec-core-concepts-14.0.0` stores
53 `ifrs-full` concepts with their original names. The risk-free rate is the
ECB's (EUR AAA curve daily, Danish 10-year monthly); TWD has no machine-readable
official source, so TSM waits. Increment 2 values SPOT in EUR (owner decisions
with the measured table): `annual-fundamentals-1.11.0` reads each item's
`ifrs-full` concept after the `us-gaap` ones, takes `LeaseLiabilities` as a
finance lease (IFRS 16: debt, interest already below EBIT, named
`ifrs16_lease_in_debt` by `lease-capitalization-1.1.0`), never reads
`FinanceCosts` as interest, composes D&A from its two lines only without a total,
and reads a monetary item only in the currency of the latest revenue (which also
fixed two US filers with EUR commercial paper or debt instruments).
`ecb-data-portal` (free use citing the ECB, 20/day) feeds the reference dataset
`ecb.eur-aaa-par-10y` —the AAA **par** yield, last ten days per release,
`ecb-sdmx-csv-1.0.0`, `pnpm risk-free:record`—; `cost-of-capital-1.3.0`, only
for a non-USD run, takes its last point on or before the `as_of` (7 days at
most) net of Germany's spread and the **declared** domicile
(`DECLARED_FOREIGN_FILERS.domicileCountry`) for tax and CRP. EUR/USD is
`fx-eur-usd` (`EURUSD=X`) in `benchmark_prices`; `market-price-comparison-1.1.0`
converts the listed close at the same day's rate (`no_fx_at_as_of` otherwise),
`price` stays in the run currency, and the CEDEAR readings use the listed close
(`cedear-peso-value-1.1.0`). `valuation-data-1.2.0` asks for the curve
(`risk-free-freshness-1.0.0`) and the rate, never blocking. SPOT is declared
`entertainment` (SIC 4832 gave `broadcasting`). Measured on a replica: SPOT from
nothing to `computed` in 12 s, 427.18 EUR against 562.35 EUR (P/V 1.32).
Increment 4: `locateLatestAnnualReport` takes the form the CIK files (a declared
filer's original 20-F, never a 10-K), so the operations-mix task reads SPOT's
«Revenue by country» against its EUR revenue with the same prompts (359.17 EUR,
rigor `standard`); IFRS options with a USD strike are `F6-57`.

Since `F6-58` (done 2026-12-28, ADR 0087 amendment, no migration) a declared
filer may list an ADS. `declared-foreign-filers-1.1.0` carries its depositary,
class, exact ratio and 20-F quote (Novo Nordisk, class B, 1:1, DKK); constituting
opens the depositary, the underlying share without a listing, the ADS as
`depositary_receipt` and an `adr` program. `reporting-issuer-1.0.0` follows only
an `adr` to the issuer that reports. The run's subject is the ADS with
`depositaryRatio` frozen; the value stays per share in DKK and
`market-price-comparison-1.2.0` brings the ADS close to it by rate and ratio.
The risk-free is the ECB's monthly Danish 10-year (last closed month). The CEDEAR
registry reads only `cedear` programs. Alpha Vantage publishes consensus in the
**statements' currency** without saying so (measured on NVO and SPOT): the Forward
P/E converts each close at its own day's rate, or is refused. Measured on a
replica: 1,142 DKK against 277, because `fcff_three_stage` repeats a 20.4 % CAGR
after a 6.4 % year.

Since `F6-56` (done 2026-12-28, ADR 0087 amendment, no migration) ASML is valued in EUR
from a `us-gaap` 20-F (`declared-foreign-filers-1.2.0`). Its HTML does not fit through
the egress door, so the declaration's `annualReportText: "xbrl_text_blocks"` makes the AI
tasks read the notes from the XBRL instance (`sec-xbrl-text-blocks-1.0.0`): only the
financial statements, never Item 1 or the MD&A. Do not raise the door's limits for it.
Measured on a replica: 1,522 EUR against about 1,313.

Since `F6-59` (done 2026-12-28, ADR 0063 amendment, no migration) growth runs use
`derived-growth-trajectory-2.0.0`: years 1 and 2 from the stored revenue consensus
(`consensus-revenue-path-1.0.0`, its own module, shared with `fcff_base`),
uncapped and possibly below the terminal rate; year 3 holds year 2's rate capped at
30 %; years 4–10 converge. Without a usable consensus the numbers are `1.0.0` with
the reason frozen. A 20-F filer declares `consensusCurrency`, measured against its
own revenue, so SPOT's `fcff_base` uses it too. Measured: NVO 1,142 → 465 DKK,
LLY P/V 0.86 → 1.30, NVDA 0.54 → 0.28 (its current margin is held for ten years).

Since `F12-01` (done 2026-12-22, [ADR 0088](docs/architecture/adr/0088-market-calendar-agenda.md))
the portal knows when New York trades. `declared-market-sessions.ts` holds the
NYSE's 2026–2028 holidays and early closes as the exchange published them;
`market-sessions-1.0.0` says whether a date trades and its regular hours in New
York and Buenos Aires, the offset taken from `Intl` (Argentina has no daylight
time, so the open moves between 10:30 and 11:30), and a date outside the
declaration is `undeclared`, never an assumed session. It is repository code: it
opens no database or network and renders in any mode. `/calendario` sits next
to Inicio (month grid, «Lo que viene» with holidays, early closes and the clock
shift, provenance), and `MarketStrip` puts «Hoy · Mañana» on Inicio, `/cuenta`
and `/plan`. Extended hours depend on the broker and are not declared. Increment 2 asks
Schwab (`/marketdata/v1/markets?markets=equity&date=`, one `GET` per date, today
and the next session, never stored) through `checkMarketHours`, a Server Action
with no input, on `/calendario` and `/cuenta`: `schwab-market-hours-1.0.0` is a
closed parser built from a third-party schema and confirmed by the owner's
account; a refusal names the key path (no values) in the page and the log;
`session-corroboration-1.0.0` compares the regular session to the instant, says
«Schwab coincide» with Schwab's extended hours, or names the difference (for
that day Schwab wins). The phase's gate still needs it on an early close and a
holiday (2026-12-24 and 25).

The agenda (`F12-02`–`F12-04`, migration `0059`) stores every dated event as an
append-only revision chain in `calendar_event_revisions` —a moved date, time or
estimate is a new revision, the previous one stays visible— filled on open by a
one-item `market_calendar_refresh` job per source under the usual lease, budget
and kill switch: Alpha Vantage's `EARNINGS_CALENDAR` (one request per New York
day; `earnings-exposure-1.0.0` flags a swing position or idea reporting within 5
sessions, an unknown time counting as inside, and marks «Reporta hoy» for day
only with a known time), FRED's release dates for the declared US releases
(`declared-macro-releases.ts`, `FRED_API_KEY` added by the door as `env_query`)
plus the declared FOMC meetings, and the BCRA's report calendar
(`bcra-report-calendar-1.0.0` checks the list's title before reading). INDEC
publishes no structured calendar, so its semester is transcribed from the PDF in
`declared-indec-calendar.ts`; `/argentina` marks «Esperado hoy» until the block
reads the scheduled period, next to ADR 0079's «Nuevo». Treasury auctions stay
out (owner).
Since the owner's 2026-11-26 review, `/calendario` is one workspace
(`CalendarWorkspace`): the month grid carries the agenda inside each day as
chips coloured by region —EE. UU. red `--region-us`, Argentina celeste
`--region-ar`, by their flags (owner, 2026-11-27), always with the region's
name— and «Lo que viene» sits beside it from `xl` (below it otherwise), listing
from the chosen day in three-week steps. One filter (region, high importance)
drives both; `agenda-items.ts` builds the list. Earnings live outside the month
(owner, 2026-11-27): `EarningsWeekCard` sits under it at full width, each
weekday a column split into «Before open» and «After close», each ticker a
stored logo (`TickerMark`) with the symbol beneath, and a «Sin hora» strip
when the source gives no session (`earnings-week.ts`); followed companies first
and in bold, week by week up to the last report. The UI says «earnings», never «resultados».

Since `F12-05` (ADR 0088 decision 8) the price rules know the calendar:
`sector-price-freshness-2.0.0` and `ticker-price-freshness-2.0.0` take the last
settled New York session from `market-sessions-1.0.0` —a NYSE holiday asks for
nothing, a session settles 60 minutes after **its** regular close (an early
close at 13:00)—, and a date outside the declaration falls back to `1.1.0`'s
weekday at 22:00 UTC, named `undeclared_weekday`. An open job planned with
`1.1.0` still runs. `latestSettledWeekday`/`sessionSettledAt` stay for the ECB
curve and the consensus dating. `trading-session-ny-2.0.0` (`preparedSessionOf`)
is the session an instant prepares —today before its regular close, else the
next declared session—, so a pre-market idea written on a Sunday, the night
before or on a holiday links to the next session's trade; fills keep
`tradingSessionOf` (`1.0.0`) and stored links are not recomputed.

Company logos are loaded by the **browser** from logo.dev
([ADR 0062](docs/architecture/adr/0062-company-logos-browser-loaded.md)): the
free plan forbids storing them, so the CSP opens `img-src` to
`https://img.logo.dev` only, the publishable `LOGO_DEV_PUBLISHABLE_KEY` is read
per request (`requestCompanyLogoUrl`), and `CompanyMark` falls back to a local
monogram without a key or on a 404. Never route them through `next/image`: its
optimizer would fetch and store them server-side, outside the egress door.
Storing logos (Wikidata domain + Hunter) was measured in `F6-26` and dropped:
48 % useful against logo.dev's 100 %. The browser cache is the only cache:
logo.dev sends `max-age=86400` on the logo and on the 404, so every surface
uses the **one URL per ticker** `companyLogoUrl` builds — another size or
format is another cache entry and doubles the requests.
Metric names lead with their English term from `src/app/_components/financial-terms.ts`.

Since `F6-12` `/valuacion` is only the entry: it enqueues and navigates to
`/valuacion/[ticker]`, whose `ValuationRunner` follows an open job, announces its state
inline and re-reads the page in place with `router.refresh()` when the run is recorded.
The page reads decision first (value with its bear–bull range, price and what it
requires, scenarios), then how it was reached, then evidence and controls.

Since `F6-17` ([ADR 0058](docs/architecture/adr/0058-didactic-valuation-result.md))
the result reads from the decision to the audit: price against value
(`valuation-verdict-1.0.0` places the close in the bear–base–bull range, never
«cheap» or «expensive»), what the price requires in words, how the company has
been doing (`company-trajectory-1.0.0`: six **reported** metrics read at the run's
own cutoff through `readAnnualFundamentals`, nulls with a reason), why the model
gives that value (`value-chain-1.0.0`, six steps, amounts in words through
`formatCompactAmount`), scenarios, CEDEAR, and nine folded `<details>` holding
everything the page showed before. English texts stored in the snapshot are
translated at render time (`storedTextEs`); the snapshot and its hashes do not
move. Cyclicals, financials, growth and REITs have engines since Phase 4 but run
only from the CLI; `F6-18`–`F6-21` brought them to the job, one archetype per slice.
REITs (`F6-22`) reach the job only as a traceable refusal: none of 27 index 10-Ks
has an AFFO reconciliation `affo-reconciliation-1.0.0` admits, and the owner
closed the slice there.

Since `F6-18` ([ADR 0059](docs/architecture/adr/0059-derived-cycle-normalization.md),
migration `0036`) the job values cyclicals and commodities with `normalized_fcff`:
`derived-cycle-1.0.0` builds five to ten consecutive fiscal years from the stored
series, each with the lease and R&D capitalization of its own facts and the base year
equal to the normalization's adjusted EBIT; the margin converges to the cycle mean in
three years, sales grow at the terminal rate from year 1 (the 2020–2025 window starts at
a cycle trough), and bear/bull move the target to the worst and best positive margin of
the cycle, to four decimals. `applyDerivedCycle` is shared by the assembler and
`assumptions_derived_recomputed`, so `fcff_base` snapshots keep their hashes. A cyclical
that only lacks `cycle_margins` still reaches the AI step, because the history needs the
cost of capital and that may need the AI's industry. Cycle runs are `screening` and
always `requires_review` (`cycle_model_experimental`). CAT and DE still stop on debt
with no recipe (captive finance arms, `F6-23`).

Since `F6-51` the status reads in two causes (`run-review-1.0.0`, read time,
never stored): a method's fixed label (`growth_`, `cycle_`, `financial_`,
`reit_model_experimental`, taken from the stored check) shows as «Experimental»,
apart from «Requiere revisión», which only a review check that failed in that
run raises, named with its case (base, bear, bull). The list
(`valued-companies-1.1.0`), the page's header, alert and checks table, and the
MCP read it; the stored status, snapshot and hashes do not move.

Since `F6-19` ([ADR 0060](docs/architecture/adr/0060-valuation-peer-context.md))
the result reads the gap against what else was valued (`valuation-peer-context-1.0.0`),
at render time and never in the snapshot: the model (median price/value of every
company's latest `computed` or `requires_review` run with an `as_of` up to seven days
before the company's), the sector (median price/value, P/E and EV/EBIT among valued
peers of its sector at the company's cutoff) and the company against the sector. Each
peer uses its own run's close through `market-price-comparison-1.0.0`; P/E is cover
shares × close over the base year's reported net income at that run's cutoff, EV/EBIT
the run's own bridge and adjusted EBIT, and a `missing` claim leaves it null. Below
three values there is no median, only «pares insuficientes» with its `n`. There is no
sector batch: the sample grows with what the owner values (owner's decision).
`listLatestInWindow` reads one run per company with `DISTINCT ON` and fails above 600
instead of truncating.

The run history (`F6-02`,
[ADR 0047](docs/architecture/adr/0047-valuation-run-history.md)) lists a
ticker's last 20 completed jobs at render time (its `loadValuationHistory` action was
removed in `F6-12`, once nothing called it). Refreshing is enqueuing again: `valuation_runs`
is append-only and an identical snapshot returns the same run.
`valuation-run-comparison-1.0.0` compares snapshots section by section by
canonical hash and keeps the cutoff (`knowledge`, `asOf`) apart, so a refresh
that only moved the cutoff reads «only the cutoff». It never compares results.
A run is ~21 kB.

```bash
pnpm damodaran:record                              # dry run: the four pages, one request each, writes nothing
pnpm damodaran:record --dataset damodaran.betas-us --apply
```

Also hand-run (`F3-04`, [ADR 0032](docs/architecture/adr/0032-damodaran-reference-datasets.md),
migration `0023`). Four Damodaran tables —US industry betas, country risk,
historical implied ERP and the synthetic-rating table— read from their **HTML**
pages by `damodaran-html-1.0.0`, which checks headers before reading a row.
Since `F5-05` ([ADR 0034](docs/architecture/adr/0034-operations-weighted-country-risk.md))
country risk and its nine GDP-weighted regions come from the **`.xlsx`** instead
—one download, two datasets (`damodaran.country-risk`,
`damodaran.country-risk-regions`), so a regional and a country CRP never come
from different releases— read by `xlsx-sheet-reader-1.0.0`, an in-repo reader
over `node:zlib`: central directory only, four known parts, 4 MB per part and
8 MB in all, CRC32 checked, no ZIP64, encryption or `DOCTYPE`. The file name
changes with every update and is pinned in `damodaran-datasets.ts`; the
allowlist opens that exact path. A cell's double (`4.2000000000000003E-2`) is
moved to a decimal by shifting the point, never through `number`. Automated access is `owner_accepted`; the
terms allow research use with attribution and forbid reselling, so the page is
never stored and fixtures are synthetic. Each page is a **release**
(`reference_dataset_releases` + `reference_dataset_rows`) whose `available_at` is
the observation, because the pages say «January 2026» and still patch rows
mid-cycle. Same content is a `duplicate` run; new content supersedes; the run's
idempotency key is the transition, so content that comes back is a new release.
Read at a cutoff through `readReferenceDataset`. Measured: 370 rows, 240 kB.

```bash
pnpm bcra:catalog                              # dry run: catalog + methodology (9 requests), reconciles the declared set
pnpm bcra:catalog --apply                      # records the definitions that changed
pnpm bcra:series --variable 30                 # dry run of one declared series
pnpm bcra:series --declared --apply            # the 35 declared series: full history first, one page after
pnpm bcra:series --variable 1 --full --apply   # re-reads the whole history
```

Phase 9 starts with the BCRA (`F9-01`,
[ADR 0065](docs/architecture/adr/0065-bcra-monetary-catalog-vintages.md),
migration `0046`), hand-run. Rights are `approved_personal` with automated
access `allowed` (the APIs page offers it; non-commercial, cite «BCRA»); raw
payload, public display and AI are `restricted`. The cable only carries `fecha`
and `valor`, never a publication or revision date, so `available_at` is the
**observation**: the CER is published weeks ahead and September inflation is
dated the 30th. Each variable is a `macro_series` (integer surrogate) with
`macro_series_definitions` as temporal versions —description, unit,
frequency, BCRA currency code, methodology; the catalog's last date and value
are volatile and stay out—, a catalog that would close over a tenth is refused
(`withdrawal_guard`). Points are revision chains in
`macro_series_observations`; a point that stops coming inside the window is a
`withdrawn` revision, never a null or a zero. The first download **pins the
basis** (frequency, unit, currency) and a later definition that changes it
refuses the series (`definition_basis_changed`). The API charges per request,
not per point (3,000 per page, newest first), so
`bcra-revision-window-1.0.0` downloads the whole history once and then **one
page** per series, comparing stored points from its oldest date
(`selectionAnchorOn`); a run revising or withdrawing over a tenth of what it
compared is quarantined (`mass_change_guard`, `--accept-mass-change`).
`bcra-monetarias-v4-1.0.0` closes the envelope and every row's key set per
endpoint; the catalog's `count` is what **remains** from the offset while the
methodology's and data's is the total, and the data must be strictly
descending. Observations exist only for `declared-bcra-series.ts` (the 35
«Principales Variables» of 2026-11-02). Reads go through `readMacroSeries`;
points dated after the effective date are counted (`aheadOfEffective`), not
hidden. Measured on an empty replica: 1,610 definitions in 9 requests; 198,529
points in 89 requests (25 MB, ~130 B/row); a refresh is 35 requests; 35 of 35
reconcile with the catalog's last value. The data lives in Production's Neon
(loaded 2026-11-03, 239 MB in all); the personal database has none.

```bash
pnpm macro:transform --variable 15                         # real by CPI, real by CER and dollars; reads only
pnpm macro:transform --variable 15 --kind real_cpi --base 2016-01
```

Transformations are reads, never data (`F9-02`,
[ADR 0066](docs/architecture/adr/0066-macro-real-and-dollar-transformations.md),
no migration). `macro-transform-1.0.0` transforms only `En millones de ARS`
amounts: the month-end stock by the CPI chained from monthly inflation
(`bcra-cpi-chain-1.0.0`, the default, since 1943), each day by the **same
day's** CER (since 2002, ~45 days behind the CPI: `cer_lags_cpi`) or wholesale
rate. `MEyML` series (deposits, loans) reach dollars only, because deflating
foreign currency valued in pesos turns a devaluation into real growth; rates
are `not_peso_amount` (both owner decisions). A point without a reference is
`null` with a reason, the series and its reference are read at one cutoff, the
result publishes each series' own dates, and a reference whose basis moved is
`reference_basis_unexpected`. `cpi-chain-reconciliation-1.0.0` checks twelve
chained months against published year-on-year inflation (992 months, max
0.43 % of the level, tolerance 0.5 %), and
`declared-transformation-caveats-1.0.0` names the intervened INDEC years, the
2015–2016 provincial CPIs, both exchange controls and the CER lag.

```bash
pnpm bcra:fx                          # dry run: currency master + USD, EUR, BRL, CNY quotes
pnpm bcra:fx --apply                  # full history the first time (31 requests), one page after (5)
```

Official FX (`F9-03`,
[ADR 0067](docs/architecture/adr/0067-bcra-official-fx-quotes.md), no
migration) adds BCRA Estadísticas Cambiarias v1 as its own source
(`bcra-cambiarias-v1`, the monetary API's rights, 100 requests/day): the
daily quote the BCRA publishes for USD, EUR, BRL and CNY since 1992, keyed by
ISO 4217 numeric (`bcra-cambiarias-v1:840`). Its methodology is unpublished, so
it is described as published by the BCRA and nothing more. The BCRA series
registry takes a `BcraSourceProfile` (monetary by default, byte for byte).
`bcra-cambiarias-v1-1.0.0` paginates by **quote**, not day —`count`, `offset`
and `limit` count quotes—, joins identical copies of a day even across a page
boundary, rejects by name a day with two values (5 days, e.g. 2017-09-06: 37.35
and 17.215), asks up to Buenos Aires' date, and leaves a repeated master code
ambiguous (`NIO`). `usd_spliced` divides by the wholesale rate from its first
day and by the BCRA quote before it, naming the splice and its level gap
(2.08 % on 2002-03-04); `usd_wholesale` is unchanged. Banco Nación has no API
and waits for `F9-05`. During exchange controls the official rate misreads
dollars —Galicia's implied CCL sits 41 % and 75 % above the wholesale rate at
the median of each control—, so `F9-07` adds an ADR-implied CCL shown **next
to** the official conversion, never swapped in silently (owner decisions).

```bash
pnpm ccl:ingest                       # dry run: both legs of the ten declared ADR pairs (20 requests)
pnpm ccl:ingest --apply               # raw leg closes since 2000
pnpm macro:transform --variable 15 --kind usd_ccl   # dollars at the implied CCL, with the yearly gap
```

The implied CCL (`F9-07`,
[ADR 0068](docs/architecture/adr/0068-implied-ccl-adr-pairs.md), migration
`0047`) is the owner's answer to exchange controls. Ten ADR pairs are declared
in `declared-adr-pairs.ts` with **dated** ratios verified on raw closes against
the wholesale rate in 2016–2019 (GGAL, BMA, BBAR, TEO, EDN, PAM, CEPU, LOMA,
SUPV, YPF; YPF moves from 1 to 10 local shares at its 2026 split, which Yahoo's
adjusted series hid by dividing all local history by ten). Each leg is stored
**raw** in `adr_pair_closes` —outside the identity graph, like `^SP500TR`—,
with the open session dropped by its own market's rule and its currency
enforced; its availability is its run's `recorded_at`. `ccl-implied-1.0.0` is
the median of the pairs whose two legs closed the same day and needs three
(`insufficient_pairs` otherwise); `fx-gap-1.0.0` is CCL / official − 1 on days
both published. `usd_ccl` sits **next to** `usd_wholesale` and `usd_spliced`,
never instead of them, with the `ccl_implied_market_rate` caveat. Yahoo stays
`owner_accepted`. Measured: CCL on 6,489 of 6,490 days since 2000, median
spread between pairs 3.8 %, yearly median gap 35–55 % in 2012–2015 and
69–103 % in 2020–2023, 0–2 % without controls.

```bash
pnpm argentina:indicators --declared                 # dry run: 25 series (19 INDEC, 6 Series de Tiempo), writes nothing
pnpm argentina:indicators --declared --apply         # records definitions and point revisions
pnpm argentina:indicators --indicator emae_sa --apply
```

Activity, fiscal and external (`F9-04`,
[ADR 0069](docs/architecture/adr/0069-argentina-activity-fiscal-external.md),
migration `0048`, [runbook](docs/runbooks/indec-token.md)), hand-run. INDEC
opened its **Catálogo API-INDEC** on 2026-11-02 (beta, PostgREST, 1,000 rows
per response, no publication dates) and it is the source of the EMAE: original,
seasonally adjusted, trend-cycle and the 16 sector indices (`indec-api`). The
owner's JWT lives in `INDEC_API_TOKEN`, **expires after 12 months**, and the
egress door adds it only towards the two EMAE services, exactly like the AI
keys; a `401`/`403` stops the run as `unauthorized`. Measured first: the
Series de Tiempo distributor was a month behind and carried a stale July EMAE
(151.554 against 151.512), INDEC's trade rows do not add up to the published
total (959 suppressed `s` cells and an 814 M «confidential» heading in August
2026), and the IMIG's monthly financial result comes back empty. So the
distributor (`argentina-series-tiempo`, CC BY 4.0 per dataset) keeps the ICA
totals, the IMIG primary result and net interest, and annual nominal GDP. Each
series declares its source in `declared-argentina-indicators.ts`; moving it is
declaring another series. Definitions (`argentina-indicator-1.0.0`) add
per-service `filters` and a `scale`, so «Millones de pesos» and «Millones de
pesos corrientes» compare by magnitude; points keep INDEC's conventional sign
in `source_note`, and a changed sign is a revision. `indec-api-1.0.0` closes
the column set, filters, `periodo`/`anio`/`mes` and signs per service, and a
declared series with zero rows is `no_rows` (a renamed sector), never «nothing
to record». Every run compares the whole history
(`argentina-indicator-full-history-1.0.0`): withdrawn points are nulls with a
reason, and more than a tenth changed is `quarantined` until
`--accept-mass-change`. Reads stay pure: the seasonally adjusted change matches
INDEC's published one to 2.5e-14 pp over 271 months, primary result over GDP is
1.78 % (2024) and 1.38 % (2025), and the computed trade balance matches the
published one to 1.4e-12 M USD over 416 months. Measured on an empty replica:
25 series, 6,694 points, 25 requests, ~2 MB.

`/argentina` (`F9-06`) is the Phase 9 surface: five summary cards and five
blocks —activity with a 16-sector year-over-year table, wholesale dollar with
the implied CCL and the bands, inflation and reserves, primary result over GDP
by complete year, and goods trade— read through `loadArgentinaDashboard` at one
cutoff (`argentina-dashboard-1.0.0`). Every block keeps its source and its own
last date in view, its equivalent table and its methodology folded; readings
describe and never explain or forecast. The 25 indicators come back in two
queries (`allObservationsOf`, observations before definitions so a concurrent
run cannot break the read) and the CCL reads only its two-year window
(`fromOn`). Observations are inserted in batches of 1,000: row by row, the
first Neon load took over twenty minutes. From this host the page takes 12–17 s
against Neon (~450 ms per query); Production runs in `iad1` next to it.

Opening `/argentina` is asking for what it lacks (`F9-12`,
[ADR 0070](docs/architecture/adr/0070-argentina-refresh-on-open.md), migration
`0049`), like the sector matrix. `argentina-refresh-freshness-1.0.0` decides on
checks, not data, because no source dates its publications: the seven BCRA
series the page reads and the twenty CCL legs are due after 20:00 Buenos Aires
(23:00 UTC) of each weekday, INDEC and Series de Tiempo once per Buenos Aires
week since `argentina-refresh-freshness-1.1.0` (Monday 00:00). A check is the subject's latest ingestion run —a hand-run command counts—
or the latest refresh job that finished it; indicator runs are keyed by
indicator ID. `refreshArgentinaData`, the third downloading Server Action,
takes one boolean (`retryFailures`) and plans one `argentina_data_refresh` job
per source with only the stale subjects, so each runs under its own lease,
budget and kill switch with the commands' own recorders; a failure is not
replanned until «Reintentar», a stopped source gets no job, and the render only
reads (`readArgentinaRefreshReadiness`). Measured on an empty replica with the
BCRA catalog: 52 items in four jobs, 0 failed, «Datos al día.» after 98 s with
the page reloaded; a second visit plans nothing.

The charts of `/argentina` are walked, not just looked at (`F9-13`). `argentina-dashboard-2.0.0` sends every monthly series whole and a
daily one day by day for five years plus at every month's close
(`month-end-close-1.0.0`, the month's last published value, never an
average); the CCL is read whole. `TimelineChart` reads any point by mouse,
touch or arrow keys in a fixed strip; ranges go
1A to Máx with the resolution named; log scale is offered only for levels and
disabled when a value is ≤ 0; «Comparar dos puntos» uses `point-change-1.0.0`
(ratio for a level with a strictly positive base, difference for a rate or a
balance). `argentina-timeline-1.0.0` declares presidencies since 1983 and five
regimes with their norms, drawn above the plot and never claiming a cause.
`government-comparison-1.0.0` reads each term from its inauguration (base:
last close before, or the month before; the inauguration month counts for
the incoming term; a gap breaks the line and ends a cumulative path;
interims stay out), shown by `GovernmentChart`. This replaces `F9-06`'s
«Recharts sin tooltip». The valuation projection chart gained the same
per-year reading. Reviewed on Production's data: a daily trace bridges nulls
up to a week apart (rows are the union of dates), linear ticks are round
(`linearTicks`), the idle reading is the last row with a value, and a pinned
point comes from the pointer position, never Recharts' stale click index.

Since `F9-14` the walked point also carries a crosshair (`HoverLayer` in
`chart-hover.tsx`): a dashed horizontal to the Y axis for the series nearest
the pointer with its value on the axis (`axisReading`, one decimal finer than
the ticks), and a label beside the point that flips sides and is not drawn
when it fits on neither (a phone; the strip already says it). It lives
**outside** the Recharts tree, placed by `toPixel` over the area
`PlotAreaProbe` reports, and both charts memoize their drawing by hand: the
React Compiler is **not** enabled, and without that every pointer move
re-rendered the whole chart (p95 66.7 ms per frame at 4× CPU, 16.7 ms after).
Recharts 3.8 layers carry `tabindex=-1`; `ChartContainer` removes their
outline so a tap does not frame the plot.

```bash
pnpm argentina:indicators --soy                      # dry run: pizarra, BNA, ZS=F and crop estimates (5 requests)
pnpm argentina:indicators --soy --apply
```

Soy (`F9-05`, [ADR 0071](docs/architecture/adr/0071-soy-basis-sources.md),
no migration). Seven series in the indicator registry of `F9-04`, declared apart
in `declared-soy-indicators.ts` so the dashboard's read does not carry them: the
Cámara Arbitral's Rosario board (`bcr-cac-pizarra`, one `.xlsx` since 2000), BNA
divisas buyer (`bna-fx`, the rate the board converts with, not the BCRA's), Yahoo
`ZS=F` in US cents/bushel and the Ministry's crop estimates by campaign
(`magyp-estimaciones`, a form `POST`, reconciled every run against the CC BY CSV
of `magyp-datos-abiertos`). The first three and the estimates are
`owner_accepted`. `cbot-soy-front-contract-1.0.0` names `ZS=F`'s contract per
day —the nearest whose last trading day has not passed, 121 of 121 measured
days— and marks its delivery period, which is shown, never excluded (owner).
`yahoo-chart-1.3.0` dates bars in the exchange's IANA zone: `1.2.0` applied
today's offset to every bar and put each summer futures bar a day early.
`soy-basis-1.0.0` compares the three legs of one market day, never borrowing
another day's leg. `/argentina` reads them in its sixth block
(`argentina-dashboard-2.1.0`, `soy-block.ts`) and brings them up to date on
open: board and BNA daily, the estimates once per Buenos Aires day, and `ZS=F`
as one more subject of Yahoo's job, whose checks count runs in any dataset of
`recordedIn`. A future's bar enters the next day, so the latest basis is
usually the previous business day.

Since `F9-15` ([ADR 0072](docs/architecture/adr/0072-soy-gap-effective-export-dollar.md))
the soy gap —«Brecha Rosario–Chicago» on the page, the owner's word for the
basis— also reads at the dollar the exporter settled at
(`soy-effective-basis-1.0.0`): the three «dólar soja» fixed rates, or the
declared share of the BNA buyer rate plus the rest at that **same day's**
implied CCL, from the decreed spans of `soy-export-fx-regimes-1.0.0` (Decreto
576/2022 through the 80/20 blend that ended 2025-04-14); a blended day
without a CCL is `missing_ccl`. It goes next to the official one, never
instead. `soy-market-events-1.0.0` declares the soybean's export-duty changes
since Decreto 37/2019 and an April–June harvest convention; the soy chart
draws them through `TimelineChart`'s `context` in place of the general
regimes. Measured: the 2023-11-24 peak of +37.6 % reads about −29 % at the
50/50 rate, and every regime's median falls between −23 % and −37 %.

Since `F9-20` ([ADR 0079](docs/architecture/adr/0079-new-data-since-last-visit.md),
migration `0053`) `/argentina` marks what arrived since the owner's previous
visit: `argentina-news-1.0.0` compares the latest period of the EMAE, the CPI,
the REM round, the monthly primary result and goods trade read with
`system_recorded` now and at the baseline —never `public_availability`: the REM
is dated at its publication and stored days later—, as «Nuevo» (later period)
or «Revisado» (same period, another decimal); daily series are never marked.
The visit lives in `surface_visits`, one overwritten row per surface
(`surface-visit-1.0.0`): a session is views under 30 minutes apart and its
baseline is the previous session's last view, so a reload or a post-refresh
re-read keeps the marks and the first session marks nothing. The render only
reads it; `VisitRecorder` calls `recordArgentinaVisit` (no input) after the
page shows and on each new cutoff. No notification outside the page: nothing
arrives without a visit (ADR 0070).

Since `F9-22` (ADR 0070 and 0079 amendments, no migration) every figure of
`/argentina` says how current it is. `argentina-freshness-1.0.0`
(`surface-freshness.ts`) maps each tile and block to the refresh sources it
reads —the ITCRM and the REM are `manual`, never asked on open— and the
readiness and every `refreshArgentinaData` answer carry `freshness` per source
(`checked`, `pending`, `failed`, `blocked`; a due source that cannot be asked is
`blocked` from the first render). `ArgentinaFreshnessProvider` owns the polling,
re-reads the page as soon as each source finishes and shares the state:
`TileShell` mutes a pending figure and runs a line along the tile, and tints a
figure that changed with the page open («Actualizado», never stored);
`BlockFreshness` ends the provenance line. `argentina-news-1.1.0` carries each
mark's figure and the previous one (revised reads before → after). Tiles go
daily → monthly (`SUMMARY_ORDER`). Clocks are written in Buenos Aires: the
server runs in UTC and the marks hydrate.

Since `F9-23` an ⓘ next to each block title opens its guide
(`argentina-block-guides-1.0.0`, `block-guides.ts`): purpose, how to read it,
which blocks to cross it with (links) and traps, in short lines a test keeps
free of advice or forecasts. `InfoTip wide` is the 24rem scrolling variant.

Since `F9-24` (ADR 0075 amendment) the REM block's observed CPI is asked on
open: `ipc_nacional` is the one expanded INDEC series in the INDEC refresh
job. When the INDEC API lacks a month —it lagged October's CPI—
`rem-observed-ipc-1.0.0` reads the BCRA's variable 27 and the row says «vía
BCRA» (owner's decision); `rem-target-month-1.0.0` names a missing month «En
curso», «Por venir» or «Pendiente».

Country risk (`F9-19`/`F9-21`, [ADR 0080](docs/architecture/adr/0080-argentina-country-risk-source.md),
no migration) is J.P. Morgan's sovereign spread read from Ámbito's history of
closes (`ambito-riesgo-pais`, one request for everything since 1998), never
from ArgentinaDatos —a copy with truncated decimals, filled weekends and
missing days— and never the day's value, which moves during the session.
Rights are `owner_accepted` and personal only: public display, export, AI and
`ownerAssistant` are `restricted`. `ambito-riesgo-pais-1.0.0` closes the
format (header, `dd-mm-aaaa`, `^\d+,\d{2}$`), joins an identical repeated day
and leaves a day with two values out by name (`rejectedDays`, the run's
`rows_rejected`). `ar_country_risk_embi` is one series in the indicator
registry; `country-risk-index-1.0.0` dates the move from the EMBI+ to the EMBI
Global Diversified on 2025-09-30, drawn as two spans plus a vertical line,
never detected. `/argentina` refreshes it once per Buenos Aires day and reads
it as a chart (`country-risk-block-1.0.0`, `argentina-dashboard-2.5.0`);
`pnpm argentina:indicators --indicator ar_country_risk_embi` runs it by hand. Since
`summary-change-1.1.0` (owner's request) its tile replaces the primary result
over GDP, an annual figure; the change reads in basis points, red when it
rises.

Against Neon, the repo's commands need both env files, the last one winning —
an exported `DATABASE_URL` does not beat `--env-file`:
`node --env-file=.env.local --env-file=.env.neon.local --conditions=react-server --import tsx scripts/<command>.ts`.

Neon's free plan bills **network transfer** (5 GB/month), not rows scanned, and
it ran out before storage did (4.57 GB vs 340 MB on 2026-12-04,
[ADR 0090](docs/architecture/adr/0090-database-transfer-budget.md)). Every
render re-reads stored history, so a read of a big table must take only the
columns the page uses, and planning must not pull what only a worker needs
(`readLayerHead`, never the polygons). The runtime client counts the raw
socket's `bytesRead` (`transfer-meter.ts`, TLS included) and
`getRequestConfigHealth` logs `db-transfer bytes=… instance=…` after each
response. Measuring "in memory on Production" or reviewing against a Neon
branch spends the same quota: prefer the local database. Since `F10-10`
(migration `0071`) a `FOR EACH STATEMENT` trigger moves `data_versions` on
every write to the 24 tables of `DATA_VERSIONED_TABLES`, and since `F10-11`
the personal composition roots wrap the heavy reads (`readMarket`, location
state, indicators, BCRA series, CCL legs, prices, valuation runs) in
`src/server/read-cache/`: rows, never readings, kept per process while their
tables keep their version, frozen, 256 MB LRU. A new wrapped read must list
**every** table its rows come from; a read that filters by `knownAt` in SQL
is not wrapped. Since `F10-13` (migration `0072`) the identity graph
(`loadState`) and classifications are wrapped too; measured in Production,
one instance served almost every render, so `F10-12` (a shared cache) is
`deferred`. Sector downloads poll every 10 s and `/argentina` re-reads at
most every 30 s while its sources write. Since `F10-14` (migration `0073`)
the stored calendar is read whole per dataset (`readHistory`, cached) and cut
in memory by `calendar-as-known-1.0.0`; the CEDEAR registry and each
valuation run by ID are cached too. Since `F10-15` the earnings calendar resolves symbols
with `readSymbolGraph` (listings, tickers and securities with their temporal
fields only), never the whole graph.
Since `F15-05` the append-only reads (prices, events, the benchmark, CCL
legs, BCRA series, indicators) refresh **by difference** (`tail-merge.ts`):
on a version change one `repeatable read` snapshot compares per-partition row
and closed-revision counts up to the last cached date and fetches only later
rows, reloading a partition whose counts moved; price series are cached whole
and windowed in memory, and cache memory is estimated from the value
(`estimateRetainedBytes`). The same `after()` adds each response's bytes to
`database_transfer_days` (migration `0088`, `runtime` and `mcp` scopes),
`/configuracion/transferencia` reads the month (`database-transfer-month-1.0.0`:
days before the counter are `null`, the pace is from its first day), Telegram
warns once per month at 70 % and 90 % of 5 GB, and `mcp-transfer-budget-1.1.0`
stops the MCP (`transfer_budget_exhausted`) past 300 MB a day (50 until
`F15-27`). Going back to Neon's free plan:
[runbook](docs/runbooks/neon-free-plan.md). Since `F15-27` the valued-companies list
(`getValuedCompaniesReaders`) reads only its own subjects and each run's close,
**outside** the cache on purpose, because the cache holds whole graphs and series;
and overlapping MCP tools count a shared read once (`createTransferAttribution`).
Since `F15-28` (`portal-mcp-tools-2.4.0`) `argentina_series` reads only what the asked
series use: a new series must declare it in `ARGENTINA_SERIES_NEEDS`. The agent sees
`dailyUsage` (always in `get_overview`, everywhere from 70 %), and past the cap `/mcp`
still connects while every tool answers `transfer_budget_exhausted` without reading.

Since `F15-29` (in progress until seven days are measured on Neon, ADR 0090 section 14,
migration `0095`) the real-estate tables are read **by row digest**: Neon bills what the
database sends, so `createPostgresRowSource` sends the key and `hashtextextended` of every
row it holds and gets back only what differs or is gone. It assumes nothing about the
table (listings are edited in place), and each of the seven tables is read once per process
(`cached-row-tables.ts`), shared by the market and the location state. A new instance
starts from a compressed copy in `read_checkpoints`, saved after an evaluation; it is a
cache, never a source, and its `shape` is the query's own text. A job after the response is
scheduled with `afterResponse`, never `after` (a test enforces it), or what it reads is not
counted. Two evaluation runs are kept, not seven.

```bash
pnpm ai:smoke                                      # plan: the ladder, each rung's worst case, today's spend; no call
pnpm ai:smoke --rung 1 --apply                     # one real call: echo a random token, measure it
pnpm ingestion:sources --source openrouter --spend-limit 0.25 --reason "…" --apply
```

The AI layer's controls before its first task (`F5-01`,
[ADR 0033](docs/architecture/adr/0033-ai-layer-industry-resolution.md),
migration `0024`, [runbook](docs/runbooks/ai-spend.md)). The egress door now
takes `POST` for a source that declares it: a request-body ceiling, no
redirects, and a **credential the door adds** from the variable the allowlist
names, after authorizing the destination, so an adapter never sees the key.
Sources that identify as the project (`portal-financiero/1.0`) do not get the
SEC contact, and a runtime without `SEC_USER_AGENT` now builds the client and
refuses each SEC request instead. `openrouter` and `tavily` are registered,
allowlisted to one endpoint each and capped at 100 and 10 requests/day;
`sec-edgar` gained `aiTransfer: allowed`.

Counting requests does not bound a model, so each call **reserves its worst
case in dollars** in `ai_spend_ledger` before it leaves —request bytes at the
rung's maximum input price (a BPE token covers at least one byte) plus
`max_tokens` at its maximum output price, in integer nano-dollars— against USD
0.10 per task and USD 1.00 per UTC day under a per-source advisory lock, and
settles with `usage.cost`. A cut transport, an unreadable `2xx` or a missing
cost keeps counting the worst case. A stored control only lowers the day's cap.
`ai-model-ladder-1.0.0` holds three families with `zdr`,
`data_collection: "deny"`, `require_parameters` and `max_price` fixed in the
request; the runner climbs on transport failure, `429`/`5xx`, `4xx`, invalid
schema, policy rejection or abstention, stops on a rejected key, our own kill
switch or quota, and three consecutive transport failures open the run's
breaker. Each attempt stays in the ledger with requested and responding model,
tokens, cost, latency and reason. Since `F5-02` everything goes through one
composition root, `getAiLayer()` in `src/server/ai/`, which refuses in a locked
runtime before opening PostgreSQL or the egress; ESLint keeps `src/app/` from
importing `@/server/ai` or `@/modules/ai/application`, so no route or action
reaches a model until a slice opens that boundary with `TM-03`. Measured: the three rungs answered the smoke
task under ZDR for USD 0.000538 in total, each charge 11–23× below its
reservation.

```bash
pnpm valuation:resolve-industry --ticker GOOGL             # asks the ladder and reports, writes nothing (it spends)
pnpm valuation:resolve-industry --ticker GOOGL --apply     # also stores the resolution and its assertion
pnpm valuation:resolve-industry --ticker GOOGL --again --apply
```

The AI layer's first task (`F5-03`, ADR 0033, migration `0025`,
[runbook](docs/runbooks/industry-resolution.md)): the Damodaran industry of a
company whose SIC is `ambiguous`. It needs the observed SIC
(`valuation:assess --apply`). Before spending it checks the work is needed — not
ambiguous, declared by the owner, or already asked about the **same SIC and the
same 10-K** all skip, the last one for one `submissions` request and no AI.
The evidence is the latest original `10-K` accepted by the cutoff
(`sec-annual-report-locator-1.0.0`, a reader of its own so the ingestion
parser's version does not move; it falls back to a declared predecessor's CIK,
which is how ExxonMobil's new filer finds a 10-K), fetched from
`/Archives/edgar/data/` with a flat document name, cut by
`sec-10k-sections-1.0.0` to Item 1 (the **first** span of at least 2,000
characters up to Item 1A, so neither the index nor a later cross-reference
wins) and the segment note, 20 KB and 8 KB. `aiTransfer` is checked per source
before any reservation. `industry-resolution-1.0.0` sends fenced, untrusted
evidence and the candidate keys only; the answer is closed and a deterministic
policy rejects a key outside the candidates or the release, a missing or
unknown citation, and treats `low` confidence as an abstention. Every answer is
stored in `industry_resolutions` with its excerpts and hashes; a resolved one is
published in the same transaction as a `damodaran-industry` assertion available
from the instant it was resolved. `sic-damodaran-industry-1.1.0` reads it with
precedence **owner → AI → SIC**, and only while the key is still a candidate of
the visible SIC; reading it never calls a model. Measured: 16 of 16 ambiguous
companies resolved for USD 0.041, 9 on rung 1 and 7 on rung 2.

Since `F5-04` the industry task has a **last resort**: with no 10-K or Item 1
at the cutoff, or after the ladder abstains with `insufficient_evidence`, it
searches Tavily once (`tavily-search-1.0.0`: five results, excerpts of at most
1,500 bytes, no generated answer or raw page; the query is the company name and
the candidates, `industry-web-query-1.0.0`) and asks once more with the
results appended. A result's URL is provenance and is **never opened**; it is
stored as `web_search` evidence without accession (migration `0028`), and
`qualitative-decisions-1.1.0` freezes it while still reading `1.0.0`. A search
that does not come back never stops the task; `--no-web` turns it off.
Measured on the evals' three abstention cases with real searches: all three
resolved correctly on the first rung for USD 0.002.

```bash
pnpm valuation:operations-mix --ticker JNJ                 # transcribes the 10-K geographic revenue table and reports (it spends)
pnpm valuation:operations-mix --ticker JNJ --apply         # also stores the proposal, its lines and evidence
```

The first assumption the AI proposes (`F5-05`,
[ADR 0034](docs/architecture/adr/0034-operations-weighted-country-risk.md),
migration `0026`, [runbook](docs/runbooks/operations-mix.md)): the geographic
revenue mix that weights the CRP by operations. The AI **transcribes and maps,
never weights**: `sec-10k-geographic-revenue-1.0.0` cuts the table (its own
version, so the industry task's sections version does not move), and
`operations-mix-1.0.0` copies every line as printed with a verbatim quote and
maps it to Damodaran countries or regions. `operations-mix-policy-1.1.0`
rejects any amount not in its quote, any quote not in the evidence, lines that
do not add up to the total (0.5 %), a total that is not the fiscal year's
revenue (5 %, which catches the wrong table or unit), keys outside the release,
and a name match that is neither the key, a declared alias nor a list of them.
Weights are computed by code (`operations-mix-weights-1.0.0`); reconciling items
do not weigh. An owner declaration by CIK in `declared-operations-mixes.ts`
(empty) is the lock: the model is not asked. Measured: 13 of 17 non-financials
accepted for USD 0.40; AAPL, CAT, DE and GOOGL run out of output tokens on
rungs 1 and 3, which is `F5-07`'s call. `cost-of-capital-1.1.0` puts the operations-weighted
CRP in the equity premium —rows combined by GDP, the rest of the world as the
nine regions— and keeps the domicile's default spread and tax rate; without a mix
it is exactly `1.0.0`. `costOfCapital.operationsExposure` carries every
component and `wacc_built_from_components` recomputes it (methodology `0.5.0`).

```bash
pnpm valuation:market-expectations --ticker AAPL           # reads the 10-K's outlook and reports (it spends)
pnpm valuation:market-expectations --ticker AAPL --apply   # also stores the reading and its sections
```

The AI reads what the price requires against the filing (`F6-11`,
[ADR 0050](docs/architecture/adr/0050-market-expectations-reading.md), migration
`0033`, [runbook](docs/runbooks/market-expectations.md)). The model **never sees the
price nor what it requires** —both come from Yahoo and Damodaran, whose `aiTransfer` is
`restricted`, and they would anchor it—: it reads Item 1, the MD&A without its
forward-looking, critical-accounting and liquidity boilerplate, and the start of Item 1A
(`sec-10k-outlook-1.0.0`), and returns an ordinal outlook per driver (growth bands,
margin direction, advantage) with verbatim quotes (`market-expectations-reading-1.0.0`);
the policy rejects a quote outside its block and a summary number its block lacks.
`expectations-plausibility-1.0.0` maps the requirement onto the same scale in code and
says `within`, `above` or `far_above`. The result page shows the latest accepted reading
of the run's base fiscal year and never calls the model.

```bash
pnpm valuation:replay --run <uuid>                 # recomputes a stored run from its snapshot; no network, no AI, no writes
pnpm valuation:replay --ticker AMZN --json         # every stored run of the company (up to 200)
```

The proposal lives in the snapshot (`F5-06`, methodology `0.6.0`).
`ValuationInput.qualitativeDecisions` (`qualitative-decisions-1.0.0`) freezes
the industry with its basis —SIC, owner or AI, the AI one with its resolution,
versions, model and evidence **digests** (`sha256`, never the excerpt)— and the
operations mix as the owner's declaration or the accepted proposal with every
line as printed and its quote. The CRP weights are **derived** from the decision
(`operationsMixReadingOf`), and `qualitative_decisions_drive_cost_of_capital`
recomputes them, the industry, the SIC's candidates and each amount against its
quote. `replayValuationRun` (`valuation-replay-1.0.0`) recomputes from the
snapshot with the run's clock and ID and compares `input_hash`, `result_hash`
and status; it never reads the proposal tables. A replay is of the current
engine and methodology: the schema pins both versions. Measured on a replica:
six real runs with an AI industry and mix replayed six of six with the proposal
tables and Damodaran releases emptied and no keys.

```bash
pnpm ai:eval-capture --apply                       # freezes the eval corpus: one SEC request per declared 10-K
pnpm ai:eval --task mix --rung 2 --apply           # sends each eval case to one rung (it spends, resumable)
pnpm ai:eval --summary --rejudge                   # scores the report with the current policy; no call
```

The AI layer's evals (`F5-07`,
[ADR 0035](docs/architecture/adr/0035-ai-layer-evals.md), migration `0027`,
[runbook](docs/runbooks/ai-evals.md)). The cases are a **frozen corpus** under
ADR 0023 —25 declared 10-K cut by the tasks' own readers, 481 kB, every extract
identical to what production read— plus deterministic injections
(`ai-eval-injections-1.0.0`) and abstentions, scored by `ai-eval-scoring-1.0.0`
against a gold the agent proposed and the owner confirms (`pending_owner` until
then: correctness is provisional). Offline, `pnpm test` checks the hashes, that
every gold passes the policy on its own evidence, that no injection closes the
fence and that the policy rejects what an obedient model would answer. Live,
each case goes to **one** rung of a declared variant, against the same caps as
a task, marked `purpose = 'eval'` in the ledger; any ladder is then simulated
from those measurements without another call. Two hard gates, both zero:
`leaked` and an accepted mix abstention. Measured: 231 attempts for USD 0.98;
the evals chose `ai-model-ladder-1.1.0` (Luna → Gemini with low reasoning
effort → Gemini → DeepSeek): 14 of 17 mixes right against 13, 21 % cheaper and
43 % faster, all 16 industries on its first rung; `operations-mix-policy-1.2.0`
reads «China (including Hong Kong)».

```bash
pnpm fundamentals:ingest --ticker AAPL             # dry run: downloads and builds vintages, writes nothing
pnpm fundamentals:ingest --ticker AAPL --apply     # records the run, filings and observations
```

Also hand-run: it needs the constituted universe (the ticker resolves to a CIK
through the persisted graph) and `SEC_USER_AGENT`. Calls go out one at a time at
2 requests/s with a per-run budget. Semantics —acceptance as `available_at`,
vintages, subject resolved by CIK at download time, `year_to_date`— are in
[ADR 0010](docs/architecture/adr/0010-sec-xbrl-ingestion.md).
Since October 2026 the SEC regenerates `submissions` files with the New York
offset applied **twice** (+4/+5 h), so `sec-acceptance-clock-1.0.0` decides each
file's clock —the `recent` block and every history file— by EDGAR's 6:00–22:00
hours and subtracts the offset only on decisive evidence: correcting a sound file
would be look-ahead, leaving a shifted one only makes it late. A file neither
reading fits is refused (`acceptance_clock_undetermined`), a run that read a
corrected one carries `acceptance_clock_corrected`, and the parser and pipeline
versions do not move, because the corrected acceptance is the one they always
read ([ADR 0036](docs/architecture/adr/0036-sec-acceptance-clock.md)). A filing
already in `source_documents` keeps its registered acceptance
(`sec-registered-acceptance-1.0.0`): the clock cannot detect a shifted file
with no out-of-hours acceptance, and a re-ingestion of one used to publish
same-value revisions. A difference of exactly the New York offset keeps the
registered one (`acceptance_from_registered_document`); any other rejects the
filing's facts (`registered_acceptance_conflict`). Run `pnpm gate:point-in-time`
after any re-ingestion.

Only a **history window** is stored (`sec-history-5fy-1.0.0`,
[ADR 0017](docs/architecture/adr/0017-sec-history-window.md)): facts whose period
ends on or after `anchor − 5 years − 14 days`, where the anchor is the filer's own
latest annual period (`fp = FY`), never the clock. That keeps five fiscal years plus
the base close a 5-year comparison needs. The six split-sensitive concepts keep one
more year as split evidence. The cut happens before vintages and before choosing
submissions history files, so it saves requests too. Each run records
`selection_version` (`sec-core-concepts-3.0.0`) and `selection_anchor_on`: together
they say which periods the run went to fetch. The `3.0.0` added the **EPS
numerator** — `NetIncomeLossAvailableToCommonStockholders{Basic,Diluted}` plus the
preferred-dividend bridge — after the `F2-07` reconciliation measured residuals
that could not be explained from what was stored: diluted EPS is not computed on
`NetIncomeLoss`.

```bash
pnpm fundamentals:prune --ticker AAPL                             # dry run: plans and counts, deletes nothing
pnpm fundamentals:prune --ticker AAPL --reason "…" --apply        # deletes and records the prune
```

The window governs new ingestions; what an older selection already published is
removed by this hand-run job (`sec-history-prune-1.0.0`,
[ADR 0019](docs/architecture/adr/0019-observation-history-prune.md), migration
`0013`, [runbook](docs/runbooks/history-prune.md)). It is the exact complement of
the window and shares its arithmetic (`secHistoryCutsFrom`). It opens no network:
the anchor comes from the subject's latest run that recorded one, because the `FY`
focus the anchor needs is not on the observation — a subject without a current
anchor is refused by name (`anchor_unknown`, `selection_superseded`) and the way
out is to ingest it again. Every prune writes an append-only row in
`observation_prunes` in the same transaction as the delete: **for a pruned subject
that row, not the run, explains why a period before its cut is missing.**
`source_documents` and `corporate_actions` are never touched; a split whose
evidence fell outside the window stays registered and the splits run names it
`recorded_split_not_reconfirmed`.

An observation row stores only what it cannot rebuild
([ADR 0018](docs/architecture/adr/0018-lighter-observation-rows.md), migration
`0012`): both hashes are 32-byte `bytea` (the domain still sees hex); source,
dataset and parser come from the row's ingestion run, and publishing a row that
disagrees with its run throws; a null `metric_id` means the reported concept;
`late_ingestion` is derived from `available_at`/`recorded_at` and the domain schema
requires it last exactly when the rule says so. `externalId` is a staging identity
kept in the content hash but not on the published observation;
`secFactExternalId` rebuilds it for SEC rows. Raw SQL that filters observations by
source has to go through `ingestion_runs`.

```bash
pnpm corporate-actions:record           # dry run: verifies declared successions against SEC submissions
pnpm corporate-actions:record --apply   # records predecessor entity, event and relationship
```

Also hand-run. A succession is **declared**, never detected: the owner adds the
predecessor CIK, successor CIK and the `8-K12B`/`8-K12G3` accession to
`declared-successions.ts`, and the job rejects by name whatever the filing index does
not confirm. Predecessor facts keep their own subject; the history is joined at read
time by `reporting-lineage-1.0.0`, and `fundamentals:ingest --ticker` also ingests the
known predecessors' CIKs ([ADR 0011](docs/architecture/adr/0011-issuer-succession-reporting-lineage.md)).

```bash
pnpm corporate-actions:splits --ticker AAPL           # dry run: one companyconcept request, evaluates and plans
pnpm corporate-actions:splits --ticker AAPL --apply   # records confirmed splits and the run
```

Also hand-run, **after** `fundamentals:ingest --apply`: the second piece of evidence is
the filer's already-published facts, and without them the job does not reach the
network. A split is **confirmed by rule**, never declared: the same filing must state
the ratio and re-express at least one EPS and one share count by it; anything with a
single piece of evidence stays a named candidate and adjusts nothing. Splits hang off
the legal entity, and `latest_adjusted` reads restate per-share values into the latest
basis known at the cutoff without rewriting rows; `queryObservations` rejects that
policy, so adjusted reads go through `readLineageObservations`
([ADR 0012](docs/architecture/adr/0012-stock-splits-share-basis.md)). A ratio declared
no later than the filer's first published sensitive vintage is not judged: it is named
`precedes_published_history` (`split-claim-horizon-1.0.0`, ADR 0017), because there is
nothing to compare against and nothing to adjust. `decimal.js` is
imported only by `src/modules/numeric/domain/decimal-policy.ts`, enforced by ESLint.

```bash
pnpm corporate-actions:declare --file /tmp/declaration.json          # validates an explicit owner declaration without writes
pnpm corporate-actions:declare --file /tmp/declaration.json --apply  # records acquisition or ticker change atomically
```

[ADR 0014](docs/architecture/adr/0014-declared-corporate-events.md) and the
[runbook](docs/runbooks/declared-corporate-events.md) define the strict JSON input.
`acquired_by` never joins reporting history. A declared ticker change supersedes the
old assertion and preserves answers before owner verification. A partial SEC table
cannot prove absence. Keep personal declarations outside this public repository.

```bash
pnpm corporate-actions:listings                          # dry run: tickers table + one submissions request per divergent filer
pnpm corporate-actions:listings --cik 0000712515 --apply # also checks a filer explicitly, then closes/opens listings
```

Also hand-run. The live SEC tickers table has no dates, so a divergence from the graph
is only a question; the answer is the filer's index. A **venue transfer** needs the
issuer's `25` and `8-A12B` plus a `CERT` filed by the destination exchange; a
**delisting** needs a `25-NSE` filed by the listing's exchange plus a contemporaneous
8-K item 3.01; the exchange is the accession's submitter CIK (Nasdaq `0001354457`, NYSE
`0000876661`). Both are written at the instant the evidence is complete: the old listing
and ticker close, a transfer opens a new listing ID on the same security, memberships
are untouched. A **rename** uses `formerNames`; one that predates the recorded version
supersedes it instead of closing it in the past. A ticker change on the same venue has
no dated evidence and is rejected by name, never dated with the run
([ADR 0013](docs/architecture/adr/0013-listing-events-dated-evidence.md)). Since
`universe-constitution-1.1.0` a plan-stage rejection holds its issuer's memberships
instead of closing them as index exits.

```bash
pnpm fundamentals:backfill                           # plan over the constituted universe: no network, no writes
pnpm fundamentals:backfill --apply                   # creates (or finds) the job for that plan; --cik narrows it
pnpm fundamentals:backfill --job <id> --apply        # runs it under the sec-edgar lease; --limit caps attempts
pnpm ingestion:jobs [--job <id>]                     # jobs, leases, troubled items and the event log
pnpm ingestion:jobs --job <id> --pause --reason "…" --apply   # also --resume, --cancel, --requeue <ordinal>
pnpm ingestion:jobs --release sec-edgar --reason "…" --apply  # declares the holder dead and recovers its item
```

The universe backfill is no longer a product goal
([ADR 0016](docs/architecture/adr/0016-analysis-scope-sector-matrices.md)): fundamentals
are fetched per valued ticker or per sector, so plans are narrowed with `--cik`. Do
**not** run the whole universe against the personal database without the owner's
go-ahead: even with the window and lighter rows it measured 245 MB on a replica, and the
hosted database of `F6-06` should fit a free tier. A job planned with
`sec-core-concepts-1.0.0` no longer runs: cancel it and plan a new one.

Also hand-run, never scheduled. A job is a fixed plan of CIKs processed **in order,
one at a time**; the cursor is the first non-terminal item. The lease is per
**source**, because what it guards is the source's quota: 5-minute TTL, 60-second
heartbeat, and every worker write is fenced by the lease token, so a zombie's late
checkpoint is refused. Expiry allows a takeover; it does not revoke. An attempt is
counted when it starts: a process that dies leaves its item `running` and the next
holder recovers it, poisoning it at `max_attempts`. A `429`/`403`/`503` or an
unreachable SEC defers the job (`not_before`) without spending the attempt; a wait of
up to 5 minutes is slept through holding the lease, and three signals in a row stop
the run. A
company only starts if the run budget still covers its worst case (66 requests).
Every transition takes `pg_advisory_xact_lock` on the source first and reads the
injected clock, never `now()`; the same contract suite runs on the in-memory double
and on PostgreSQL. Manual commands (`fundamentals:ingest`, `corporate-actions:*`) do
not take the lease: do not run them during a backfill
([ADR 0015](docs/architecture/adr/0015-durable-ingestion-jobs.md),
[runbook](docs/runbooks/ingestion-backfill.md)).

```bash
pnpm ingestion:sources                                               # state, today's usage and control history
pnpm ingestion:sources --source sec-edgar --disable --reason "…" --apply   # also --enable, --limit <n>
```

Every source has a **daily request budget** counted in PostgreSQL per UTC day, plus
an owner **kill switch** ([ADR 0020](docs/architecture/adr/0020-source-daily-budget-kill-switch.md),
migration `0014`, [runbook](docs/runbooks/source-budgets.md)). Both are enforced in
the one egress door before the socket opens, so they bind the backfill and the
hand-run commands alike — a per-run budget bounds a process, and the day is what a
source measures abuse in. Quota is spent on the attempt, and the counter is a single
conditional upsert, so two processes cannot exceed the cap without a lock or a lease.
`SOURCE_DAILY_REQUEST_BUDGETS` declares the caps from the quota matrix (`sec-edgar`
2.000/day): **a source missing from it makes no calls at all**, and a stored control
may only lower a declared cap, never raise it. `getEgressClient` is ESLint-restricted
to `src/server/egress/`; everything else takes `getSourceEgressFetch`. The job asks
one admission before counting an attempt, so `budget_reserve`, `source_disabled` and
`daily_budget_exhausted` stop a run without poisoning healthy subjects.

```bash
pnpm fundamentals:refresh                            # the followed set and its watermarks: no network, no writes
pnpm fundamentals:refresh --cik 320193               # probes that filer's submissions (1 request), writes nothing
pnpm fundamentals:refresh --cik 320193 --apply       # re-downloads companyfacts only if it filed something relevant
pnpm fundamentals:refresh --all --apply              # plans the whole round as a durable job
pnpm fundamentals:refresh --job <id> --apply         # runs it under the sec-edgar lease; --limit caps attempts
```

Also hand-run, never scheduled. What it follows is **the filers that already have
published fundamentals** ([ADR 0021](docs/architecture/adr/0021-refresh-followed-set.md)):
a query, not a list, so the set grows with every `fundamentals:ingest --apply` and
needs no registration. Today that is six filers — five index members plus
ExxonMobil's reporting predecessor.

A round asks `submissions` once per filer and re-downloads companyfacts only for the
ones with a relevant filing newer than their stored watermark
([ADR 0022](docs/architecture/adr/0022-companyfacts-refresh-probe.md), migration
`0015`, [runbook](docs/runbooks/fundamentals-refresh.md)). The watermark is the
`(acceptance, accession)` pair the probe saw, in `ingestion_refresh_state`, and it
advances **even when the new filing publishes no fact** — without it, an 8-K that
carries no selected concept would trigger a download on every round forever. It is
written last, so it can lag a refresh that failed but never lead one that did not
happen. Only `sec-companyfacts-forms-1.0.0` forms wake a download; a Form 4 does
not. Every probe leaves its own `sec.submissions` run, and a round with no news is
recorded `duplicate`. The full round is a durable job of its own kind
(`sec_companyfacts_refresh`, migration `0016`) reusing the ADR 0015 lease and the
ADR 0020 admission, reserving 67 requests per item. Measured on the six: 20 requests
the first round, 6 the second. The refresh never deletes — a new fiscal year moves
the window anchor and `fundamentals:prune` is still what takes the old one out.

```bash
pnpm fixtures:capture                    # the followed set and what it would weigh, writes nothing
pnpm fixtures:capture --cik 320193       # one filer
pnpm fixtures:capture --apply            # downloads and freezes the corpus
```

Also hand-run, and rarely. The **frozen corpus** is the second regression oracle
next to the synthetic filer: the filer proves the parser does what we think, the
corpus proves the cable is what we think, with numbers that reconcile against the
filing ([ADR 0023](docs/architecture/adr/0023-frozen-sec-extracts-rights.md),
[runbook](docs/runbooks/golden-corpus.md)). Two requests per filer; the corpus
itself never goes back to the network and no test downloads anything.

Freezing real SEC extracts in a public repository is a rights decision, not a
technical one: sec.gov content is public information the SEC lets anyone copy and
redistribute with citation, so `sec-edgar` now declares `rawStorage`,
`publicDisplay` and `export` as `allowed` — `aiTransfer` stays `unknown` because
the receiver decides that one, and the row stays `approved_personal`, so a public
surface still needs `approved_public_demo`. A corpus is not a recording: it is a
chosen extract, reduced by a declared reducer version, carrying a manifest, from a
source whose rights are `allowed`. All four hold together or it stays out.

The reducer (`sec-corpus-reducer-1.0.0`) is deliberately **coarser** than what the
corpus tests — eight fiscal years against the window's six, plus a declared sample
of unselected concepts and the first concept of every unknown taxonomy — because a
file trimmed by the selection would make the selection's own test a tautology.
Rewriting the JSON preserves every number's source text: a `val` that round-trips
through a `double` is an invented value. Files are pinned by `sha256` in
`manifest.json`, Prettier ignores the directory, and a test recomputes the hashes.

```bash
pnpm gate:point-in-time                  # audits every published chain; no network, no writes
pnpm gate:point-in-time --json           # the same report as evidence
```

The **gate of Phase 2**, turned into a command (`F2-07`,
[runbook](docs/runbooks/point-in-time-audit.md)). Its claims used to be one-off
manual checks written in prose — Apple before and after its 10-K/A, ExxonMobil
before and after the `8-K12B`; the verifier evaluates them over **every** chain
the database holds and names the one that stops holding. It is read-only.

Five claims: a row that cites a document reaches it with the same availability;
availability is the filing's acceptance and never the download instant; the
revision chain is dense, ordered, linked and has exactly one current revision; an
`as_known` one instant before a revision's acceptance returns the previous one and
at the acceptance returns that one; and a new revision changes something. The
fourth runs **through `queryObservations`**, the same domain the application
reads — a verifier with its own copy of the selection would prove the copy. A
claim that was never evaluated is `not_exercised`, never a pass, and the command
exits non-zero: a database with no restated chain proves nothing about
look-ahead.

```bash
pnpm gate:reconcile                      # the gate sample's reconciliation sheet; no network, no writes
pnpm gate:reconcile --batch 2 --json
```

The second increment of `F2-07` ([runbook](docs/runbooks/gate-reconciliation.md)).
The archetype of a company is **declared**, like a succession: nothing in the
database can say what archetype a company is — there is no sector, industry or SIC
column, and the versioned classification is `F7-02`, which the roadmap runs after
this phase. `declared-gate-sample.ts` holds thirty companies with the reason for
each, and `assertGateSample` refuses a sample that repeats a company, leaves an
archetype unrepresented, or whose first batch does not reach all ten.

Seven anchors per company, read through `readLineageObservations` at the latest
published fiscal year end — balance-sheet anchors included, so one sheet
reconciles against one filing. Each anchor declares **alternative concepts in
order** and the output names the one that supplied the number: archetypes do not
report the same concepts, and a declared alternative is the opposite of a silent
substitution. An anchor with none of its alternatives is `no reportada`, never a
zero.

```bash
pnpm db:trading:migrate              # drizzle-trading/ with TRADING_DATABASE_DIRECT_URL; also :neon
pnpm db:trading:status:neon          # read-only; exits 1 if any is pending
pnpm db:trading:audit                # over the runtime URL: the role is DML only; also :neon
pnpm test:integration:trading        # needs TRADING_DATABASE_TEST_URL
```

The trading database (`F11-02`, ADR 0076,
[runbook](docs/runbooks/trading-database.md)) is a second database with its own
schema (`src/server/db/trading/schema.ts`), its own chain in `drizzle-trading/`
with a rollback per migration, and its own Neon project
(`finance_portal_trading`). It is **optional**: `personal` does not require it,
and without `TRADING_DATABASE_URL` the «Base de trading» health item is
`disabled` and names the variable, never `degraded`, so the shell asks for
nothing. `degraded` is a misconfiguration: not a PostgreSQL URL, the same
database as `DATABASE_URL` (host, port and name, whatever the role or Neon
pooler), or present on a Vercel preview (`TM-14`). Surfaces gate on
`servesTradingData(health)`; dependencies go through `selectTradingDependency`
(`RuntimeLockedError` when locked, `TradingUnavailableError` otherwise) in
`src/server/persistence/trading/`, the only place ESLint lets import
`@/server/db/trading/*`, and code there cannot import the analysis client,
schema or repositories, so the account works with the analysis database down.
Migration `0000` (hand-written) creates `finance_portal_trading_runtime` as
`NOLOGIN` with DML-only default privileges and revokes `TEMP`; its login is
enabled per environment, by SQL (a Neon console or API role joins
`neon_superuser`). `scripts/migrate.ts` and `migration-status.ts` take
`--target analysis|trading`, never read the other target's connection and refuse
two that name the same database. Locally the container holds
`finance_portal_trading` and `_trading_test` (`scripts/init-trading-db.sh`).

```bash
pnpm certs:local                     # self-signed certificate in .certs/ (30 days), never installed
pnpm dev:https                       # https://127.0.0.1:3443, the portal's own Schwab callback
pnpm dev:https:5000                  # https://127.0.0.1:5000, the Flask's registered root callback
```

The Schwab connection (`F11-03`, ADR 0076 and its 2026-11-13 amendment,
[runbook](docs/runbooks/schwab-connection.md)) is read-only by three independent
controls: the door admits only `GET` under `/trader/v1/` and `/marketdata/v1/`
(`schwab-trader`, `schwab-marketdata`) and one `POST` to `/v1/oauth/token`
(`schwab-oauth`), pinned by an allowlist test; the code has no order operation;
the Schwab app has Order Limit 0 (it was 120). The door gained two credential
kinds: `env_basic` (the app key and secret as Basic, token endpoint only) and
`provided_bearer` (the access token from a server-only provider by name, asked
after authorizing the destination). Rights are `owner_accepted`, never `allowed`:
the Developer Program Agreement sits behind the login and was not read; raw
payload, public display, export and AI stay `restricted`. Schwab's site terms
forbid automated access to developer.schwab.com, so the owner navigates it and
the agent reads screenshots. `/cuenta` shows the connection, the weekly expiry
with a 24-hour warning (`schwab-connection-status-1.0.0`) and the event log;
the «Conexión Schwab» health item needs the trading base plus `SCHWAB_APP_KEY`,
`SCHWAB_APP_SECRET`, `SCHWAB_CALLBACK_URL` and `TRADING_SECRET_KEY`, and is
`disabled`, never `degraded`, when they are missing. `connectSchwab` issues a
single-use ten-minute `state` (only its SHA-256 is stored) in a callback-path
cookie; `GET /cuenta/schwab/callback` consumes it atomically, exchanges the code
through the door and redirects with a closed outcome code. Tokens are sealed
with AES-256-GCM under an HKDF subkey of `TRADING_SECRET_KEY`, with the token
kind as AAD; the refresh token's expiry is fixed at login
(`schwab-refresh-lifetime-1.0.0`). Renewal is a row claim with expiry
(`refresh_claimed_until`), not a transaction lock: the runtime client has one
connection and renewal needs the database too. Schwab's daily budget and kill
switch live in the trading database (migration `0001`, same store contract as
the analysis one), so `pnpm ingestion:sources` refuses a `schwab-*` source.
Newly registered callbacks took time to propagate (a login loop that never
reached the portal); outside Vercel `SCHWAB_CALLBACK_URL` may be the Flask's
root `https://127.0.0.1:5000`, and the home page forwards `code`, `state` and
`error` to the callback. Next's request log skips URLs carrying `code`, `state`
or `session`. Measured with the real account: connected, a forced renewal kept
the login expiry, and `accountNumbers` answered 200 through the provided bearer.

Since `F11-04` (in progress, ADR 0076 amendment) `/cuenta` reads the account
live and stores nothing of it: `readLiveAccount` is four `GET`s
(`accountNumbers`, the account, all orders of 7 days and the `WORKING` ones of
60, `schwab-open-orders-window-1.0.0`) under closed parsers that read every
number from its source text (`schwab-account-1.0.0`, `schwab-quotes-1.0.0`).
Measured first: the owner's account is `CASH` with no positions or orders, so
overnight buying power is `cashAvailableForTrading`, intraday is Schwab's
`currentIntradayBuyingPowerAmount` as given, a `MARGIN` account is refused as
`account_type_not_measured`, and positions and orders follow the published
schema until a real one is measured. The page re-reads every 60 s in the New
York regular session and every 5 minutes outside it, only while visible
(`schwab-live-cadence-1.0.0`; caps 3,000 trader and 2,000 marketdata), and is
LIVE up to two periods (`live-reading-freshness-1.0.0`). Quotes go through a
scope the server signs with the `quote-scope` HKDF subkey
(`schwab-quote-scope-1.0.0`): the client never names a ticker. The cross with
valuation, sector and CEDEAR (`position-context-1.0.0`) is its own action over
the analysis database only, with an 8 s ceiling, and degrades with a reason.
`pnpm trading:sources` is the kill switch over the trading database, and
`/cuenta` logs the driver code next to the error type (`safeErrorSummary`).

Since `F11-05` (in progress, ADR 0076 amendment, trading migration `0002`)
the Schwab transactions are stored in the trading database as append-only
revision chains (`schwab_transactions`, `withdrawn` when one stops coming; the
account is its HMAC, `schwab-account-key-1.0.0`) under a closed parser that
checks every row's `netAmount` (`schwab-transactions-1.0.0`: `cost` sums for a
`TRADE`, `amount` sums for cash; one year per request at most). There is no
durable job: `syncTransactions` runs `schwab-transaction-sync-1.0.0` inside the
action under a row claim, logging every run, only when the account cadence
passed. `/diario` builds trades from them (`trade-round-trip-fifo-1.0.0`: zero
to zero per `instrumentId`, FIFO, cent-exact proration, `opened_before_history`)
and shows them visually; the UI keeps explanations in `InfoTip`s, never in
paragraphs (owner's request). Schwab allows one active login: connecting one
environment invalidates the other, and `/cuenta` says `renewal_failed`.

Since `F11-06` (in progress in parallel with `F11-05`, an explicit exception
the owner asked for) `/diario` opens with the day and a calendar by New York
session. Realized P&L is attributed **per exit**, not per trade:
`trade-round-trip-fifo-1.1.0` gives each exit its realized amount to the cent
and the cycle's last exit takes the rest, so `trading-daily-pnl-1.0.0`'s days,
weeks (Monday–Friday, whole across months) and months reconcile exactly with the
journal (58 real exits). `trade-r-multiple-1.0.0` uses the average entry and the
whole entry quantity; with no planned stop —which arrives with `F11-07`'s plan—
R is `null` (`no_planned_stop`), and a period has an R total only when every
exit has one. The open day is `open-day-pnl-1.0.0`, the sum of Schwab's own
per-position figures read by `readOpenPnl` in two `GET`s when the journal opens,
never polled. The calendar is the accessible table itself; narrow cells show
whole dollars.

Since `F11-07` (ADR 0076 amendment, trading migrations `0003` and `0004`)
every trade has `/diario/<instrumentId>-<fillId>`: setup (`trading-setups-1.0.0`,
a declared base for `F11-10`'s lessons plus the owner's `own-*`), plan, adherence
rule by rule, emotional and review status and plain-text notes
(`trade-annotation-1.0.0`), stored as append-only revisions in
`trade_annotations` and saved by `saveTradeAnnotation` against the revision being
edited. The planned stop feeds `trade-r-multiple-1.0.0`, so the calendar and the
table show R where there is a plan; `trade-plan-1.0.0` adds planned
reward/risk and each level's distance in R. Measured for the trade chart:
Schwab's 1-minute candles reach ~47 days back and 5–30 minute ones ~8.5 months
(none of the owner's day trades but two), daily years; at most 40,000 candles
per response. The trade chart (`trade-chart-1.0.0`, `schwab-price-history-1.0.0`)
asks `loadTradeChart` for those candles when the trade opens —one `GET`, two if
the minutes come back empty— and never stores them. Schwab adjusts its history
backwards (a TSLQ reverse split, a PAGS dividend), so a fill outside its candle
is counted and named, never moved. The session routine
(`trading-routine-1.0.0`, trading migration `0004`) was the owner's checklist
before the open and at the close; on 2026-11-16 the owner dropped it from
`/diario` (card, calendar mark, actions and reader removed). Its table, domain
and PostgreSQL store stay, so what was saved is kept.

Since `F11-08` (ADR 0076 amendment, no migration) `/diario/estadisticas`, a
sibling of `/diario` behind a «Trades · Estadísticas» selector, reads
`trading-stats-1.0.0` from the trading database only: closed trades, win rate
with breakeven in the denominator, expectancy in dollars and in R —the mean of
the trades that **have** R, with `n` and `missing`, unlike a calendar total,
because old trades can never get a stop—, profit factor `null` with
`no_losses`, and the max drawdown of the realized curve exit by exit from zero
(peak, trough, recovery, current). Cuts by setup, New York hour and weekday of
the **entry**, ticker and day or swing, marking groups under 5 trades; the cuts
table carries its bars in its cells, so it is its own accessible equivalent.
Measured: 47 closed trades, none with a stop or setup, all entries 9–15 h NY.

Since `F11-09` (in progress, ADR 0076 amendment, trading migration `0005`)
`/cuenta` carries a «Riesgo» card between the account and the positions.
`position-size-risk-1.0.0` measures each open long's risk as `(price − stop) ×
quantity` —the price is the quote or Schwab's market value over quantity, the
stop the journal plan's or, without one, the live Schwab stop order only if it
covers the whole quantity, flagged when they differ— and the 6 % open risk is
`null` naming the symbols without a stop, never a partial sum; a price through
the stop is `price_through_stop`, never zero. The planner takes typed prices
(it never quotes) and sizes whole shares down by the minimum of 2 % of
liquidation value, overnight buying power and what is left of the 6 %, naming
the cap. `trading-rules-1.0.0` reads open risk, daily loss (realized in the NY
session plus Schwab's open day P&L against liquidation value at the open),
trades opened and the ending loss streak as `ok`/`warning`/`stop`/`off`/`unknown`
alerts that block nothing. The rules are owner revisions in
`trading_risk_settings`; without one the defaults measured on the 47 trades
apply (2 %, 6 %, 4 %, 3 trades, 3 losses). `readAccountRisk({ force })` syncs
transactions when due —always when positions or round trips changed— and
reads plans, rules and the session's activity; the client computes the rest.
Since `F11-15` a trading base that lags its migrations does not take the card
down: annotations, rules and pre-market plans are parts (`trading-parts.ts`)
read empty or as the defaults **only** on SQLSTATE `42P01`, and named by
`UnreadTradingParts`; connection or permission failures keep the reference.

Since `F11-18` (in progress, ADR 0076 amendment, trading migration `0008`,
owner's decisions) the account is two books. `trading-book-1.0.0` is
automatic: a trade is day while it lives inside one New York session, swing
once it spends a night (a position the journal lacks falls back on Schwab's
previous-session quantity, then day). `trading-rules-2.0.0` reads six rules in
two rows: day —**capital** (what day trades **bought** today, fees included,
against 30 % of the liquidation value at the open: bought, not net, because a
`CASH` account settles T+1 and re-buying with unsettled proceeds is a good
faith violation), daily loss (default 1.5 %, day trades and day positions
only), trades per session and loss streak— and swing —**exposure** (market
value against 70 %) and the 6 % open risk, measured on swing positions only.
Risk per trade is 0.5 % day and 2 % swing, both on the whole account; capital
caps have no `warning`. A `1.0.0` revision reads with the defaults for the two
new fields (`settingsOf`) and never matches, so saving writes a complete one.
`accountRisk` is the one computation `/cuenta` and `/plan` share;
`position-size-risk-2.0.0` sizes a day or swing trade against its book's capital
(and the 6 % only for swing), and every `/plan` idea is day or swing
(`pre-market-plan-1.1.0`, older revisions read swing).

[ADR 0078](docs/architecture/adr/0078-owner-read-only-mcp.md) (`F11-14`,
accepted; built in `F11-17`) decides a read-only MCP for the owner's own
assistant: `POST /mcp` in Production, stateless `createMcpHandler` from
`@modelcontextprotocol/server`, behind a dedicated Vercel bypass secret
**and** `MCP_ACCESS_TOKEN` (a machine credential for one route, not app
auth). Tools wrap the pages' own loaders over stored data only —no egress,
no writes, never the live account, credentials or the account HMAC— and a
new `ownerAssistant` rights dimension, separate from `aiTransfer`, gates
each source. Since `F11-17` (done; migration `0052`, connected from Production, [runbook](docs/runbooks/owner-mcp.md)) the route exists:
`src/server/mcp/` answers `404` locked or without a valid `MCP_ACCESS_TOKEN`
(health item «MCP del owner», `servesOwnerMcp`), `403` with an `Origin` or a
`Host` outside the deployment's own domains, `401` unless the `Bearer`'s
SHA-256 matches in constant time, and counts every request in `portal-mcp`
(2,000/day since `F15-27`, kill switch through `pnpm ingestion:sources`).
`portal-mcp-tools-1.2.0` (a rejected run carries `failure` with the engine's rules and fields since `F6-45`; every run carries `review` since `F6-51`) holds `list_valuations`, `get_valuation`,
`list_trades` and `get_trade` over the pages' own readers, projected in
`src/modules/owner-mcp/` with no internal IDs and never the account HMAC; a
section whose source denies `ownerAssistant` is `withheld` with its reason,
and a response above 256 KB is refused, never cut. The SDK's stateless 2025
leg answers in SSE, which Claude Code reads; it connected with both headers.

```bash
pnpm mcp:eval                                  # the plan and what was measured; asks nothing
pnpm mcp:eval --held-out --apply               # the 25 questions to Claude Code over the synthetic portal
```

Phase 14 ([ADR 0091](docs/architecture/adr/0091-owner-assistant-mcp-engine.md),
accepted 2026-12-09, ahead of `F13-04`) turns the MCP into an analysis engine.
`F14-01` ([runbook](docs/runbooks/owner-mcp-evals.md)) wrote its yardstick
first: `owner-mcp-evals-1.0.0`, 25 questions (find, cross, understand,
simulate, remember, refuse; five held out, whose output only says right or
not) over a synthetic portal the size of the owner's (21 valued companies, 48
trades, 36 houses) in `src/modules/owner-mcp-evals/`, every answer recomputed
by a test with the portal's own engines. `pnpm mcp:eval` serves the real
`handleOwnerMcpRequest` over it on `127.0.0.1` (`createSyntheticOwnerMcp`, no
database, a per-run token) and runs `claude --print` per question in an empty
folder with only `mcp__portal` and a closed answer schema; `figure-backing-1.0.0`
flags any number not in a tool response or the question unless it is a
declared calculation the code evaluates. Measurements and the owner's real
questions (`--owner --mcp-config`) live in the ignored `.owner-mcp-evals/`.
Baseline of `portal-mcp-tools-1.2.0` with Sonnet: 14/25, 0 wrong, 11 without
data, median one call, 0 unbacked figures.

Since `F14-02` the MCP is an engine (`portal-mcp-tools-2.0.0`, in
`src/modules/owner-mcp/`): `get_overview`, `get_guide`, `search`, `query_data`
and `get_record` (`summary`, `full`, `evidence`) over a declared catalog
(`owner-mcp-datasets-1.0.0`: `companies` from `readValuedCompanies`,
`properties` from `loadRealEstate` + `opportunitiesOf` with no baseline). Every
field declares type, unit, decimals, data kind (`reported`, `computed`,
`estimate`, `assumption`), sources and whether it filters, groups or sums;
`owner-mcp-query-1.0.0` evaluates a closed request in memory —never SQL—, a
missing value is never summed as zero, a request outside the catalog is
rejected with `valid` and `fix`, and a field whose source denies
`ownerAssistant` comes back `withheld`. Responses cap at 40,000 characters
(Claude Code spills above 50,000) and each tool log line carries `dbBytes`. The
four `1.2.0` tools stay until `F14-03`. The deal-setting labels moved to
`real-estate/domain/deal-setting-fields.ts` so Configuración and the guides
share them. Measured: 18/25.

Since `F14-03` the catalog covers every area (`owner-mcp-datasets-1.1.0`):
`trades` and `trade_ideas` (trading database; without it they answer
`trading_unavailable` and the rest still serves), `sector_risk` and
`sector_divergence` (one sector per query, `sector eq`), `argentina_series`
(`series` plus a `date` range; a series whose source denies `ownerAssistant`
—Ámbito's country risk— is named in `withheldRows`, never its value) and
`calendar_events` (a `date` range). `get_record` also opens `trade:<ref>` and
`stats:trading` (`trading-stats-1.0.0`). Each dataset is a provider in
`mcp-engine.ts`, and `checkQuery` rejects a missing required filter **before**
reading, because a matrix or a series costs transfer. The four `1.2.0` tools
are retired. `owner-mcp-query-1.1.0`: averages carry two more decimals,
`unit:<field>` refuses mixed units, and a grouped result carries `sharePct` and
`matchedRows` so a share is never summed by hand. A slice that keeps the
catalog version is measured under its own `--label`, or the runner rereads the
previous report. Measured: 21/25, 0 wrong, 0 unbacked.

Since `F14-04` `simulate` (`driver-scenario-1.0.0`) recomputes up to eight
scenarios and writes nothing; every answer says it is a simulation
(`stored: false`). A valuation moves, in percent, growth of years 1–5, EBIT
margin, terminal ROIC or one discount rate with the reverse DCF's own
application and bounds (`marketImpliedBounds`) through `computeFcff`: no change
gives exactly the stored value, and a run the engine no longer reproduces, a
rejected one or `excess_return` is `model_not_simulable`. A property scenario
changes Configuración's numbers by key (`opportunitiesWith`, the preview's
recomputation) and names the houses that enter, leave or change verdict.
`get_record company:<ticker>` gained the `drivers` view
(`driver-sensitivity-1.0.0`). `figure-backing-1.1.0` reads «175.000» in a
question as 175000. Measured: 23/25, 4/5 held out, 0 wrong, 0 unbacked.

Since `F14-05` (migration `0080`) the assistant has a notebook
(`assistant-notebook-1.0.0`): `write_note`, the MCP's only write, appends an
observation, hypothesis, owner decision or open question about a catalog ref
or `topic:<tema>`; `assistant_notes` is insert-only and archiving is another
row in `assistant_note_archives`, done only by the owner on `/cuaderno`
(`setNoteArchived`: a number and a boolean). A hypothesis may predict a numeric
field of its subject's dataset, `above`/`below`, for a future date; once due,
**the code** grades it against what is stored (`prediction-resolution-1.0.0`,
strict; a missing subject or value is `undecidable`, never refuted). `notes` is
a dataset and `get_record note:<n>` opens one; its text always comes back as
data (`textIsData`). A note is validated before it spends `portal-mcp-write`
(40/day), whose kill switch leaves the MCP read-only (`writes_disabled`).
`/cuaderno` sits next to Calendario and reads through `readAssistantNotebook`,
the engine's own grading. Measured: 25/25, 5/5 held out.

Since `F14-06` (migration `0081`, `property-change-1.0.0`) the assistant can
change two things and nothing else: the real-estate deal numbers
(`property_settings`) and a «Hoy» thesis (`property_thesis`).
`prepare_change` validates with each page's own schema, returns the diff, the
effect on the lists (or the thesis counts), the revision and a `previewHash`,
and writes nothing; `apply_change` takes the whole change, a reason, the
revision and the hash, re-prepares against what is stored **now** and writes
only on the same hash (`stale_preview` otherwise). It carries
`_meta["anthropic/requiresUserInteraction"]`: measured with Claude Code
2.1.340, with `--allowedTools mcp__portal` and no one to answer, `auto` and
`bypassPermissions` both denied it before it reached the server. A number
needs a `basis` (`quote`, `published_rent`, `closed_sale`, `official_index`,
`owner_preference`) or it is `basis_required` —lowering costs always
manufactures deals—. Every revision of `re_deal_settings` and `re_theses`
records author, reason, basis and the revision it undoes
(`change-provenance-1.0.0`, checks in the database); the owner's form saves
as `owner` with no reason to fill. `/configuracion/inmuebles` lists both
histories with who and why, and «Deshacer» on the latest revision of each
writes another with the previous values (undoing a thesis's creation archives
it). Writes share `portal-mcp-write`. Synthetic barrio keys are now `sintetico
norte` etc., the real layer's format.

Since `F14-07` the server offers four prompts (`owner-mcp-prompts-1.0.0`,
`src/modules/owner-mcp/domain/mcp-prompts.ts`) that Claude Code lists as
`/mcp__portal__analizar-empresa <ticker>`, `revisar-trades [desde]`,
`buscar-inmuebles [barrio]` and `resumen-semanal`: repository text that reads
no data, names the tools in order and what to cross, and closes with
Conclusión, Evidencia, Qué la haría cambiar and Lo que faltó. An argument passes
a closed schema and enters quoted as the owner's data. No prompt asks for
`apply_change`. The company record carries no sector, so `analizar-empresa`
uses the matrices only when the record names one. Final measurement: 25/25,
5/5 held out, median 2 calls, 0 unbacked, 0 unapproved changes; Phase 14's
gate is met (`F14-08` deferred). Before merging the stacked branches, apply
`0080` and `0081` to Neon.

Since `F14-09` (done 2026-12-22, ADR 0078
amendment of 2026-12-10, no migration) any agent connects. `MCP_READ_TOKEN`
(same rule as `MCP_ACCESS_TOKEN`, a different value: equal or broken is
`degraded`) gets a server without `write_note`, `prepare_change` or
`apply_change`, and it is the only token `/mcp` takes from the URL
(`?token=`, `mcp-access-1.0.0`: a header decides and a bad one never falls
back to the URL), for clients without custom headers such as ChatGPT. Vercel
accepts the bypass as a query parameter on `POST /mcp` and its request log
keeps only the path (measured); each client gets its own bypass secret.
`/configuracion` carries «Conectar un agente» (`mcp-connection-1.0.0`): the
URL, both tokens by name and a snippet per client with `<…>` holes, never a
value.

Phase 16 ([ADR 0093](docs/architecture/adr/0093-family-wealth-read-only-iol.md))
is family wealth: two holders' IOL accounts as one portfolio. Never
write a holder's name, amount, holding or account number in this repository.
Since `F16-13` the owner's own AI agent may prepare orders through the MCP, with no approval
screen in Torii (owner's decision); the holder confirms each one on IOL's page.
Since `F16-02` (done 2026-12-26; trading
migrations `0009` and `0011`, [runbook](docs/runbooks/iol-connection.md))
`/configuracion/patrimonio` connects each holder. `src/modules/wealth/` never
imports trading; key derivation, the AES-256-GCM envelope and the OAuth `state`
live in `src/modules/account-security/`. Since 2026-12-25 there are two doors
(`iol-door`), each with its own sealed connection per holder: `mcp` reads the
accounts through IOL's MCP, called by fixed code with no AI, and `api` (REST) reads
only bond sheets and the panel, when someone types their IOL credentials. The holder
authorizes on IOL's page (PKCE, a client registered per attempt, a single-use
ten-minute `state`), so Torii never sees that password. The token is saved only if
`get_access_mode` gives an accepted mode **and** the account is the holder's: the client
number's HMAC, and the first time the equity of the last stored day within 1 %,
because a browser logged in as the other holder authorizes the wrong account
silently. Since `F16-13` «Confirmar operaciones» is accepted too, and «Automático» or an
unknown mode is `access_mode_refused`. Every MCP request is the same `POST`, so the door reads its body
(`egress-policy-1.5.0`) and admits one `tools/call` to five read tools, no batch or
repeated key. Budgets in the trading database, 800/day in all: `iol-mcp` 420, `iol-mcp-orders` 30,
`iol-mcp-oauth` 100, `iol-api` 220 (`GET` under assets and market-data only),
`iol-oauth` 30. A request must carry `credentialSubject`, the holder's ID, and the
envelope's AAD carries door and holder. Refresh tokens rotate, so writes are fenced
by `token_version`; a rejected renewal stops the calls. The assistant permission
turns on only by connecting. Deleting a holder cascades and leaves a dated row with
no holder. `logging.serverFunctions` is off because Next's dev log prints Server
Action arguments, passwords included.

Since `F16-03` (in progress until the next Production read fixes the zeros, ADR 0093
amendment, trading migration `0010`) `/patrimonio` reads both accounts as one
portfolio (`wealth-portfolio-1.1.0`): total in IOL's own dated MEP with pesos
beside, cash, one row per issue that opens per holder, and four cuts that always
add up to the total (`cash` and `unclassified` included). The render reads only
the trading database; `syncWealth` then runs one step per call —one part
(`account`, `history`, `movements`, `sheets`) of one holder, under an expiring
claim— and takes only `retryBefore`, an instant the server gave, so a retry never
loops on the same failure. A parser failure's code carries the key path, never a
value. IOL publishes no value per position: it is quantity × price ÷ lot, checked
against IOL's total, else cost plus result, else the difference is shown. Each
holding's result is value minus IOL's cost **in pesos** (`null` without a cost),
never called a return: dollars, coupons and dividends are `F16-09`. The history is
asked up to yesterday: with today in the range the real account got a `400`. IOL repeats movement
IDs, so a movement is its ID plus its day, with an ordinal
(`iol-movements-1.1.0`). A holder
never read makes the total «Total parcial». `iol-species-1.0.0` drops the final
`D`/`C` only when IOL says the species trades in dollars. Ten ETF CEDEARs are
declared (`declared-etf-cedears-1.0.0`): never trim the list to what is held. A
company CEDEAR reaches its ticker through the registry (`readCedearCompanies`),
because the BYMA symbol is not always the ticker.

`wealth-sync-2.2.0` reads account, history and movements through the MCP and asks
again for the access mode before each part; `sheets` needs a live `api`
session. Movements: ten years in one request, every time; those stored
from REST keep their ID and commission (`iol-movement-adoption-1.0.0`). The MCP
publishes no commission or VAT (null, never zero) and no ticket on operations, whose
quantity, price and amount are what the order **asked for** (IOL sends a literal `0` when unstated, read as null); the
executed figures are on the activity. The
API session lives **20 minutes** since its last renewal; an MCP access renewed after
12 hours unused, with no known limit.

Since `F16-04` (in progress, ADR 0093 amendments, trading migration `0012`)
`/patrimonio/renta-fija/catalogo` reads stored IOL panels and sheets
(`fixed-income-catalog-1.2.0`) in six families that never share an axis: dollar ON,
dollar bonds, fixed-rate pesos, CER (real yield), dollar-linked (yield in dollars) and
TAMAR (`tamar-margin-1.0.0`: a margin, not a yield). `bond-index-1.0.0` reads BCRA variables
30, 5 and 44 from the analysis database, 10 (CER, TAMAR) or 3 (wholesale) business days
back; a missing one is `index_missing`, never the last value. A Treasury bill's first
letter says what it adjusts by (X, D, M); a dual sits in the leg the Treasury reports,
marked, outside the curve. `wealth-sync-2.3.0` adds the part `panel` (three requests) and follows what
traded most in 30 days plus what is held; both need someone's `api` session.
`wealth_fixed_income_quotes` keeps one row per species and session. A bond is computed
from its sheet: `bond-schedule-1.2.0` turns it into cash flows or names one gap; eleven
sheets carry the per-period coupon in the schedule and the annual one in the header,
which IOL divides twice, so matching IOL there would be the bug (`header_annual`), and
eight skip interest payments (one ON at 7.75 % read 0.07 %): they are added only when
payment numbers and dates agree (`paymentsFilled`), else `payments_missing`.
`bond-yield-1.2.0` (effective annual, days over 365 from settlement, in `number`: a rate
to compare, never an amount) takes the price in the bond's own payment currency; a
capitalizing bill or bond pays `100 × (1 + monthly) ^ (30/360 days ÷ 30)`.
`byma-settlement-1.0.0` declares BYMA's non-settlement days; its 2027 is the holiday
law, to be corrected once BYMA publishes that year. Illiquid, negative or outlying yields (1.5 × IQR) stay in the table with their
reason and out of the chart. `yield-curve-1.0.0`
draws one local robust curve per family, only when it beats a flat line out of sample;
dollar bonds get the Treasury's two, by law, and a BOPREAL (issued by the BCRA, though
IOL says «República Argentina») or a province is never compared. `iol-panel-1.0.0` reads a zero as no price.

`F16-05` (the holders' plan and the contribution router) and `F16-12` (the projection) were
built and **withdrawn by the owner on 2026-12-28** (ADR 0093 amendment, trading migration
`0019` drops their two tables): too much to fill in and read. Screens of this phase must work
without forms; plans and analysis are done by the owner's own AI agents through the MCP, over
the positions, payments, idle cash and bonds. Do not rebuild a policy, targets, a ladder or
declared returns inside Torii.

Since `F16-07` (in progress, ADR 0093 amendment, no migration) `/patrimonio/renta-fija`
shows what is left to collect; the catalog stays beside it (`FixedIncomeNav`).
`bond-payments-1.0.0` gives each payment per 100 nominal, `contractual` or `estimated`
(CER, dollar-linked, TAMAR at today's index; any peso amount in dollars);
`holding-history-1.0.0` says who held it, only since the first stored reading;
`fixed-income-flows-1.0.0` reconciles each promise with the operations (`expected`,
`collected`, `partial`, `late` after three business days, `unverified`). A dividend exists
only once collected. `cash-reuse-1.0.0` spends the oldest collection first on later
purchases and withdrawals, read from **executed activity**, never from orders, and caps
what is idle by today's balance. `/calendario` carries payments without amounts
(`loadPaymentDates`). Coupon and amortization movement names come from IOL's
documentation, not yet checked against a real one.

Since `F16-09` (in progress, ADR 0093 amendment, no migration) `/patrimonio/rendimiento`
measures the accounts over IOL's stored daily value, per holder or together, in dollars or
pesos. `wealth-twr-daily-1.0.0` counts a deposit from the start of its day and a withdrawal
until the end (IOL already shows both in that day's value); `wealth-xirr-1.0.0` solves the
period's money-weighted return by bisection and refuses no root or several. Nothing is
annualized under 365 days. Dollar value is IOL's own `equity_mep`, never pesos ÷ MEP (up to
3 % apart). What was there on the first stored day is contributed, not gained; a same-day
transfer between holders cancels, a later one is only flagged. References (idle dollars,
`^SP500TR`, and Argentine inflation in pesos) invest the same flows on the same dates and
name the last day they reach. Real return in dollars waits for a US CPI source.

Since `F16-08` (in progress, ADR 0093 amendment, trading migration `0014`) `/patrimonio`
carries «Plata quieta»: per account and currency, what is free, for how many days and what
a repo or a money-market fund would leave (`idle-cash-1.0.0`). IOL's balance terms are
**tranches, not running totals**: free cash is today's minus what a later term must still
pay. The term is the next day that settles (`idleTermAt`), because IOL's own term list
offers days that do not settle, with no rate. Repo costs come from the dated `REPO_TARIFF`.
Two parts join `wealth-sync-2.4.0`, both read through the first connected holder: `funds`
(CAFCI's daily sheet, source `cafci-planilla`, `owner_accepted`, once a day, only the six
classes of `IOL_FUNDS`) and `repos` (`get_caucion_rate`, the MCP's fifth tool, every 30
minutes in session). What a fund is comes from CAFCI, never from IOL's label: only
money-market with same-day redemption is liquidity. The repo answer's shape is
undocumented and still unmeasured.

Since `F16-06` (in progress, ADR 0093 amendment, trading migration `0015`)
`/patrimonio/renta-fija/emisores` reads 25 declared issuers as debtors
(`declared-issuers-1.0.0`: CUIT, sector, group and FIX number, each with its source; never
matched by a similar name; no banks). `cnv-statements-1.0.0` reads the coded accounts inside
each CNV filing (five fiscal years plus the later quarter, one scope) and keeps only what
balances. `issuer-credit-1.0.0` takes every ratio from **one** filing —pesos of two filings
have different purchasing power—, annualizes a year-to-date EBITDA and says so, and never
copies the issuer's own «deuda / EBITDA». `fix-rating-1.0.0` is the national long-term issuer
rating, expired after 365 days; IOL's can be stale. A missing figure says why; there is no
score. `wealth-sync-2.5.0` reads one issuer per step, weekly (`cnv-emisoras` 260/day,
`fix-scr` 40/day, both `owner_accepted`, in the trading database).

Since `F16-11` (in progress, ADR 0093 amendment, no migration) `/patrimonio/escenarios`
reprices the stored portfolio under six declared, editable shocks
(`wealth-scenarios-1.0.0`, computed in the browser, never stored or sent). A dollar bond is
stored value × P(yield + shift) / P(yield) over its whole cash flow, with the yield implied
by IOL's own valuation in MEP; the shift adds the US rate, one spread (country risk or
notes) and oil once each. Oil follows a CUIT list (`oil-issuers-1.0.0`) because IOL labels
oil companies «Energía». Pesos lose the devaluation, CER recovers the declared
pass-through, equities fall by what is typed (never a beta), and a default pays the
recovery on principal plus accrued. What cannot be repriced keeps its value and is named.

Since `F16-10` (in progress, ADR 0091 and 0092 amendments, trading migration `0016`,
`portal-mcp-tools-2.1.0`) the owner's assistant reads the family accounts:
`wealth_positions`, `wealth_flows`, `wealth_returns` (`currency eq` required), `bonds`,
and `wealth:cash` (`portal-mcp-tools-2.3.0` dropped the plan). Every wealth
loader takes a `HolderScope` (`holder-scope.ts`), the one point that filters and renames
holders («Titular A»): one without the permission is never read nor summed, is named in
`withheldRows`.
`refresh_accounts` opens the network: the page's own steps for up
to 35 s, full token only. `wealth-alerts-1.1.0` runs after a finished refresh and sends one
Telegram message without amounts, instruments or names; each fact once, stored as a hash in
`wealth_alerts`. There is no cron: the schedule is the owner's agent's.

Since `F16-13` (in progress, ADR 0093 amendment, trading migration `0017`,
`portal-mcp-tools-2.2.0`) `request_order` asks IOL to validate an order, a repo or a fund
subscription or redemption and returns IOL's confirmation link, single use, three minutes;
the order exists only if the holder confirms it there. Measured without sending any: in
«Confirmar operaciones» IOL does not even offer the tools that place orders. The door
`iol-mcp-orders` admits the four `validate_*` tools only; never add one that executes,
cancels or accepts a declaration. Each request is stored in `wealth_order_requests` before
the call: the same `requestId` never goes out twice, nor does the same order while its link
may still be confirmed; a lost answer is not retried. The link is never stored or logged.
`list_orders` reads IOL's operations of the last week. Full token only, and a holder with
the assistant permission. The repo and fund replies are still unmeasured.

Phase 17 ([ADR 0094](docs/architecture/adr/0094-personal-savings-balanz-extension.md),
[runbook](docs/runbooks/balanz-ahorros.md)) is the owner's personal long-term savings in
Balanz, a third portfolio next to Schwab (trading) and IOL (family): never add one to another,
and never write its amounts, holdings or account number in this repository. Since `F17-02` (done
2026-12-29, trading migration `0020`) `/ahorros`
shows the last reading the extension sent; nobody fills anything in. `extensions/savings/`
runs only on `clientes.balanz.com`: a MAIN-world script recognises one of the page's own
queries, keeps its `Authorization` in that closure (never stored, never in a message) and asks
three `GET` routes fixed by a test in `balanz-routes.ts`; adding one is a
reviewed decision. `savings-capture-cadence-1.1.0`: the portfolio once an hour at most, the
history once a day, one request every five seconds, six hours off after a
403 or 429, one unsent reading kept and retried. `POST /api/ahorros/lectura` shares
`src/server/extension/extension-gate.ts` with the listing endpoints and has its own
`SAVINGS_TOKEN`, `Origin` and budget (`balanz-ahorros`, 60/day); the account is stored as an
HMAC and another one is refused. `src/modules/savings/` reuses `buildWealthPortfolio` with
other data: it sums in pesos and converts at Balanz's own MEP, never using its dollar total,
which counts cable dollars one to one. The day change is Balanz's and hides on a day with
deposits. The MCP dataset is `savings_positions`.

Since `F17-03` (done 2026-12-29, ADR 0094 amendment,
trading migration `0021`, `portal-mcp-tools-2.6.0`) `/ahorros/historia` shows what was put in,
what it returned, what was collected and every movement since the account opened. The extension
brings it alone (`history-plan.ts`: the daily value plus 90-day movement windows backwards);
never ask the owner for files. `savings-returns-1.0.0` deduces contributions: what the daily
value changed and Balanz's own gain did not, so a securities transfer is never a gain; it then
runs Patrimonio's `buildWealthReturns`. A movement has no ID: it is its content plus its
ordinal (`savings-movement-merge-1.0.0`), and a window that would withdraw over a quarter is
refused (`mass_change`). A trade in dollars is two rows, its costs in pesos at price `-1`
(`savings-operations-1.0.0`); an unknown type is named and enters no sum. Bond payments come
from the IOL sheets, so `wealth-sync` also follows the issues held in Balanz (`alsoHeld`). MCP:
`savings_returns` and `savings_movements`. Files under `src/modules/savings/domain/` that the
extension bundles must not use the `@` alias.

Since `F17-05` (done 2026-12-29, no migration) both returns pages
(`/ahorros/historia`, `/patrimonio/rendimiento`) share `ReturnsWorkspace`: the server sends the
combined daily series (`wealthSeries`) and the browser measures the chosen period
(`measureReturns`, `returns-window-1.0.0`: 1M to Todo, a calendar year or two dates), so changing
it reads no database. A period starts at a close —what was there is the opening, never a gain—
and lives in the URL (`periodo`, or `desde` and `hasta`); `ReturnsNav` carries it across holder
and currency. In the chart the band between the two lines is the gain, so its axis may start
above zero.

Since `F17-06` (in progress until seen in Production, no migration) the holdings table of
Ahorros and Patrimonio draws a mark on every row. The CEDEAR registry only knows companies
already in the graph, so without one `holding-logo-ticker-1.0.0` asks the logo by BYMA symbol
(equal to the US ticker in 410 of 414 published programs; exceptions are declared). It is a
drawing only: it never gives a sector or a valuation. Bonds show initials.

Since `F11-10` (done 2026-12-22, ADR 0076 amendment, no migration) `/lecciones`
teaches seven concepts and one lesson per code of `trading-setups-1.0.0`
(`technical-lessons-1.0.0`; a declared setup without exactly one lesson breaks
the test). Owner decisions: a lesson is an annotated chart plus one-line rules
—no course prose—, and its candles are **schematic** (`schematic-candles-1.0.0`,
declared legs with a seed), because Schwab's minute candles expire and a ticker
chosen on the page would have the client name one; the real examples are the
owner's own tagged trades. A test per lesson checks that the drawing shows what
its rules say (the hammer's 2× wick, a breakout's close and volume, a real RSI
divergence, and in every setup an entry inside its candle, reward/risk ≥ 1.5 and
a stop untouched before the target). `technical-indicators-1.0.0` (SMA, EMA
seeded with the SMA, session VWAP, Wilder RSI, MACD 12/26/9) works in `number`:
drawing aids, never money. The term infrastructure is `EDU-01`'s, built here:
`glossary-1.0.0` validates entries (definition, formula, why, cited sources) and
`GlossaryTerm` opens them by focus or click; `trading-glossary-1.0.0` holds 33
terms. Lesson content renders in any mode (it is repository code); the per-setup
history (`readSetupHistory`, `trading-stats-1.0.0` over tagged trades) only in
`personal` with the trading database. Stats and the trade page link a setup to
its lesson.

The trading surfaces share one look since a 2026-11-16 polish pass: sibling
routes use `SectionNav` and in-page choices `Segmented`, both styled by
`segment-styles.ts` (shadcn's tab list); native selects are `NativeSelect`
(`src/components/ui/`), the same height and border as `Input`. `/plan` and
`/plan/finviz` are titled «Plan» with no subtitle. `/cuenta` leads with the
liquidation value and its change since the open (`live-account-figures-1.0.0`,
which also gives each position's open P&L over cost), colours P&L and quotes
through `pnlTone` and `PercentChange`, and its position size has a «Por monto»
mode (`position-size-amount-1.0.0`: amount ÷ entry in whole shares, the stop
optional, a risk above the per-trade budget flagged with the shares it allowed,
never trimmed). `/plan`'s editor chooses stop and target with `Segmented` and
shows the computed level; the suggested size has «Usar»; the watchlist hides
archived ideas behind a toggle, greys them, and archives or restores per row
(a new revision, never a delete).

The shell reads one map, `src/app/_components/navigation.ts`: Inicio and
Calendario, «Análisis» (Valuación, Matrices, Argentina), «Trading» (Cuenta, Plan, Diario,
Lecciones), «Familia» (Patrimonio), «Personal» (Ahorros) and Configuración at the sidebar's foot. The header shows where the
owner is (`PageLocation`, built by `breadcrumbsFor`), not the brand again, and
the home page is one card per section with a row per page. Nothing planned is
listed: a page enters the map only once it exists.

```bash
pnpm finviz:catalog --file ~/Downloads/screener.html          # dry run: counts and diffs against the stored catalog
pnpm finviz:catalog --file ~/Downloads/screener.html --write  # rewrites finviz-screener-filters.json
```

Since `F11-13` (ADR 0076 amendment, trading migration `0007`)
`/plan/finviz`, a sibling of `/plan` behind an «Ideas · Finviz» selector,
builds links to Finviz's screener; the server never talks to Finviz and nothing
of it is embedded, only linked (`robots.txt` closes the screener and charts to
robots and no terms are published). The catalog is the JSON the owner's saved
screener page embeds, read by the closed `finviz-screener-page-1.0.0` and
regenerated with `pnpm finviz:catalog`; `finviz-screener-catalog-1.1.0` (Snapshot, `v=341`, is the default view, owner's decision) pins its
`filtersVersion` in a test: 78 variables, 2,317 options, and **nothing Elite**
(five whole filters, every «Custom» and 84 options, owner's decision), so one
value per variable. `finviz-screener-url-1.0.0` builds
`screener/stocks?v=&f=&s=` in catalog order —a filter's prefix is its key plus
`_`: Finviz rewrote `ind_` to `industry_`— and reads a pasted Finviz or Flask
link, naming what it drops. Strategies (`finviz-screener-strategy-1.0.0`) are
append-only revisions in `finviz_screener_strategies`, not tied to the Schwab
account, re-validated against the current catalog when read; the actions take
the selection, never a URL. `/plan`'s watchlist opens its active ideas with
`?t=`.

Phase 13 ([ADR 0089](docs/architecture/adr/0089-real-estate-intelligence-cordoba.md),
[model](docs/real-estate/market-model.md)) is Córdoba real estate, its own
module (`src/modules/real-estate/`) that never imports the company engine. It
carries owner exceptions that are not to be "fixed" with the repo's general
rules (reduced real captures frozen in the repo, an unpacked extension, portal
terms not read, no taxes or indexation). Since `F13-01` (migration `0060`) the
domain has its contracts and no network: `listing-capture-1.0.0` is a closed
Zod contract (camelCase; «consultar precio» is `priceStatus = on_request` with
a null price; canonical decimal strings; a canonical URL on the portal's own
host); `listing-revision-1.0.0` writes a revision —the listing's whole
state— only when its content hash changes, lets a search card after the
detail move only the price, refuses to rewrite the chain with a late capture
(`out_of_order`) and removes only with `portal_finished` or `http_404`;
`re-parcel-1.0.0` versions parcels through subdivision, merge and correction
with `closedObservedAt`, so an earlier read never sees a later close;
`property-parcel-link-1.0.0` affirms a property's parcel with ordinal
confidence (owner > geocoded address > own pin; a shared pin is
`location_imprecise`). The seven `re_*` tables mirror the contract with
explicit `is not null` in every check branch (a NULL check passes), and the
rollback refuses while revisions exist. Synthetic fixtures live in
`real-estate/infrastructure/synthetic-listings.ts`. The listing → property
link (deduplication) is `F13-05`.

```bash
pnpm extension:build                                         # extensions/listings/.output/chrome-mv3, loaded unpacked in Brave
pnpm inmuebles:corpus --file ~/Downloads/remax-ar-….json --name casa-1 [--write]   # freezes an exported page
```

Since `F13-02` ([runbook](docs/runbooks/inmuebles-captura.md)) the WXT/MV3
extension in `extensions/listings/` (dedicated Brave profile «Inmuebles»)
captures on view. `portals/registry.ts` is the only list (patterns in
`portal-matches.ts`, import-free for the manifest; a test demands every
contract field declared with basis and path or a reason). No auto-imports
and the domain is imported by **relative path**: WXT forces its own `@` to
the extension folder. `remax-ng-state-1.0.0` reads Remax's
`<script id="ng-state">` (Angular SSR: API responses found by URL, the key is
an unstable hash), ID = the listing uuid (`entityId` on cards). SimHash
(`description-simhash-1.0.0`, `BigInt(…)`, never `1n` literals: the repo
targets ES2017) and `listing-features-1.0.0` run in the browser from the first
capture because they are in the content hash; dHash is `F13-05`. The service
worker queues (`listing-capture-queue-1.0.0`) and sends batches of 50 to
`POST /api/inmuebles/captura`, which demands `Origin:
chrome-extension://gmhcgoihkkneboibeanlkemldaalnikk` (the manifest's public
`key`), `CAPTURE_TOKEN` (the MCP token rule, another token) and the
`inmuebles-captura` budget (300/day, kill switch); each capture is validated
apart and applied under an advisory lock (`postgres-listing-store.ts`). The
agent measured Remax through a **Haiku subagent** driving Claude in Chrome
(owner's choice: a cheap model browses, extracts to the scratchpad; Brave
needs the native host manifest copied to its `NativeMessagingHosts`);
`javascript_tool` truncates output at ~2,000 characters, so real pages are
exported by the extension's «Exportar página» and reduced by
`listing-corpus-reducer-1.0.0` (an allowlist). `/inmuebles` and
`/inmuebles/[portal].[id]` (`listing-view-1.0.0`) read stored listings only.
Measured: 157 listings, 32 detail pages, 187 revisions, 0 challenges.

Since `F13-03` (in progress until a week is measured, ADR 0089 amendment)
the extension sweeps on its own (`listing-sweep-1.0.0`, `extensions/listings/sweep/`):
a daily time per portal drawn by an FNV-1a hash between 08:30 and 11:30
Buenos Aires (never `Math.random`, so a restarted worker keeps it), a 15-minute
check alarm, one background tab (`active: false`) in a profile window, its id in
`storage.session` (Hyprland has no minimized windows, and a lost id opened a
window per page), navigated in series, 8–15 s
between pages in the worker and 45–120 s pauses woken by `chrome.alarms` (an
MV3 worker dies after 30 s idle). The plan (followed → saved searches' first
page or the adapter's `defaultSearches` → details older than 7 days → deep
pages with a cross-day cursor and card-only listings) is saved with its cursor
after every visit; at most 25 pages, the stored cap only lowers. A challenge
blocks the day, two days in a row pause; the endpoint's kill switch answers
`503` with `X-Capture-State: disabled`, which, an exhausted budget, bad
credentials or a closed window stop the day; «Barrer ahora» relaunches a
stopped day, never a challenged one. In Production the extension sends with
the MCP's Vercel bypass; the token is in `.env.capture-production.local`.

```bash
pnpm inmuebles:locate                          # what is pending and what the stored data would read; no network
pnpm inmuebles:locate --apply [--retry]        # plans and runs the location jobs (spends quota), writes readings
pnpm inmuebles:zoning-query --file ~/q.json --apply   # the owner's municipal zoning query for a parcel
```

Since `F13-06` (ADR 0089 amendment of 2026-11-28, migration `0061`) every
listing has a location reading (`listing-location-1.0.0`), resolved on open
of `/inmuebles` and the listing sheet by `refreshListingLocations` (one
boolean) as one `real_estate_location_refresh` job per source —barrios,
the 8256 layer, Georef, parcels— under the usual lease, budget and kill
switch; a new reading only when what it read changes (`input_hash`), never
for a price. Measured first on the 364 Remax listings: 300 round the street
number to the hundred and the geocoded parcel matched the listing's land in
0 of 115 cases (the pin's in 72 of 141), so `location-precision-1.0.0` reads
a round number as `address_block` (the block and the barrio, never the
parcel) and the own pin wins; a pin repeated with another address is
`portal_pin_shared` (owner decisions). `declared-address-1.0.0` never sends a
lot or manzana designation to Georef (`georef-ar`, `POST` batches of 1,000,
CC BY 4.0). `parcel-match-1.0.0` affirms the IDECOR parcel under the point
(`idecor-geoserver`, one WFS `INTERSECTS` per point, CC BY-SA 4.0) only
within ±10 % of the listing's land or as a building's parcel for a unit;
otherwise it stays a candidate. Barrio (the Municipality's 2023 KMZ,
`cordoba-gobierno-abierto`) and zone (`idecor:CBA_Ordenanza_8256`, the whole
layer as a release every 30 days, point-in-polygon in code,
`point-in-polygon-1.0.0`) come from the best point, with or without a
parcel (owner). `zoning-resolution-1.0.0`: `official_map` for a parcel-locating
point inside one polygon, `corridor_inferred` when every polygon within 25 m
is one zone (a block point sits on the street axis, the zone boundary),
`unknown` naming the candidates, and `official_query` from the owner's
command; an urban agreement (Ord. 12077) gives no parameters and a 0 is
«not published». `buildable-envelope-1.0.0` reads floors as published
(«Planta Baja + 2 pisos» = 3; without it 3.5 + 2.8 m), binds by FOT or
height, moves FOT ±0.3, and is computed at read time. The provincial
nomenclature is 16 digits (21 under horizontal property, joined to its 16).
The land value layer publishes a PH's units with 21 digits too:
`idecor-wfs-land-value-1.1.0` joins them into their 16-digit parcel at their
median (its own 16-digit value wins), and a location failure recorded under
another parser version is not remembered, so a fixed parser frees it once.

Since `F13-05` (in progress, ADR 0089 amendment of 2026-11-30, migration
`0062`; the owner reordered Phase 13 that day: Remax only, `F13-04` last) the
extension's service worker computes `photo-dhash-1.0.0` from each card's
360×200 photo (`listings/<id>/360x200/<photo>.webp`, measured in Brave; the
CDN answers `403` without a browser User-Agent), up to five per listing with a
per-listing cache, and sends only the hashes. Fingerprints are **not facts**:
`factsOf` empties them so no stored content hash moves, and they live in
`re_listing_photo_fingerprints`, append-only when they change.
`listing-dedup-1.0.0` vetoes on surface (±5 %), rooms, bedrooms and pins over
1 km, then weighs photos (0.35 each, up to two), description, surface, price,
pin and rooms; it affirms only with two photos in common and 0.85, candidates
from 0.45, and ignores a photo shared by four listings. `listing-units-1.0.0`
builds units at read time from affirmed pairs and the owner's append-only
decisions (`re_listing_match_decisions`, `decideListingMatch`); a candidate
never enters a figure. `listing-price-history-1.0.0` reads days listed (a lower
bound: Remax publishes no date), cuts, cumulative cut, relists, spread and
«not seen since»; stale needs 60 days of sweep and 30 active units. Thresholds
are provisional until a week of real fingerprints, and removal by a visited
detail is still unmeasured.

Since `F13-07` (ADR 0089 amendment of 2026-11-30, no migration) every sale
listing has a reference value. `listing-valuation-1.0.0` builds one unit per
house (`listing-units-1.0.0`) at its lowest active asking price, converts pesos
at the BCRA wholesale rate (variable 5) of the price's day or up to seven days
before (`fx_unavailable` otherwise) and counts every exclusion by reason.
`avm-comparable-1.0.0` fits, per property type, a ridge (`λ = 1`) on
`log(USD/m²)` over the surface basis (covered for flats, offices, retail and
parking; total for houses and PH; land for land), with missing attributes
mean-imputed plus a missing flag, never zero, and a barrio effect shrunk by
`n/(n+30)` in three backfitting rounds; it runs in `number` and rounds dollar
outputs. The band is predictive and out of sample: ten fixed folds by FNV-1a
of the key, quantiles 25/50/75 of the held-out residuals, coverage measured
per fold against the other folds' band, «mal calibrada» beyond 10 points from
50 % (owner's decision until 90 days of sweep allow the temporal backtest).
Fewer than 30 units is `comparable_band_unavailable`. The sheet shows asking
price, reference, band, percentile, `closing-discount-1.0.0` (0/5/10 %) and the
eight nearest comparables within ±30 % of surface; the list shows the
percentile. Measured in Production: median error 22 % flats, 33 % houses, 47 %
land, 50 % retail; coverage 45–49 %; PH, offices and parking refused.

Since `F13-11` (ADR 0089 amendment of 2026-11-30, migration `0063`)
`/inmuebles` opens with opportunities. `opportunity-ranking-1.0.0` orders active
sale units by their band percentile (lowest first), names why a unit without a
band has no place (`excludedUnits` in `listing-valuation`, or
`comparable_band_unavailable` with what the segment lacks), marks a price under
half the p25 (`farBelowBand`, a fact, not a cause), compares USD/m² with the
median of the **other** units of the same type and barrio (three at least,
never the city), and carries alerts with their figure —price cuts and the
cumulative cut, stale against the p75 only when `staleness` decides, new below
p25 (first seen within seven days and not on the sweep's first day), relist.
What arrived since the previous visit uses `surface_visits` with the
`inmuebles` surface and `listing-price-history-1.1.0`'s `lastPriceCutAt`;
`recordRealEstateVisit` takes no input. Filters (type, barrio, USD range,
focus) live in the URL and an invalid one does not filter
(`opportunity-query`). It never says «comprar» or «barato». Measured: 655
ranked, 164 below p25 (18 under half), 43 new below p25.

Since `F13-08` tanda 1 (in progress, ADR 0089 amendment of 2026-11-30, no
migration) the listing sheet carries «Casos»: `deal-livein-1.0.0`,
`deal-flip-1.0.0` and `deal-develop-1.0.0`, computed at read time with an
`inputHash` over `deal-parameters-cordoba-1.0.0` (declared ICC-Cba, transcribed
by hand each month; remodel scopes as ICC multiples; transaction costs;
demolition; 80 % sellable, 20 % developer margin, 15 % soft costs), each
parameter with its source or marked as an assumption with what was consulted.
Owner decisions with the measured table: a finished house asks the **p75 of
its own band** (`finished-value-1.0.0`; the AVM's «good» counterfactual gave
2.57× on houses), and soft costs bring the lot to 17.7 % of sales against
the market's 16 %. `predictBand` prices a hypothetical unit (the new two-room
apartment of a lot's barrio) with the whole-segment model and the
out-of-sample residual quantiles. Gaps are named, never zero. The extension
also sweeps Remax rentals in Capital (136, only 2 parking spaces): rental and
parking cases are tanda 2.
Lot incidences are computed once for the whole market (`lotIncidences`). Its
`/inmuebles/casos` page was removed in `F13-31`.

Since `F13-14` (ADR 0089 amendment of 2026-11-30, no migration) the model is
relative to the zone: `barrio-adjacency-1.0.0` reads which barrios touch
(a vertex within 30 m, cached per layer release), `avm-comparable-1.1.0` fits
each segment with the barrio shrunk toward its neighbors and toward the city
and keeps the one with the lower out-of-sample median error (`barrioPrior`;
retail keeps the city), houses and PH price the covered m² with land as a
feature, `opportunity-ranking-1.1.0` and the develop incidence compare with
the zone (barrio + neighbors) when the barrio has fewer than three peers, and
`deal-develop-1.1.0` names `lot_too_large` above 2,500 m². Measured: median
error apartments 21.3 → 20.2 %, houses 33.3 → 30.8 %, land 46.7 → 46.1 %.

Since `F13-09` (ADR 0089 amendment of 2026-12-01, migration `0064`, owner's
decisions with the measured table) the listing sheet carries «Negociación».
`negotiation-leverage-1.0.0` is computed at read time: the offer range goes
from `min(p25, asking × 0.90)` to `min(p50, asking)` —an asking at or below
the p25 (149 of 638 measured) reads 90–100 % of the asking, marked— and the
walk-away is `min(p50, asking, chosen case's maximum)`, marked «el caso no
cierra en el rango» with the gap when the case sits below the range, which
never moves. Live-in and flip publish `maxPurchaseUsd` (the price that equals
buying it finished, the one that leaves zero profit); develop uses its max
offer. Levers are figures (days listed, cuts, relists, duplicate spread,
percentile), never a script. `negotiation-log-1.0.0` lives in
`re_negotiation`, append-only per listing with a check per kind: the chosen
case **frozen** (version, input hash, maximum, asking; shown next to today's
figure when its inputs moved), offers and counteroffers (canonical amount,
USD or ARS read at the BCRA wholesale of its date, plain-text conditions) and
the outcome. `recordNegotiationEntry` takes a closed schema; the case travels
as a code and the server computes its figure. The portal contacts no one.

Since `F13-10` (in progress until the owner reviews ten real listings, ADR
0089 amendment of 2026-12-01, migration `0065`, owner's decisions) the owner
follows listings: `re_portfolio` (`listing-portfolio-1.0.0`) holds, append-only
per listing, a stage —following, visited, negotiating, purchased, discarded;
visits without a stage read «visited»— and visits with five closed rubrics
(humidity, structure, installations, orientation, noise; `null` when not
looked at), an optional chosen scope and plain-text notes, recorded by
`recordPortfolioEntry` (a future visit date is refused). `visit-remodel-scope-1.0.0`
turns the latest visit of the **house** (every listing of its unit) into the
remodel scope live-in and flip use and label: compromised structure or severe
humidity → `full`, cracks, minor humidity or dated installations →
`systems`, the three seen and sound → `finishes`, fewer than three seen only
**raises** the published scope, the owner's choice wins; `visitScope` enters
the case context only with a visit, so no stored case hash moves.
`/inmuebles/cartera` (`portfolio-view-1.0.0`) lists followed listings with the
price moved since following (same currency), a removal the sheet confirmed,
relists and «not seen since». `/inmuebles/mapa` (`listing-map-1.0.0`) draws the
list's own units and URL filters as one point per house at its best location
reading —block or shared pins hollow, barrio-only ones counted, never placed—
toned by band zone in one hue (below p25 also larger), with an equivalent
table. The basemap is the repo's own (`cordoba-basemap-1.0.0`): a Protomaps
(OSM, ODbL) PMTiles extract of the city to z14 (2.9 MB) with Noto Sans glyphs
and MapLibre's worker in `public/maps/`, read by same-origin range requests,
so the CSP did not move; a test pins the extract's hash and header and the
worker byte for byte against `node_modules`. The style drops the icon layers
(no sprite). Regenerating is in the capture runbook.

Since `F13-15` (ADR 0089 amendment of 2026-12-01, migration `0066`, owner's
request after a critical review of the phase) the model reads location. With
`k = 30` and a median of one listing per barrio the barrio barely weighed, so
the list ranked cheap barrios (houses below p25 by barrio quintile:
31/19/11/3/0 %). `land-value-index-1.0.0` is the median $/m² of
`idecor:valor_tierra_urbana_2025` (the Province's mass appraisal, 370,777
parcels in Capital) over the parcels touching a ~66 m box around each
listing's best point —a block or a shared pin too: it is a location index,
not the parcel—, one IDECOR request per point as a «Valor de la tierra»
step of the location refresh after parcels, within the same point cap,
stored append-only in `re_point_land_value_lookups`. `avm-comparable-1.2.0`
takes its `log` as a feature with a missing flag (pesos of the appraisal,
never converted to dollars), picks `k` from `30, 10, 3, 1` × the two priors
by out-of-sample error (`barrioShrinkK`), and measures **location bias**: the
share below the other folds' p25 per land-value tercile, «sesgada por
ubicación» beyond 10 points from 25 %. `deal-develop-1.2.0` names
`no_apartment_market` with fewer than three apartments for sale in the barrio
and its neighbors and prices the typical apartment with the lot's land;
`opportunity-ranking-1.2.0` keeps far-below-band prices out of the list and
its counts unless `revisar=1`, like the cases. Measured on Production in
memory: houses 31.4 → 23.3 %, apartments 22.7 → 20.6 %, land 49.1 → 38.3 %;
the whole valuation went from ~100 to ~400 ms. Before new parts, the owner
queued `F13-16` (real listing dates from Remax's numeric id, the rotation to
the last page, the missing rentals, the portal telling the extension what to
visit) and `F13-17` (theses and a «Hoy» view); `F13-18` (a small photo per
listing) waits for the owner's storage decision.

Since `F13-16` (done 2026-12-02: 21 rentals and 221 numbered listings the
first day, ADR 0089 amendment of 2026-12-01, migration `0067`) listings have
dates. Remax publishes
none (measured: no date key on card or detail), but the card's numeric `id` is
a national counter that falls strictly with «más recientes».
`remax-ng-state-1.1.0` reads it as `portalSequence`, an optional capture field
**outside** the facts and the content hash (the contract stays
`listing-capture-1.0.0`), written once to `re_listings.portal_sequence`.
`listing-age-1.0.0` derives bounds, never estimates: created no later than the
first sighting of any listing with a number at least as high, and after the
start of the previous swept day (page 0 of «más recientes» is visited daily);
no number or no earlier day means no lower bound. `DECLARED_SEQUENCE_ANCHORS`
is empty: Wayback holds no state with the number. `listing-price-history-1.2.0`
counts days from the unit's bound, and `opportunity-ranking-1.3.0` calls a
listing «nuevo» only with a creation bounded to seven days, so an old listing
the rotation finds late is not new; days read «≥ N», «N» or «N–M»
(`daysListedLabel`). `listing-sweep-1.1.0` always sweeps the adapter's
searches (sale **and** rent) plus the saved ones —`1.0.0` dropped the defaults
once one was saved, and the loaded build predated the rent search, hence zero
rentals— and rotates to each search's `totalPages`.
`GET /api/inmuebles/barrido?source=` (the capture's gates, shared through
`admitExtensionRequest`) answers `listing-sweep-directives-1.0.0`: up to ten
listing pages —the active portfolio, then the ranking's candidates never seen
in detail— visited after the followed ones; without an answer the sweep runs as
before. Deploy the server and `0067` before reloading the extension: the
production contract is strict. Chrome sends no `Origin` on the service
worker's `GET`, so that one request accepts an absent `Origin` (a foreign one
is still 403, the bearer is still required); the capture `POST` keeps
demanding it.

Since `F13-17` (in progress until a sweep serves directives after the deploy,
ADR 0089 amendment of 2026-12-02, migration `0068`) `/inmuebles/hoy` opens the
section. The owner declares theses in the page (`real-estate-thesis-1.0.0`,
`re_theses`, append-only, `saveThesis` with barrios checked against the
municipal layer): case, barrios with or without their neighbors, types, a USD
range and the «casi pasa» threshold. `deal-stress-1.0.0` prices six scenarios
—finished house (or new apartment) at p25/p50/p75 × works at cost or +25 %—
at read time, outside the cases' context so no frozen negotiation hash moves;
a case **passes** at p50 with works +25 % (owner, with the table: at p25 of its
own band the median required drop was 112 %), else it names the drop and how
many of six close. `thesis-today-1.0.0` lists passes and almost-passes per
thesis with counts; `listing-portfolio-1.1.0` discards with a closed reason
(`re_portfolio.discard_reason`), the discard price is the last revision before
it and the house returns only if that listing's price drops in the same
currency; a live stage on any listing of the house wins over a discard.
`listing-confidence-1.0.0` shows five facts (precise location, published
condition, detail seen, two fingerprinted photos, coherent surfaces); what
passes or almost passes without its detail joins the sweep directives after
the portfolio, with the reason the loaded extension already accepts. Remax's
barrio search filters by a location id and returns nothing for Juniors, so
thesis searches stay out: coverage comes from rotating all of Capital.

Since `F13-19` (ADR 0089 amendment of 2026-12-03, no migration, owner's
decisions with the measured table) what is bought is a fact with its basis
(`purchased-object-1.0.0`): whole parcel, a horizontal-property unit, a parking
space or unknown. IDECOR publishes the regime in the parcel's `Estado`
(`EDIFICADO PH`, `EDIFICADO NoPH`, `BALDIO`), and only an **affirmed** parcel
contradicts the listing type: a house or lot without one is the whole parcel,
a PH without one is a unit, an apartment is always a unit, an office or shop
outside a PH building is `unit_or_parcel`. `deal-develop-1.3.0` needs the whole
parcel and names `horizontal_property_unit`; `purchasedObject` rides in the
case context but out of its hash, so no live-in or flip hash moved. The sheet
shows «Qué se compra». Measured: 288 → 256 develop cases (PH 30 → 2).

Since `F13-20` (ADR 0089 amendment of 2026-12-03, migration `0069`, owner's
decisions with the measured table) every active sale unit has a best use.
`best-use-1.0.0` takes the business cases —flip and develop— and keeps the one
with the highest margin `(strict maximum − price) / price` over
`deal-stress-1.0.0`'s strict scenario, with the second beside it and each
discarded case named by one code. Live-in does **not** compete: it shares the
finished value and the works with flip but never sells, so it beat flip in
911 of 911 units; it stays the sheet's and a thesis's own case. Rent,
parking, expand and subdivide join when they exist. `opportunity-ranking-1.4.0`
orders `/inmuebles` by that margin (what has no business goes last, by
percentile, which stays as context; a «Pasan» focus), so the sweep's
candidates follow it too; `real-estate-thesis-1.1.0` lets a thesis ask for
`best_use`. `BestUseVerdict` shows passes / almost (≤ 15 %) / no / no business
with an icon and the margin written («no cierra» at −100 % or below).
Measured: flip 847 and develop 100 of 947 units with a case; 10 of the top 50
by percentile stay in the top 50 by margin.

Since `F13-27` (ADR 0089 amendment of 2026-12-07, no migration, owner's
decisions with the measured table) the business cases share a basis:
`deal-stress-2.0.0`'s strict maximum for flip and develop is the price that
grows what is invested at 15 % a year in dollars over the business's own term
(`business-terms-cordoba-1.0.0`: flip 6 months, develop 30), purchase and works
at the start and the sale at the end, without the developer's 20 %. The cases
themselves, their hashes and negotiations do not move. Measured on a local
replica of Production: 26 passing (19 develop) → 6 (all flips), 39 units change
best use.

Since `F13-21` the decision view opens `/inmuebles`, «Hoy» and the sheet with a
verdict (`best-use-verdict.ts`: passes, almost, no, none; each is also a URL
focus). `VerdictCard` is one card per house: icon, colour and word, «Margen 6 %»
or «Bajar 10 %», the best use and a zero-based gauge of the asking price against
the strict maximum; a far-below-band price reads «Revisar precio». Opportunities
shows only passes and almosts (else the six nearest), and `thesis-today-1.1.0`
the three nearest when nothing passes, never sent to the sweep. The sheet folds
price, cases, negotiation, location and history. No migration, no hash moved.

Since `F13-22` (ADR 0089 amendment of 2026-12-07, migration `0074`, owner's
decisions with the measured table) «Ampliar» is a third business case.
`deal-expand-1.0.0` keeps the house, sells it as is (asking price or its p50 if
lower, less the yard it loses) and builds 60 m² units in the yard, ground floor
plus one: free FOS (the house read as one storey) × up to two floors, within the
surplus buildable. It needs the whole parcel and exists only if the units leave
money in the strict scenario (`units_leave_nothing`); without that rule it would
beat flip almost everywhere just by reselling the house. 18 months is a declared
assumption (`expansion-cordoba-1.0.0`). It joins `best-use-1.1.0`,
`deal-stress-2.1.0`, theses and negotiation; no other case's hash moved.
Measured: 11 houses, 2 pass, 4 almost.

Since `F13-23` (ADR 0089 amendment of 2026-12-07, no migration)
`unit-density-cordoba-1.0.0` declares how many dwellings a lot admits by zone,
transcribed from Ord. 8256 (m² per unit, Art. 42 rounding, two per parcel by
Art. 26; L, M, N and N1 admit no apartments, `housing_not_admitted`; another
ordinance is `not_read`). Sewer connection, which raises some caps, is never
assumed. `deal-develop-1.4.0` builds at most that many typical apartments and
`deal-expand-1.1.0` counts the standing house as one; `unitLimit` stays out of
the common case hash, so live-in and flip hashes do not move. Ord. 8133
regulates only industrial uses, so its layer is not downloaded; parking lots
follow Ord. 12625 (read in the amendment, for `F13-24`). Measured: it trims 191
of 308 develop cases; expand almost-passes go from 4 to 2.

Since `F13-24` (ADR 0089 amendment of 2026-12-07, migration `0075`, owner's
decisions with the measured table) «Cochera» is a fourth business case.
`deal-parking-1.0.0` demolishes and rents the lot by the space (25 m² each) at a
declared ARS 100,000 a month (`parking-cordoba-1.0.0`, 70–130 thousand around
it) until 30 own rental listings make a band; uncovered, roofed only in the
Centro barrio. It needs the whole parcel, ten spaces (`lot_too_small`) and
three parking listings for sale in the barrio or its neighbors
(`no_parking_market`, replaced by `F15-07`'s demand): without that it picked cheap
lots on the city's edge. It
never sells, so the maximum price is net rent over the 15 % return less works.
Measured: 73 lots, median yield 4.7 %, 1 passes.

Since `F13-12` (ADR 0089 amendment of 2026-12-08, no migration) a thesis with the
live-in case lists **every** house it covers in «Hoy» (`home-search-1.0.0`), not
only what passes: purchase with costs plus works in the three scopes, by
percentile, «Oportunidad» below the p25, entries and cuts of the last seven days
(a window, so opening another page never consumes them), the listing's declared
barrio marked when there is no point. The owner's thesis is the declaration.
«Hoy» runs the location refresh, and the sweep is asked for the detail of all
those houses. Measured: 6 houses, 2 opportunities.

Since `F13-29` (ADR 0089 amendment of 2026-12-08, no migration)
`listing-sweep-1.2.0` gives half of the daily 25 pages to search listings (24
prices per page; `1.1.0` put every detail older than seven days first and stopped
rotating, so 83 % of the listings were seen on a single day), and visits the
detail only of what nobody saw in ten days. `listing-price-history-1.3.0` counts
a cut from 1 % and keeps the last one whole (`lastPriceCut`).

Since `F13-30` (ADR 0089 amendment of 2026-12-08, migration `0076`) the cases use
realistic numbers (`deal-parameters-cordoba-2.0.0`): works in three steps
(0.20/0.45/0.75 × ICC), each with its own resale (`resale-value-1.0.0`: +4/15/25 %
over the p50, never above the p75), `finishes` when the condition is not
published, and flips of 6, 8 or 10 months. `deal-rent-1.0.0` is a fifth business:
a home or a parking space rented out at 8 % net, only with three similar rentals
nearby (`no_rent_market`); the stored home rentals are their own segment
(`listing-valuation-1.2.0`). `avm-comparable-1.3.0` uses detail-only attributes
only when half of the segment was read in detail. `deal-stress-3.0.0` is the only
sensitivity. A price made only of ones is `no_price`. Measured: 81 of 1,218 pass
(6 before), 90 more within a 15 % cut, none by building.

Since `F13-31` and `F13-18` (ADR 0089 amendment of 2026-12-08, migration `0077`)
the section is three tabs —Hoy, Oportunidades, Cartera— and **one list with three
views**: cards or a sortable table at `/inmuebles`, the same filters on
`/inmuebles/mapa` (`listing-map-1.1.0`, toned by the list's verdict).
`opportunity-ranking-1.5.0` sorts by eight columns (stable, nulls last both ways,
`orden=` in the URL) and filters by business. A cut reads whole everywhere
(`PriceCutBadge`: from, to, percent, day); «Hoy» opens with the last seven days'
(`readRecentPriceCuts`). `src/server/real-estate/load-real-estate.ts` is the one
loader of every surface and of the sweep directives, which now follow the list's
margin. A listing keeps only its cover photo's **URL** (`coverPhotoUrl`, outside
the facts and the hash; adapter `remax-ng-state-1.3.0`): `ListingPhoto` loads it in
the browser without a referrer, never through `next/image`, and `img-src` opens
exactly `LISTING_PHOTO_PREFIXES`. Deploy the server and `0077` before reloading
the extension.

Since `F13-32` (ADR 0089 amendment of 2026-12-08, migration `0078`) renting no
longer competes with the businesses, which it buried: `best-use-2.0.0` ranks
flip, develop, expand and parking and carries `rent` apart, and `/inmuebles`
reads as «Negocios» (by margin) or «Renta» (by net yield, 5 % by default,
`rental-cordoba-1.1.0`). `/configuracion/inmuebles` edits the numbers
(`deal-settings-1.0.0`: append-only revisions in `re_deal_settings` holding
**only what the owner changed**, the rest from `deal-parameters`) and previews
how many units would pass before saving. Parameters travel explicitly to every
case —never read a constant of `deal-parameters` inside one— and an override
enters the hash of the cases in its `hashedIn` only, so without overrides no hash
moves. The value model, the ordinance and the minimum comparables are not
editable.

Since `F13-33` (ADR 0089 amendment of 2026-12-08, migration `0079`) a listing that
is gone is a **removal**, not an exclusion. Remax answers a dead listing with a
`200` whose `ng-state` carries `findBySlug` without data, code `500` and «No se
encuentra propiedad con slug …», then jumps to `/`; `remax-ng-state-1.4.0` reads
only that as `portal_not_found`, and since the page has no uuid the removal
travels by canonical URL (`listing-removal-request-1.0.0`, the same
`POST /api/inmuebles/captura`). The owner's button is «Ya no está» /
«Sigue publicado» (`recordListingStatus`, `owner_declared`). `listing-removal-1.0.0`
writes one more revision, undone by any later sighting; a removal older than the
last sighting is `out_of_order`. `listing-sweep-1.3.0` drops removed listings and
does not revisit an unreadable sheet for ten days. What the extension bundles must
not import the `@` alias, hence `listing-removal-contract.ts`: `pnpm test` does not
catch it, `pnpm extension:build` does. Deploy the server and `0079` before reloading
the extension.

Since `F15-01` (done 2026-12-18 after the owner's review of the top 20 of each side,
ADR 0089 amendment of 2026-12-11, migration `0082`) a verdict can be **review**
before it can pass. `listing-quality-1.0.0` names why with one code each:
`far_below_band`, `bottom_percentile_unseen` (percentile ≤ 5, detail not seen),
`surfaces_incoherent`, and `below_land_value`
(`land-value-plausibility-1.0.0`: on a whole parcel, the price against IDECOR's
land value × lot at the market/VUT ratio of land for sale, below a third). Review
is never `passes` or `almost` anywhere —`opportunity-ranking-1.7.0` (last, out of
the focuses unless `revisar=1`), `thesis-today-1.2.0`, `home-search-1.2.0`, the
map, the MCP (`verdict = review`, `reviewReasons`) and the sweep, which asks only
for a review whose sole reason is the missing detail and that would pass
(`candidate_without_detail`)—; a test matches the page's counts with
`properties`. `listing-title-1.0.0` marks boleto or possession on the verdict
and succession apart; with no published condition the card says «Si está bien»
when full works change the verdict (`fullWorksVerdict`, no hash moves).
`listing-features-1.1.0` reads demolition phrases as `to_renovate` and seller
tags (`owner_direct`, `urgent`, `swap`) with no weight, outside the facts and
the hash (`re_listings.seller_tags`, `remax-ng-state-1.5.0`, `nextSellerTags`).
`location-tier-1.0.0` is the land-value tercile among stored points, a filter
(`ubicacion=`) and a sort. Measured on the replica: 65 passes and 80 almost →
40 and 77, 28 to review; 115 of 145 change with full works, which reopens
`F14-08`'s «leer la obra». Deploy the server and `0082` before reloading the
extension.

Since `F15-03` (done 2026-12-16, owner's exception alongside `F15-01`; ADR 0089
and 0090 amendments of 2026-12-16, migration `0083`) the market is evaluated
once per change, not per render. `real-estate-evaluation-1.0.0` is a one-item
`real_estate_evaluation` durable job under the internal source
`inmuebles-evaluacion` (24/day, kill switch, no network) that reads the market
with the render's own functions and publishes, in one transaction,
`re_evaluation_runs` (cutoff, the `data_versions` of the twelve tables it read,
content hash, its `ingestion_runs` row) and one row per unit in
`re_unit_evaluations` (verdict, best kind, margin, price, `passing_since`, and a
`jsonb` with the unit's reading —best use **without** scenarios, `packBestUse`
drops `best`/`second` and rebuilds them from `options`— plus what the card and
map take from its listings, `UnitDisplay`); the last two runs are kept
(seven until `F15-29`).
Opening `/inmuebles` or the map calls `refreshEvaluation` (no input): a run is
enqueued when any input table moved since the last run and no listing was seen
for 15 minutes (`settling` otherwise), and every owner decision that changes
the evaluation enqueues one right away. Every finished run publishes, even an
identical one, because it records the versions read. The list, the map, the
sweep directives and the MCP's `properties` read the latest run; «desde tu
visita» is computed at read time (`sinceVisitMarks`), the sheet stays live, and
`simulate`/`prepare_change` use the live `propertiesModel`. Since the second
increment (`real-estate-evaluation-1.1.0`, migration `0084`) the run also
publishes `re_evaluation_runs.today` (`EvaluationToday`: theses with stress and
best use without scenarios, the portfolio view, the week's price cuts, and
address, photo, proposal and last cut of only the houses those pages name),
which «Hoy» and the portfolio read through `readToday` (26 KB on the replica);
a run of another version is not current and reruns on open without waiting for
the sweep, and `EvaluationRefresh` asks again on every server render
(`renderedAt`), so an owner action on the page shows its new run when done. Since the third
increment (`real-estate-evaluation-1.2.0`, migration `0085`) the list and the
map read `re_evaluation_runs.index_brotli` —per unit only what filters, sorts,
counts and draws, JSON in brotli and base64, `best`/`second` by kind— through
`readIndex` (153 KB on the replica against 2.8 MB), and the list reads whole
rows only for what it shows (`readUnits`); filter, sort, verdict and map are
the same functions, generic over that minimal shape. Since the fourth
(`real-estate-evaluation-1.3.0`, migration `0086`) the run also publishes the
MCP's `properties` rows, built by `assistantRowsOf` and compressed in
`re_evaluation_runs.assistant_brotli` with their field names (rows of another
shape are not read: the MCP falls back to the whole run); the engine reads a
`PropertiesTable` and `get_record` reads only that house's row (135 KB and
2.7 KB against 2.8 MB). The list's card reads «Pasa desde 16/12» from the
run's `passingSince`.

Since `F15-04` (in progress until a week of real messages,
[ADR 0092](docs/architecture/adr/0092-real-estate-telegram-alerts.md),
migration `0087`, [runbook](docs/runbooks/telegram-alerts.md)) every published
evaluation run is followed by `real-estate-alerts-1.0.0`: **one** Telegram
message with what entered «pasa» or «casi» (and almost → passes), what is new
in each thesis, price cuts of followed units and candidates (same currency) and
followed listings that are gone; nothing without news. It compares against the
**last alerted baseline**, never the previous run: `re_alert_deliveries` holds
one row per run (repeating the step never repeats the message) and the compared
state only for the latest baseline; a `failed` send keeps the baseline. The
first configured run sends only the counts. `telegram-bot` is a destination
(`approved_personal`, 12/day, kill switch); the door gained a fifth credential
kind, `env_path`: it authorizes `POST /sendMessage` and only then prepends
`/bot<token>` from `TELEGRAM_BOT_TOKEN`, refuses a token with `/`, `%` or `.`,
and scrubs it from a transport error. `TELEGRAM_CHAT_ID` is an integer; without
either variable nothing runs. The message is server-side, but news comes from
the sweep, so with Brave closed nothing arrives: the extension posts
`POST /api/inmuebles/evaluacion` (the capture's gates, no body) once a whole
sweep ends and its queue is empty, which enqueues the evaluation with
`sweep_end` (no 15-minute wait). `listing-sweep-1.4.0` adds an afternoon pass:
two pages of «más recientes» for sale, drawn between 17:00 and 19:00 Buenos
Aires, only after a whole morning.

Since `F15-11` (done 2026-12-23, ADR
0089 amendment of 2026-12-19, no migration, owner's decision) an evaluation is
made with location. `located-evaluation-1.0.0`: `sweep_end` and opening a
surface that already has a published run first ask the location step of
`F13-06`; only when it is `fresh` (or what is left already `failed`) do they
evaluate. Otherwise they answer `waiting_locations` and, after the response,
locate in up to four passes and then evaluate with the same trigger. A location
source out of quota stops the chain without evaluating (`blocked`, with
`resumesAt`) and the page stops polling. With no published run, and on
`owner_change`, it evaluates at once. Telegram follows the published run, so it
waits too. The chain must await the evaluation worker: `after()` only holds the
function until its promise settles, and an unawaited worker sat queued for hours. Measured: La Voz's 12:22 sweep evaluated 518 units with no parcel or
land value.

Since `F15-13` (ADR 0089 amendment of 2026-12-19, no migration, owner's
option with the measured table) building businesses pay as they go:
`build-schedule-cordoba-1.0.0` buys the lot and demolishes on day one, pays the
works evenly between 20 % and 80 % of the term and sells at its end, discounted
in closed form (`scheduledWorksDiscount`); `deal-stress-4.0.0` and
`deal-expand-1.2.0` use it, and develop and expand are stressed with
`newWorksOverrun` (10 %, the CPAU's contingency) instead of a remodel's 25 %
(`strictWorksFactorOf`). `buildable-envelope-1.1.0` reads the stepped profile
plate by plate over the sketch's 20 m depth and carries `heightBasis` only when
used, so no box envelope moves a hash. Measured: construction costs 1,551
USD/m² of list before land, margin or time against a new apartment's 1,168
where lots are sold, so development still never passes; that is not to be
"fixed" by tuning defaults. Expand: 2 pass.

Since `F13-04` (in progress until a real sweep is measured, merged on
2026-12-18 ahead of `F15-05` by the owner; ADR 0089 amendment of 2026-12-18,
migration `0089`) the extension reads a second portal, Clasificados La Voz
(`lavoz-clasificados`, first by owner-direct share). Its detail page carries the
listing in the Next.js RSC payload (`self.__next_f.push`, read through the
adapter's `embeddedStateScripts`), but its search page builds results in the
browser from `fetch('/api/search')`: `fetch-capture-1.0.0` is a `world: "MAIN"`
content script, only on the paths `PORTAL_FETCH_CAPTURES` declares, that wraps
the page's `fetch`, keeps a `clone()` of those responses and hands them to the
content script by `postMessage` (`PortalDocument.fetched`, `readyWhen` waits up
to 10 s) — never a request of its own. `lavoz-next-1.0.0` maps `casa`,
`departamento`, `terreno`, `local`, `cochera` and `oficina` by the URL segment; «Superficie Total» is the lot
of a house and, with no covered area published, an apartment's covered area
(owner); a `Particular` is `owner_direct` and its name never travels; the id
is not sent as `portalSequence` (no newest-first order) and the detail's
`created_at` is `publishedAt`. The sweep starts with the owner-direct searches, then each subrubro, rentals, and retail, parking and offices. A finished listing (`is_publish: false`) is a `portal_finished` removal and Next's `notFound()` a `portal_not_found` one, by the listing's own URL: the detail ignores the URL's type and slug.
`listing-corpus-reducer-1.1.0` adds La Voz and reduces Remax byte for byte.
A shared pin no longer places a listing (`declared-barrio-1.0.0`, ADR 0089
amendment of 2026-12-19, migration `0090`): 29 La Voz listings carried Google's
«Córdoba» geocode and all read Centro. A `portal_pin_shared` or
`neighborhood_only` reading takes the barrio the listing declares when it names
exactly one of the municipal layer (`barrioBasis: "declared"`, no point, no
zone); otherwise it stays as it was. `sale-object-1.1.0` proposes
`other_locality` from a declared list of province localities read in the
**title** only (not after «camino a», «ruta», «a N minutos de»…), confirmed by
the owner like any proposal.

Since `F15-14` (done 2026-12-21; ADR 0089 amendment of 2026-12-21, no migration) every real-estate view
shows one icon per portal where the house is **still active** (`PortalMarks`,
`unitPortalsOf`), and the sheet one link per portal. A listing key already names
its portal, so `portals` is stored only when it says more; `shownPortals` reads
both. Icons live in `public/portals/`, never loaded from the portal; adding a
portal means adding its icon to `portal-marks.tsx`. The queue after it, from the
owner's 2026-12-21 proposal: `F15-15` MCP find and audit, `F15-16` clean rents,
`F15-17` bedrooms, `F15-18` wording. The engine does what applies to every house;
what is particular to one is an agent's job over the MCP, so there is no
per-house simulator.

Since `F15-15` (done 2026-12-21, first `real-estate-evaluation-1.7.0` run seen in
Production; ADR 0089 amendment of 2026-12-21, migration `0091`) the assistant finds
a home by address or listing link and can redo its math. `property-search-1.0.0`
matches street and number («al 2500», «N° 2.500»; the same block scores lower
because Remax rounds, another number never matches) and reduces a link to its
canonical URL (`findByUrl`) or La Voz id, never opening it; a duplicate listing
resolves to its home (`aliases`). The run publishes per home `unit-evidence-1.0.0`
—links, expenses, price history, sale and rent model samples, FX, and
`deal-ledger-1.0.0`: every factor and amount of each business, base and strict—
in `re_unit_evaluations.evidence_brotli`, outside the content hash and read only by
`get_record` `full`/`evidence` and by `property_comparables` (`subject eq`
required; groups `direct`, `local`, `model`, `rental_local`, `rental_model`, never
the home itself). An older run answers `evidence_not_published`. The guide
`property:math` holds the formulas, which `deal-ledger.test.ts` recomputes. There is
no per-home simulator (owner).

Since `F15-16` (done 2026-12-21; the extension's `rentalTerms` still to be seen in a
sweep; ADR 0089 amendment of 2026-12-21, migration `0092`) a home's rent comes
only from listings that can be a monthly rent. `rental-terms-1.0.0` reads
`temporary`, `furnished` or `unfurnished` in the browser from title and description
(«cocina amoblada» does not count), sent as `rentalTerms` only on a rental, outside
the facts and the hash (`re_listings.rental_terms`); an older listing is read from
its URL, and silence is `unknown`, which stays in the model. `listing-valuation-1.3.0`
keeps furnished homes apart (`rentals.furnished`), drops temporary ones and names an
impossible price or area (`implausible_rent`, `implausible_area`,
`MONTHLY_RENT_BOUNDS`). The MCP shows group `rental_furnished`, `rentalKind` and
`rentModel.leftOut`. Measured: median error 17.3 → 14.6 %. Apply `0092` and deploy
before reloading the extension.

Since `F15-17` (in progress until the first `real-estate-evaluation-1.9.0` run in
Production, ADR 0089 amendment of 2026-12-21, no migration) `zone-pairs-1.0.0` sits
next to a home's p50: the median USD/m² of homes for sale with the same type and
bedrooms, ±20 % surface, in its barrio and the ones touching it (five at least). From
25 % apart it is a notice, never a correction: pairs err more than the model. The
list marks only a passing or almost home whose business sells it (flip, expand) and
whose pairs ask less. The MCP carries `pairsUsd`, `pairsCount`, `pairsGapPct`,
`pairsNotice` and `isPair`; its `direct` group is another rule. Bedrooms were
measured as a model feature and left out (owner): only apartments improved (19.1 →
18.7 %), moving the bias to three-bedroom ones. `AvmUnit.bedrooms` is for pairs only.

Since `F15-19` (done 2026-12-22, ADR 0089 amendment of that day, migration
`0093`) a parking case whose **only** gap is its
demand (`F15-07`) stays `unavailable` but carries `assumed`, the whole
calculation (`assumedParking`): the sheet shows it last as «Supuesto», without a
verdict, and nothing else reads it —best use, theses, alerts, evaluation and
hashes do not move—. `re_portfolio` has a third kind, `scope`
(`listing-portfolio-1.2.0`, `owner-remodel-scope-1.0.0`): the works the owner
chooses without a visit, or `null` for automatic; the latest choice on any
listing of the **unit** wins (`unitRemodelScope`), it beats the visit's rule and
never puts the listing in the portfolio. The sheet shows flip under the three
scopes at once (`scopeOutcomes`).

Since `F15-07` (done 2026-12-23, ADR 0089 amendment of 2026-12-22, migration `0094`) a parking lot needs
people nearby, not parking spaces for sale: `parking-demand-1.0.0` asks for 300 units
in three or more apartment buildings within 300 m. The buildings are a third location
layer (`idecor.edificios-ph`, one IDECOR request every 30 days: horizontal-property
parcels with at least eight accounts and at most 100 m² of land each), stored one row
per 0.01° cell. Fewer is `low_parking_demand`; no layer, no point or a shared pin is
`parking_demand_unknown`, never zero. Demand gates the case and is shown, but the list
still sorts by margin. `no_parking_market` remains only for renting out a single
parking space. OpenStreetMap and leasing the lot were measured and left out. `F15-06`
(parcel potential) is `deferred` by the owner with its measurement. In Production: 51
lots with a case; the parking case closes on 6 against 12, and 3 of those read `passes`
(the rest go to review). A new evaluation version evaluates on open without waiting for
locations, so a slice that adds a location layer downloads it (`inmuebles:locate
--apply` on Neon) after its migration and before the deploy.

Since `F15-20` (in progress until a real sweep counts them, ADR 0089 amendment of
2026-12-22, no migration) La Voz is also swept for parking and retail rentals.
Every daily search spends its first page out of the 13 listing pages, so thirteen
searches would have left no rotation: `listing-sweep-1.5.0` adds the adapter's
`turnSearches`, slow searches that share two pages a day, each moving to its next
page, derived from the date with no stored cursor. Add a slow search there, never
to `defaultSearches`.

Since `F15-18` (done 2026-12-23, no migration) the margin reads «Hasta +12 %» / «Bajar 8 %»
(`marginHeadline`, in the domain, shared by every view and Telegram); never write
«Margen», which reads as profit. `deal-figures.ts` takes capital, term and profit
—or net rent— from `deal-ledger-1.0.0` in the **strict** scenario, the one that
decides the verdict, and each best-use option carries them. Holding costs stay out.

Since `F15-21` (done 2026-12-28, ADR 0089 amendment, no migration) the list shows what
changed. `opportunity-ranking-1.9.0` reads three marks over seven days (`recentMarks`):
started passing, price cut, and **appeared** (first seen by the sweep; never «nuevo»,
because La Voz publishes no creation order). «Para mirar hoy» (`AttentionList`) is a
passing or almost home with a mark; it changes no verdict or order. The index carries
`ListingTraits` (`real-estate-evaluation-1.12.0`), so all three views filter by portal,
owner-direct, bedrooms, area and several barrios (`barrio` repeats in the URL); a home
that does not publish the datum is left out, never read as zero.

Since `F15-22` (done 2026-12-28, ADR 0089 amendment, no migration) a missing area is not
a contradiction: `listing-quality-1.1.0` splits `area_missing` from
`surfaces_incoherent` (`surfaceState`). A home without area whose detail nobody read is
`detail_pending` («Falta la ficha», its own list with a link to the portal), counted
apart from «A revisar» although its stored verdict stays `review`. `pending-details-1.0.0`
orders them by asking price against the median asked by the same type and bedrooms in the
zone (five at least) —an order to read details in, never a value—, and the sweep
directives take that order after what passes or almost passes, with the reason the loaded
extension accepts.

Since `F15-23` (done 2026-12-28, ADR 0089 amendment, no migration) the map colours the
barrios by what is asked for **the same property** (`barrio-prices-1.0.0`): the segment's
model without barrio or land value, and the median of what is left per barrio, in five
steps of one hue. Houses and land borrow from the touching barrios below three own
listings (name in italics since `F15-26`, never a hatch: most barrios borrow and
stripes read as streets); apartments never borrow, because measured that way they rank at
random (0.05). Land reads IDECOR's appraisal in pesos per m², never dollars. The
evaluation run publishes it inside the compressed index (`barrioPrices`), and
`loadBarrioShapes` simplifies the municipal layer for drawing only
(`geo-simplify-1.0.0`). It is context: it enters no case, verdict, order or alert, and
«more expensive» is never written as safer or better. Since `F15-26` the names
drawn are our layer's (`label-point-1.0.0`), OSM's are dropped, and the basemap takes the
theme's greys. The vendored glyphs have no `≈`: do not put it in a map label.

Since `F15-24` (done 2026-12-28, ADR 0089 amendment, no migration) a house that publishes
its lot and not its covered area —nearly every La Voz house— is valued by the lot
(`lot-valuation-1.0.0`): the band comes from the price per m² of land of every house with a
lot (median error 28.9 % on La Voz cards against 20.8 % by covered m²), and the covered
area is estimated apart (17.2 %), only for the works and USD/m². Such a unit carries
`areaEstimate`, shown as `≈` and «m² estimados»; read its segment with `segmentOf`, never
`segments.get`, and take peers from `measuredUnits`, because an estimated home never
teaches the model nor compares with another. «Falta la ficha» keeps what publishes no area
at all.

Since `F15-25` (done 2026-12-28, ADR 0089 amendment, no migration) each real-estate tab
answers one question: «Hoy» what changed (what the owner follows, «Novedades», theses) and
Oportunidades what there is. «Novedades» reads Oportunidades' own index and `attention`
filter, so both counts match; never add a second list of changes to Oportunidades.
Opening either one records the visit. `recent-price-cuts` was removed.

`F13-25` (subdividing) was measured and `deferred` by the owner (ADR 0089
amendment of 2026-12-07): Ord. 8060's minimum frontage leaves 4 of 767 listings
and 1 passes. No code.

Since `F13-26` (in progress until a week of sweep measures the phrases, ADR
0089 amendment of 2026-12-03, migration `0070`, owner's decisions) a listing
that is not a property sale —a business sold as a house, a plan with
installments left— is **excluded, never deleted**: `re_listing_exclusions`
(`listing-exclusion-1.0.0`) is append-only per listing with two bases, the
owner (`exclude` or `include`: one button, no reason to fill in, owner's
decision) and the rule (`propose` with its reason and phrase, `clear`); the
owner's last decision always wins and a proposal never excludes
on its own. `readListingMarket` drops an excluded listing **before
deduplication**, so it leaves the AVM, comparables, units, ranking, cases,
theses, map, portfolio and sweep directives at once; the location state skips
it too; coverage and ages still count it. It is still captured (the loaded
extension parses the capture response strictly, so no new outcome), and the
sheet shows it with «Es una venta» to undo. Excluding is not discarding: a
discard is «not interested» and stays market. `sale-object-1.0.0` reads
narrow phrases in the browser (adapter `remax-ng-state-1.2.0`) and sends
`saleObject` —reason and phrase code, never the text— outside the facts and
the content hash like `portalSequence`: a detail sends the signal or `null`
(read without a phrase, which clears a proposal), a card only a title hit.
Opportunities and «Hoy» mark a proposal with a link to the sheet
(`unitProposalOf`), where `recordListingExclusion` (a key and a decision)
confirms or dismisses it. Deploy the server and `0070` before reloading the extension.
Measured: Remax's own `fondo_de_comercio` type (3 of 360 cards) was already
left out; no other title says it, so the cases live in descriptions. Remax
cut by IP after 15 listing pages fetched at 4–7 s: never measure in bursts.
`F13-27` (a common best-use basis) and the conditional `F13-28` (a cheap
classifier) follow.

Integration tests need a dedicated disposable database; `tests/integration/setup.ts` throws without `DATABASE_TEST_URL`. Full workflow, rollback procedure, and safe-failure cases: [docs/runbooks/database-migrations.md](docs/runbooks/database-migrations.md).

Node `>=22.11.0 <27`, pnpm `10.33.2` via corepack. Arch Linux dev host — use POSIX shell syntax for env-var examples in docs, matching the `ubuntu-latest` runners CI validates on.

## Architecture

Modular monolith. Dependencies point inward; the domain never imports React, Next.js, Drizzle, or provider SDKs.

```
src/app/                          routes, layout, _components (shell, sidebar)
src/components/ui/                shadcn/Base UI primitives, added only when used
src/modules/<domain>/
  domain/                         pure, testable, framework-free (Zod schemas + logic)
  application/                    ports, repository interfaces, mode selection
  infrastructure/                 fixtures and in-memory test doubles
src/server/
  config/                         server-only environment reads
  db/                             Drizzle schema, pooled runtime client, PG repositories
  egress/                         the only way out to the network (allowlist + SSRF guard)
  persistence/                    composition root per effective mode
  security/                       security headers used by next.config.ts
drizzle/                          versioned SQL + rollback/ pairs
tests/integration/                PostgreSQL-backed tests
```

Server Components call application services directly — no internal HTTP fetch. Pages read persisted snapshots; they never call providers or write during render — a download is triggered by a Server Action and runs as a durable job. Everything touching secrets, the DB, providers, or AI imports `"server-only"` (aliased to a stub in both vitest configs).

### Modes are a security boundary, not a feature flag

`getConfigHealth()` in [src/modules/configuration/domain/config-health.ts](src/modules/configuration/domain/config-health.ts) resolves the **effective** mode from `APP_MODE` × `APP_RUNTIME_ACCESS` × `DATABASE_URL` × Vercel env. Everything downstream keys off that resolved mode, not off the raw env var:

- `personal` → requires `local` (outside Vercel) or `protected` (Vercel Preview) access **plus** a pooled `DATABASE_URL`. The only mode that serves data.
- `locked` → everything else. Serves no data, opens no DB connection, calls no provider. It is a refusal, not a demo: there is no fallback dataset.

Surfaces gate on `servesRealData(health)` and render `RuntimeLockedNotice` otherwise; they never compare the mode by hand. Composition roots build dependencies through `selectPersonalDependency()`, which throws `RuntimeLockedError` rather than substituting a fixture. Cache identities include the mode. Setting a key in `.env.local` does not enable an unimplemented integration.

The mode is resolved **during the request**, never at build time. Surfaces read it only through `getRequestConfigHealth()`, which awaits `connection()` first, and each such route declares `export const instant = false` ([ADR 0005](docs/architecture/adr/0005-request-time-runtime-boundary.md)). Without that, Cache Components prerenders the route and bakes the building machine's mode into the HTML, so the artifact would serve data regardless of the runtime that serves it. Do not add a synchronous way to read the mode.

The in-memory repositories (`in-memory-*`) are **test doubles**, not a runtime mode. No composition root builds them.

`DATABASE_URL` is pooled runtime; `DATABASE_DIRECT_URL` is migration-job only and is never read at runtime.

## Non-negotiable domain rules

Read [docs/data/identity-model.md](docs/data/identity-model.md) and [docs/data/point-in-time-contract.md](docs/data/point-in-time-contract.md) before touching identity, mappings, observations, corporate actions, or historical queries.

- Keep `legal_entity → security → listing → listing_symbol` separate. Depositary programs link a depositary security to an underlying via versioned ratios; they never merge the two instruments. Tickers are time-bound lookup values, never stable foreign keys.
- Every historical read declares effective time, knowledge cutoff, revision policy, and corporate-action adjustment basis. Preserve `available_at`, `recorded_at`, vintages, restatements, and lineage. A later filing must never leak into an earlier `as_known` result — see the temporal columns and check constraints on `dataset_snapshots` in [src/server/db/schema.ts](src/server/db/schema.ts).
- A classification —sector, archetype, industry— is an assertion with taxonomy, version and validity in `classification_assignments`, never a column on an entity, and a taxonomy is named for what it is rather than for what it reproduces. A subject has at most one open assertion per taxonomy; a subject with none is `null` with a reason, never a default bucket.
- Missing values stay `null`. Never coerce a missing financial value to zero.
- Financial formulas are pure, deterministic, versioned, and require unit tests plus edge cases for null, zero, negative, currency mismatch, and non-finite results.
- Zod schemas are the runtime source of truth at boundaries; DB check constraints mirror the schema invariants (e.g. manifest present iff `manifest_status = 'stored'`).

Before adding a Route Handler, Server Action, provider, export, job, or AI capability, read [docs/security/threat-model.md](docs/security/threat-model.md) and close the `TM-*` controls assigned to that surface.

Network egress has exactly one door: `getEgressClient()` in [src/server/egress/](src/server/egress/). It takes a `sourceId` plus a URL that must match that source's allowlisted host **and** path prefix — there is no function that accepts a bare URL, and adding one reopens `TM-08` ([ADR 0009](docs/architecture/adr/0009-egress-boundary.md)). Credentials never travel through a caller: the allowlist names the variable and the door adds the header ([ADR 0033](docs/architecture/adr/0033-ai-layer-industry-resolution.md)). Being on the egress allowlist grants reachability, never the right to ingest: the source registry's rights gate is a separate control. Do not import `node:https`, `fetch`, or an HTTP SDK anywhere else.

That door is metered. `getEgressClient` is ESLint-restricted to `src/server/egress/`; every other caller takes `getSourceEgressFetch`, which pairs the per-run pacing with the daily budget and the kill switch ([ADR 0020](docs/architecture/adr/0020-source-daily-budget-kill-switch.md)). Three controls, none implying another: the allowlist answers "where may a socket open?", the rights gate "do we have a right to this data?", and the budget "is there quota left today?". A source missing from `SOURCE_DAILY_REQUEST_BUDGETS` makes no calls at all.

Scope guardrails: no application auth, accounts, roles, multi-tenancy, or BYOK. Real providers run only in personal mode. Never put secrets in `NEXT_PUBLIC_*`, and never commit captured payloads or credentials to this public repository. The one exception is a **frozen corpus** under [ADR 0023](docs/architecture/adr/0023-frozen-sec-extracts-rights.md): a chosen, reduced, manifested extract of a source whose rights say `allowed` — today only `sec-edgar`. All four properties must hold; a personal run's payload has none of them and stays out.

## Working rhythm

Work one authorized slice at a time. [docs/finance-portal-masterplan/06_PHASED_ROADMAP.md](docs/finance-portal-masterplan/06_PHASED_ROADMAP.md) authorizes the phase; [docs/backlog/README.md](docs/backlog/README.md) decides which issue is next, with acceptance criteria and `TM-*`/`UI-*` traceability. Only one issue may be `in_progress`. An issue is `done` only when its acceptance criteria and evidence are recorded.

Closing a slice means updating the backlog tracker **and** appending a row to the roadmap session log (date, phase/slice, result, status, evidence, next slice/blocker) in the same delivery. New structural dependencies or providers need an ADR in [docs/architecture/adr/](docs/architecture/adr/) first.

Git follows one branch per major section: a backlog issue or a cross-cutting docs or tooling change, named `<type>/<issue>-<summary>` (`feat/f2-05-history-window`). `main` changes only through a pull request. The PR merges with a merge commit once CI is green, and the branch is then deleted on the remote and locally. Details in `AGENTS.md` → Commits & Pull Requests.

## UI work

Any task that creates or materially changes a page, component, dashboard, chart, table, empty state, theme, or responsive layout must invoke the `impeccable` skill before editing UI code, plus `financial-visualization-review` for charts, metric tables, screeners, and sensitivities.

Both skills are vendored once under `.agents/skills/` (Codex convention) and registered with Claude Code through pointer skills in [.claude/skills/](.claude/skills/). Invoke them by name; the pointer forwards to the vendored copy. **Resolve `<skill-base-dir>` and every relative reference path against `.agents/skills/<skill>/`** — `${CLAUDE_SKILL_DIR}` expands to the pointer directory and will not find the skill's references or scripts.

Only the read-only `context.mjs` and `detect.mjs` scripts are approved. Impeccable hooks, live editing, concept network calls, image generation, and self-update are disabled in [.impeccable/config.json](.impeccable/config.json) and require explicit user request plus review before running. Updating a vendored skill means updating its pin, its pointer, and its row in [docs/agent/skills-inventory.md](docs/agent/skills-inventory.md) in the same change.

Approved visual decisions live in [DESIGN.md](DESIGN.md) (tokens, typography) with per-surface briefs in `.impeccable/surfaces/`. shadcn is configured for Base UI + CSS variables ([components.json](components.json)); Recharts is the chart engine and ECharts is a measured escape hatch — do not add a second chart library without evidence. Read [docs/design/interface-foundations.md](docs/design/interface-foundations.md) before expanding the visual system; the home page is evidence, not a universal layout.

Color comes only from the theme. State colors are tokens in `src/app/globals.css` —`positive`, `negative`, `warning`, `info`, each with text, `-surface`, `-border` and `-fill` (`text-warning`, `bg-positive-fill/20`)—; neutral states use `muted`. `src/app/theme-tokens.test.ts` measures every text token at 4.5:1 and every fill at 3:1 against every ground in both themes (`accent` included: a selected cell) and fails on any Tailwind hue class (`text-amber-700`) in `src/`. The E2E gate also selects an early close and a holiday on `/calendario`, so axe does not depend on what today is.

Avoid generic AI-interface defaults (decorative gradients, gratuitous glass blur, interchangeable rounded cards, icon tiles above every heading, timid typography). Favor financial-product hierarchy, legible numeric density, and visible provenance.

## Conventions

Two-space indent, `camelCase` values, `PascalCase` types/components, kebab-case files and module directories. Tests are colocated as `*.test.ts` next to the unit under test in `src/`; integration tests live in `tests/integration/`. Import via the `@/*` alias. Commits use short imperative subjects with a scope, e.g. `docs(architecture): clarify provider boundary`.
