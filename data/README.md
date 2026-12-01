# Data pipeline

Everything in `data/processed/` is generated. Nothing is edited by hand.

```bash
bash scripts/01_fetch_raw.sh       # download raw sources into data/raw/
python3 scripts/02_clean_facilities.py
python3 scripts/03_companies.py    # -> Viz 2
python3 scripts/04_us_growth.py    # -> Viz 1, Viz 5
python3 scripts/05_energy_projection.py  # -> Viz 3
python3 scripts/06_waste.py        # -> Viz 4
```

or `make data` from the repo root.

---

## Sources

| # | Source | What it gives us | Licence / access |
|---|---|---|---|
| 1 | [ringmast4r/Global-Data-Center-Map](https://github.com/ringmast4r/Global-Data-Center-Map) — scraped from [datacentermap.com](https://www.datacentermap.com/datacenters/) | 25,757 facility records: name, operator, city, country, coordinates. A US subset also carries build status and capacity in MW. | Public GitHub repo, commit pinned in `data/raw/gdcm_commit.txt` |
| 2 | [BLS QCEW](https://data.bls.gov/cew/apps/data_views/data_views.htm), NAICS 518 | Establishment and employment counts per US state, Q1 2021–2025. The only public per-state series with a real time dimension. | US public domain |
| 3 | [Our World in Data / IEA](https://ourworldindata.org/grapher/data-centers-share-electricity-demand) | Data centre share of electricity demand by region, 2020–2025. Narrative context. | CC BY |
| 4 | [us-atlas](https://github.com/topojson/us-atlas) `states-10m` | US state boundaries for the choropleth. | ISC |
| 5 | [EIA Annual Energy Outlook 2026](https://www.eia.gov/outlooks/aeo/tables_ref.php), Table 5 | Projected US data centre server electricity use, 2025-2050, delivered and total (with generation losses). Viz 3. | US public domain |
| 6 | Google 2025 Environmental Report, waste table p.109 (URL in `google_dc_waste_meta.json`) | Google data centre waste, diverted vs disposed, 2020-2024. Viz 4. | Published report, quoted figures |

---

## The two decisions that shaped the cleaning

### 1. The raw file is two datasets, not one

The 25,757 records split cleanly:

- **24,258 directory records** — a global colocation directory. Operator, city,
  country, city-level coordinates. No dates, no capacity.
- **1,499 pipeline records** — US only, but with *true* lat/lon, capacity in MW,
  and a build status (Planned / Operating / Canceled).

115 facilities appear in both. Merging them would double-count, so they stay in
separate files and each chart uses the one that fits its question.

### 2. "Fastest" needs a rate, and NAICS 518 changed definition in 2022

A map of where data centres *are* answers "where", not "fastest". The growth
rate comes from QCEW establishment counts instead.

The catch: NAICS 518 was **redefined in the 2022 NAICS revision** — renamed to
"Computing Infrastructure Providers, Data Processing, Web Hosting and Related
Services" and expanded to absorb part of 519130. The national establishment
count jumps **34,103 → 43,389 (+27%) in that single year**, which is mostly
reclassification rather than construction.

So the growth window is **Q1 2022 → Q1 2025**, both on the current definition.
2021 is kept in the output as its own column, never inside a growth figure.

Two further guards in `us_state_growth.csv`:

- `growth_vs_national` — each state's growth minus the national 26.7%, so the
  chart can say "faster than the country as a whole" rather than implying the
  raw percentage is a count of new data centres.
- `small_base` — true when a state had under 150 establishments in 2022. Those
  states swing wildly on a handful of openings. Flagged, not dropped, so the
  chart can grey them out instead of letting them top the ranking.

**Stated on the chart:** NAICS 518 is broader than data centres. It includes web
hosting and data processing firms. It is a proxy for the sector's footprint, not
a data centre census.

---

## Outputs

### `facilities_global.csv` — 24,174 rows
Cleaned global directory. One row per facility.

| column | type | notes |
|---|---|---|
| `name` | text | facility name |
| `company_raw` | text | operator exactly as the source spells it |
| `company` | text | canonical operator (see below); blank when unknown |
| `company_known` | bool | false for 99 rows with no usable operator |
| `city`, `state`, `country` | text | `state` is a USPS code, US only |
| `lat`, `lon` | float | **city centroid, not the building.** Every facility in a city shares one point. Fine for country totals, not for a site map. |
| `country_known` | bool | false for 8,243 rows — they still count toward an operator's global total, but anything sliced by geography must filter on this first |

84 duplicate rows were dropped, keyed on (name, operator, city). Name alone is
not unique: "Data Center 1" belongs to several different operators.

### `us_pipeline.csv` / `us_pipeline_sites.csv` — 1,376 rows
US build pipeline. 784 Planned, 592 Operating. 9 Canceled, 104 without a
location and 10 duplicates were dropped. 778 rows carry `capacity_mw`
(`capacity_known` flags the rest). **235,357 MW planned** against 16,364 MW
operating. `us_pipeline_sites.csv` holds the same rows sorted by capacity,
without `capacity_known`. It is the file the site loads for the map dots.

| column | type | notes |
|---|---|---|
| `name` | text | site or campus name, phase included where the source splits phases |
| `company` | text | canonical developer / operator (same rules as `facilities_global.csv`) |
| `state` | text | USPS code |
| `state_name` | text | full state name |
| `status` | text | `Planned` or `Operating` (Canceled rows are dropped) |
| `capacity_mw` | float | planned or operating capacity in megawatts; blank when unknown |
| `lat`, `lon` | float | **real site coordinates**, unlike the directory file |
| `capacity_known` | bool | `us_pipeline.csv` only; false when `capacity_mw` is blank |

### `us_state_growth.csv` — 52 rows
Choropleth (Viz 1) and cartogram (Viz 5) input. One row per state plus DC and
Puerto Rico. See the two guards above.

| column | type | notes |
|---|---|---|
| `state`, `state_name` | text | USPS code and full name |
| `fips` | text | 2-digit state FIPS code, the join key to `us-states-10m.json` |
| `estabs_2021` … `estabs_2025` | int | QCEW NAICS 518 establishment count, Q1 of each year. 2021 is on the old NAICS definition |
| `estab_change` | int | `estabs_2025 − estabs_2022` |
| `estab_growth_pct` | float | % change in establishments, Q1 2022 → Q1 2025 |
| `growth_vs_national` | float | `estab_growth_pct` minus the national 26.7%, in percentage points |
| `small_base` | bool | true when the state had under 150 establishments in 2022; hatched on the map |
| `emp_2022`, `emp_2025` | float | QCEW NAICS 518 employment, Q1 |
| `emp_growth_pct` | float | % change in employment, 2022 → 2025 |
| `sites_planned`, `sites_operating` | float | count of pipeline sites in the state, by status (from `us_pipeline.csv`) |
| `mw_planned`, `mw_operating` | float | summed `capacity_mw` by status; 0 where none is known |
| `directory_facilities` | float | facilities in the state in the global directory (`facilities_global.csv`) |

### `companies.csv` / `companies_top25.csv` — 3,999 operators
Viz 2 input (the 2126 billboard). `companies_top25.csv` is the first 25 rows.

| column | type | notes |
|---|---|---|
| `company` | text | canonical operator name after the merges below |
| `facilities` | int | facilities listed under that operator in the global directory |
| `countries` | int | distinct countries those facilities are in (known countries only) |
| `us_facilities` | int | of `facilities`, how many are in the United States |
| `share_of_directory_pct` | float | `facilities` as a % of directory rows with a known operator (24,075) |
| `rank` | int | rank by `facilities`, 1 = most |

### `companies_merge_audit.csv`
**The evidence for the cleaning.** One row per (canonical name, raw spelling)
for every operator in the top 25 whose name was combined.

| column | type | notes |
|---|---|---|
| `company` | text | canonical name the row was merged into |
| `company_raw` | text | spelling exactly as it appears in the source |
| `facilities` | int | facilities filed under that raw spelling |

Two kinds of merge:

- *Brand aliases* — the same company filed under several labels.
  `Amazon AWS` (539) + `Amazon` (64); `Microsoft` (192) + `Microsoft Azure` (92);
  `CyrusOne` (137) + `CyrusOne Data Centers` (88); `Meta` + `Meta, Inc.` +
  `Facebook`; `Cogent Communications` under three punctuations.
- *Acquisitions* — the acquired brand still appears under its old name.
  `CenturyLink` → `Lumen` (rebranded 2020), `Interxion` → `Digital Realty`
  (acquired 2020), `Infomart` → `Equinix`.

Every rule is listed explicitly in `scripts/lib_clean.py`. No fuzzy matching.

**This changes the answer.** On the raw names Equinix leads with 705, Amazon
AWS is second with 539 and Digital Realty Trust is fifth with 330. After
cleaning the top four are Digital Realty (759), Equinix (711), Lumen (674),
Amazon AWS (603) — Digital Realty goes from fifth to first, Amazon drops from
second to fourth, and three colocation
landlords nobody has heard of come out ahead of the cloud brands. The chart has
to say which version it is showing.

### `dc_energy_projection.csv` — 26 rows (2025–2050)
Viz 3 input (the 2051 board). EIA AEO 2026, series "Data Center Servers".
Conversions: 1 quad Btu = 293.071 TWh; one US home = 10,500 kWh a year.

| column | type | notes |
|---|---|---|
| `year` | int | projection year |
| `delivered_quad_btu` | float | electricity delivered to data centre servers, quadrillion Btu, as EIA publishes it |
| `total_quad_btu` | float | delivered plus the electricity-related losses at the power plant, quad Btu |
| `delivered_twh` | float | `delivered_quad_btu` in terawatt-hours |
| `total_twh` | float | `total_quad_btu` in terawatt-hours |
| `losses_twh` | float | `total_twh − delivered_twh`; drawn as the *+ Losses* band |
| `delivered_homes_millions` | float | `delivered_twh` restated as millions of US homes' annual use |
| `total_homes_millions` | float | `total_twh` restated as millions of homes |

### `google_dc_waste.csv` — 5 rows (2020–2024)
Viz 4 input (the 2076 board). Google-owned and -operated data centres only.

| column | type | notes |
|---|---|---|
| `year` | int | reporting year |
| `diverted_t` | int | waste diverted from landfill (reused, recycled, composted), metric tons |
| `disposed_t` | int | waste sent to landfill or incineration, metric tons |
| `total_t` | int | `diverted_t + disposed_t` |
| `diversion_rate_pct` | int | diversion rate as Google reports it, % |

### `us_national_518.csv` — 5 rows
National QCEW NAICS 518 totals, the baseline for `growth_vs_national`.

| column | type | notes |
|---|---|---|
| `year` | int | Q1 of this year |
| `estabs` | int | US establishments |
| `emp` | int | US employment |
| `naics_vintage` | int | NAICS definition the figure is on (2017 or 2022) |

### `cleaning_log.json`, `us_growth_meta.json`, `dc_energy_meta.json`, `google_dc_waste_meta.json`
Key/value JSON, not tables: source citations, units, and every count above, written out at run time so the process book quotes the
pipeline rather than a screenshot.
