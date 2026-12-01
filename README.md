# Data Center Town

**Live site:** https://titanicsteak.github.io/316-project/
*(goes live once a repo admin sets Settings → Pages → Source → GitHub Actions; see [Deploy](#deploy))*

CSC316 group project, Milestone 7 (Prototype V1).
**Team:** Owen Lo, Evan White, Kaiyang Chang, Iftekhar Khaled.

Where data centres are being built fastest in the US, and who ends up owning
the place. A start screen with the first chart on it, then a hundred-year jump
into the company town that got built, where the second chart hangs on a
billboard you read and operate in the world.

```
screen 1   D3        "Where in the US are data centers being built the fastest?"
   |                  choropleth of growth + site dots sized by megawatts
   |         [ Let's go 100 years into the future ]
   v
screen 2   three.js   a company town, a hundred years on
                      two boards side by side: a welcome sign, and
           D3         "Which companies have the most data centers?"
                      read and operated ON the board, in the world
```

---

## Screenshot tour

### 1. The start screen

The question, the map, and a button. Hover a state to read it, click to lock
the selection and filter the sites to it, drag the megawatt floor to walk down
the long tail, or switch what the shading encodes.

![The start screen: a US choropleth of data centre growth, a controls panel and a ranked list of the fastest-growing states](docs/img/start-screen.png)

### 2. Selecting a state

Clicking a state is a filter, not a highlight: the dots recompute and the
caption recounts, so the chart never claims to be showing more than it is.

![Georgia selected, with the rest of the map dimmed and the site dots filtered to that state](docs/img/map-selected.png)

### 3. Re-encoding to planned megawatts

The same map, shaded by planned capacity instead of growth. This is the
finding: the fastest-growing states are *not* the states taking the most
power. Georgia is the only one high on both.

![The map shaded by planned megawatts, with Texas and Virginia darkest](docs/img/map-megawatts.png)

### 4. A hundred years later

Press the button and the sky warms from near-black to dust orange while the
year counter runs 2026 to 2126. You land at the edge of a company town named
after whoever won the second chart.

![2051, the green campus: a welcome sign and the road to the billboard, with the time rail and the era strip pinned across the top](docs/img/town.png)

The rail across the top is on every screen and never scrolls away, so the year
is never something you have to go and look for. The strip under it is the
town's own roadside numbers — population, the price of water, the August high
— and they are **invented**. Only the billboards carry data, and they are
styled apart from each other for exactly that reason.

### 4b. The 2051 board — the projection

![The 2051 community notice board carrying a dashed line chart of projected electricity consumption, with a units toggle reading TWh or Homes](docs/img/board-2051-energy.png)

Switch **Measured in** to *Homes* and the whole chart restates itself in
millions of American households. Turn on **+ Losses** and a band opens above
the line: the energy burned at the power station to deliver it, which is
roughly as much again.

### 4c. The 2076 board — what it leaves behind

![The 2076 board, a stacked bar of Google data centre waste by year, under a plank reading ZERO-WASTE LEADERSHIP](docs/img/board-2076-waste.png)

The plank over the board says **ZERO-WASTE LEADERSHIP · TWELVE YEARS RUNNING**.
The chart under it shows the waste more than doubling. Switch **Measured in**
to *Share* and the diversion rate looks flat and healthy — 83, 83, 82, 85, 84 —
which is the whole argument: a steady rate on a growing base.

### 4d. Back at the start

![The closing screen: a hexagon cartogram of planned megawatts by state beside two panels, one saying the future was invented and one saying what is still undecided](docs/img/closing-screen.png)

Reading the last board opens the way out of the story. It puts the reader back
in 2026, says plainly that the hundred years were a guess, and carries the one
genuinely hopeful number in the dataset: **93% of the capacity is filed but not
built**. One hexagon per state, all the same size, because the decisions it is
about happen one jurisdiction at a time. Clicking a hexagon filters the map at
the top of the page, and vice versa.

### 5. The billboard is the chart

Not a picture of one, and not a door to an overlay. Hover a bar out in the
world and the others dim out in the world. The buttons painted on the board
are real buttons.

![Standing in front of the billboard with Equinix hovered and the rest of the ranking dimmed](docs/img/billboard.png)

### 6. The original sketch, kept for the comparison

Switching to bubbles is the argument for bars: Equinix at 711 and Lumen at 674
are nearly indistinguishable as area.

![The same data as a bubble chart on the billboard](docs/img/billboard-bubbles.png)

---

## Setup

**Requirements:** Python 3.8+ for the pipeline and the dev server
(`pandas` and `openpyxl` only for the data scripts), plus `git` and `curl`.
No Node, no npm, no build step.

**Libraries used.** All front-end libraries are vendored into `web/vendor/`,
so the site needs no network at run time:

| library | version | used for |
|---|---|---|
| [D3](https://d3js.org) | 7.9.2 | every chart: scales, axes, the choropleth, the hex cartogram, the billboard SVGs |
| [topojson-client](https://github.com/topojson/topojson-client) | 3.1.0 | decoding the `us-atlas` state boundaries |
| [three.js](https://threejs.org) | r160 | the walkable 3D town and the raycast that lets you operate the billboard charts |
| [pandas](https://pandas.pydata.org) | any recent | data cleaning (`scripts/02`–`04`, `06`) |
| [openpyxl](https://openpyxl.readthedocs.io) | any recent | reading the EIA spreadsheet (`scripts/05`) |

**On Windows:** `make` is usually not installed and `python3` may open the
Microsoft Store. Use `cd web` then `python -m http.server 8316`, and run the
scripts with `python` in place of `python3`.

### Just run the site

`data/processed/` and `web/data/` are committed, so this is enough:

```bash
git clone https://github.com/titanicsteak/316-project
cd 316-project
make serve                      # http://localhost:8316
```

A server is required. The charts `fetch` their CSVs, and `file://` blocks
that, so opening `web/index.html` directly will give you an empty page.

Without `make`:

```bash
cd web && python3 -m http.server 8316
```

### Rebuild the data from source

```bash
pip install pandas openpyxl     # only needed for this part
bash scripts/01_fetch_raw.sh    # downloads every raw source (needs network)
make data                       # cleans, reshapes, and copies into web/data/
```

`make data` ends with `make publish`, which is the only thing that writes into
`web/data/`. Each stage prints its own counts, and
`data/processed/cleaning_log.json` records every row dropped and why.

### Deploy

Pushing to `main` publishes `web/` to GitHub Pages through
`.github/workflows/pages.yml`.

One-time setup, which a repo **admin** has to do once:
**Settings → Pages → Source → GitHub Actions**. Until that is set, the deploy
job fails at `configure-pages` with *Get Pages site failed*. Re-run the
workflow afterwards and the site goes up at the link at the top of this file.

---

## How to read it

1. Hover states on the map; click one to lock it
2. Drag the megawatt slider to about 1000 to watch the long tail drop away
3. Switch **Shade states by** to *Planned megawatts* — the story changes
4. Tick *Include states with a tiny 2022 base* to let the hatched states in
5. **Let's go 25 years into the future** — or jump straight to any year from
   the rail across the top, which always shows which year you are standing in
6. `W` `A` `S` `D` to walk, `Shift` to run, drag to look
7. Walk up to the board at the end of the road and hover it
8. **2051:** switch the projection from *TWh* to *Homes*, then turn on
   *+ Losses* to see the half of the energy that never reaches the building
9. **2076:** read the plank over the board, then the chart under it. Switch
   **Measured in** to *Share* and watch the problem appear to go away
10. **2126:** click **As filed** on the board and watch Digital Realty fall from first to fifth
11. Take the way out, and pick a state on the cartogram — the map at the top of
    the page has moved with you

---

## Layout

| path | what |
|---|---|
| `scripts/` | the data pipeline, six stages, re-runnable |
| `data/raw/` | sources exactly as downloaded, never edited |
| `data/processed/` | the tidy tables the charts load |
| `data/README.md` | sources, every cleaning decision, the output schemas |
| `web/` | the site |
| `web/README.md` | design decisions against the course critique checklist |
| `docs/img/` | the screenshots above |
| `docs/additional-visualization-drafts.md` | three designed-but-unbuilt visualisations, with mockups |

---

## The four built visualisations

**Viz 1 · "Where in the US are data centers being built the fastest?"**

State choropleth of growth in computing-infrastructure establishments against
the national trend, with 1,376 planned and operating sites drawn at their real
coordinates and sized by capacity. **235,357 MW** of planned capacity against
**16,364 MW** operating today.

The finding: the fastest-growing states are not the states taking the most
power. Maryland, Oklahoma and Idaho are adding businesses fastest; the
megawatts are going to Texas and Virginia, which were already the biggest.
Georgia is the only state near the top of both lists.

**Viz 2 · "Which companies have the most data centers?"**

24,174 facilities resolved from 4,079 raw operator spellings down to 3,999
operators, with a full merge audit trail.

The finding: on the raw names Equinix leads with 705, Amazon AWS is second with
539, and Digital Realty, filed under several names, is only fifth. Once
duplicate spellings merge (`Amazon` + `Amazon AWS`) and acquired brands roll
into their parents (`CenturyLink` → Lumen, `Interxion` → Digital Realty),
Digital Realty goes from fifth to first, Amazon drops from second to fourth,
and three colocation landlords nobody has heard of come out ahead of the cloud
brands.

| | raw spellings | resolved |
|---|---|---|
| 1 | Equinix 705 | **Digital Realty 759** |
| 2 | Amazon AWS 539 | Equinix 711 |
| 3 | Lumen 444 | Lumen 674 |
| 4 | Zenlayer 392 | Amazon AWS 603 |
| 5 | Digital Realty Trust 330 | Zenlayer 392 |

**Viz 3 · "Projected electricity consumption by data centres"** — the 2051 board

EIA's Annual Energy Outlook 2026, Table 5, the `Data Center Servers` end use.
**105 TWh in 2025 to 446 TWh by 2050**, 4.3 times as much. A second series adds
what is burned at the power station to deliver it, which takes 2050 to
**808 TWh** — the chart's point is that plotting only the delivered line hides
about 45% of what the sector costs. The units toggle restates the whole chart
in millions of American homes (10 million today, 42 million by 2050), because
nobody can picture a terawatt hour.

EIA does not model standalone data centres as their own building type, so this
is the commercial-sector server load including on-premise server rooms. That
caveat is printed on the board, not buried here.

**Viz 4 · "How much solid waste does a data centre fleet leave behind?"** — the 2076 board

Google's data centres, 2020 to 2024, stacked into the part diverted from
landfill and the part disposed of. Total waste **21,700 → 46,500 tonnes**; the
part that still went to landfill or an incinerator **doubled, 3,700 → 7,400**.

The finding is in the toggle. In *Share* the chart is five identical bars and
the diversion rate barely moves — 83, 83, 82, 85, 84 — and the fleet looks like
it has the problem under control. In *Tonnes* the same five years double the
pile. Neither view is wrong; the rate is just the wrong denominator for the
question "how much waste", and putting the two a click apart is the most honest
way we found to say so.

Google is not the industry. It is the one hyperscaler that publishes an audited
split like this, which is why the title names it and the caption says it twice.

**Viz 5 · "Most of it is still a drawing"** — the closing screen

A hexagon cartogram of planned capacity: one equal hexagon per state, shaded
by planned megawatts on a square-rooted domain. Equal area is the argument —
the subject is rezonings, hearings and rate cases, and those happen one
jurisdiction at a time whatever a state's acreage.

Hex positions are derived rather than hand-typed: each state's real centroid
is projected with the same `albersUsa` the start screen uses and assigned the
free cell closest to it, so the arrangement follows the geography and cannot
quietly be wrong in a way nobody checks.

**This is the linked view.** It shares `selectedState` with the start screen's
choropleth in both directions.

---

## Two things the data forced

**The raw source is two datasets stuck together.** 24,258 global directory
records with city-level coordinates and no dates, plus 1,499 US pipeline
records with real coordinates, build status and capacity in MW. 115 facilities
appear in both. They stay in separate files and each chart uses the one that
fits its question.

**"Fastest" needed a rate, and NAICS 518 changed definition in 2022.** A map of
where data centres *are* cannot answer "fastest", so growth comes from BLS QCEW
establishment counts. But NAICS 518 was redefined in the 2022 NAICS revision,
and the national count jumps 27% in that single year from reclassification
alone. The growth window therefore starts at **Q1 2022**, the first year on the
current definition. Using 2021 would have put Maryland at +234% growth, most of
it an accounting change.

Full detail in [`data/README.md`](data/README.md).

---

## Sources

- [ringmast4r/Global-Data-Center-Map](https://github.com/ringmast4r/Global-Data-Center-Map), scraped from [datacentermap.com](https://www.datacentermap.com/datacenters/)
- [BLS QCEW](https://data.bls.gov/cew/apps/data_views/data_views.htm), NAICS 518
- [Our World in Data / IEA](https://ourworldindata.org/grapher/data-centers-share-electricity-demand)
- [us-atlas](https://github.com/topojson/us-atlas) for the state boundaries
