# Additional visualisation drafts

Designs carried forward from the team's hand sketches and updated against what
the data turned out to be. Each says what the original sketch asked for, what
we changed and why, the full encoding, and what would have to happen to build
it.

**Three are unbuilt — B, C and D.** Draft A is kept at the top because it was
a draft right up until it became the 2076 billboard, and Draft D is the
reverse: built, then cut, with the reason written down. The two together are
the clearest record we have of how the prototype actually moved.

For context, these are the four that **are** built:

| | question | where it lives |
|---|---|---|
| Viz 1 | Where in the US are data centres being built the fastest? | start screen, 2026 |
| Viz 3 | Projected electricity consumption by data centres | billboard, 2051 |
| Viz 4 | How much solid waste does a data centre fleet leave behind? | billboard, 2076 |
| Viz 2 | Which companies operate the most data centres? | billboard, 2126 |

The road has three billboards and all three are occupied, so anything below
needs either a fourth stop on the road or a scroll section under the
start-screen map. That is a real constraint, not a formality, and it is the
first thing to settle before building one.

---

## Draft A — ~~Google's data centre waste~~ **built, see Viz 4**

This one was a draft until it was not. It is now the 2076 billboard, with a
Tonnes/Share toggle that was not in the sketch and is the whole argument. The
design notes below are kept because they are the record of how it got there.

### Original draft notes — Google's data centre waste, diverted against disposed

**From Sketch 11 (Evan White).** Original question: *how much solid waste is
generated due to data centers?* The sketch was already a stacked bar of
Google's data centre waste, 2020–2024, split into diverted and disposed, off
p.109 of the Google 2025 Environmental Report.

![Draft A: a stacked bar of Google's data centre waste by year, diverted and disposed](img/drafts/draft-waste-stacked-bar.png)

**What changed from the sketch**

1. **The sketch drew the two series side by side as separate bars.** Stacked
   instead, because the question has two answers at once — how much in total,
   and how much of it was buried — and stacking puts the total on the full bar
   while keeping the landfill segment readable on its own. Side-by-side makes
   the reader add.
2. **The disposed segment goes on top, not the bottom.** It is the segment
   whose change matters, and the top of a stack is the only segment other than
   the bottom one with a stable baseline to read against. Diverted sits on
   zero because it is the larger, slower-moving quantity.
3. **The headline is the finding, not the topic.** The diversion rate barely
   moved — 83, 83, 82, 85, 84 — which reads as a success until you notice the
   disposed tonnage went 3,700 → 7,400. A rate holding steady on a growing base
   is the quiet version of the story the rest of the piece tells, so the
   annotation says that out loud.
4. **2021 is not an outlier to be smoothed.** It spikes and 2022 falls back.
   We leave it, and the caption notes that Google restated several earlier
   figures in 2024, so these are the restated numbers and not the ones first
   published.

**Encoding**

| channel | column | notes |
|---|---|---|
| x position | `year` | band scale, 2020–2024 |
| y length | `diverted_t`, `disposed_t` | stacked, zero baseline, metric tons |
| colour | segment | Okabe-Ito blue / orange, the same two hues status uses elsewhere |
| label | `total_t` | printed above each bar so the total never has to be estimated |

**Data: already done.** `scripts/06_waste.py` parses the table out of the text
layer of the report and cross-checks every year against the published
subtotal; it fails loudly if diverted + disposed does not equal the printed
total. Output is `data/processed/google_dc_waste.csv`, five rows, committed.
This draft is the cheapest of the three to build — the pipeline is finished and
only the chart is missing.

**The honesty problem to solve before building it.** Google is one company, not
the industry, and its fleet is unusually well instrumented. A chart titled "how
much waste do data centres generate" backed by one firm's disclosure overclaims.
Either the title names Google, or the chart does not get built. We would title
it *"The only hyperscaler that publishes this number"* and make that the point.

---

## Draft B — Comfort with a data centre nearby

**From Sketch 9 (Kaiyang Chang).** Original question: *does living near data
centers change public opinions on AI and data center construction?* The sketch
had two panels: a scatter of percent-favourable against distance to the nearest
data centre, and below it a diverging stacked bar of support and opposition at
three distances — national, your community, near your home.

![Draft B: a diverging stacked bar of comfort with a new local data centre](img/drafts/draft-opinion-diverging-bar.png)

**What changed from the sketch, and why**

1. **The scatter panel is cut.** It needs a per-respondent distance to the
   nearest data centre. No public survey releases that, and we are not going to
   join survey responses to site coordinates ourselves and present the result
   as measured. The sketch asked a question the available data cannot answer at
   that resolution.
2. **The proximity ladder becomes the question Pew actually asked.** "How
   comfortable would you be with a new data centre operating in your area"
   carries the same idea — this thing, near you — and it is published. 60% of
   US adults are not too or not at all comfortable; 19% somewhat; 7% extremely
   or very.
3. **The group rows carry one segment, because one segment is all that exists.**
   Pew publishes the full three-way split for all adults and only the
   uncomfortable share by party. The first draft of this mockup invented the
   other two segments for each party to make the bars match, which would have
   been fabrication. The group rows are now half-height, single-segment, and
   labelled as such. A chart that looks slightly unfinished is the correct
   outcome when the data is.
4. **Not-sure is left off the bar.** 14% did not take a position. Padding them
   onto either end would inflate that end; stacking them in the middle would
   push both ends off a common baseline. They are stated in the row label.

**Encoding**

| channel | column | notes |
|---|---|---|
| x position | share | diverging, **anchored at zero between comfortable and uncomfortable**, so the zero line is where people disagree rather than the left edge |
| y position | group | all adults first, then party, sorted by the uncomfortable share |
| colour | direction | orange uncomfortable, blue comfortable, light blue for "somewhat" |
| bar height | data availability | full height where the full split is published, half where only one figure is |

**Data: not in the pipeline.** Pew Research Center, *"Americans' views of data
centers have turned more negative"*, published 22 September 2026, fielded
August 2026. Figures would be transcribed from the published report into a
small committed CSV with the question wording and field dates as columns —
there is no API, and a scrape of a press release is less reliable than reading
it. The second half of the same release carries a Jan → Aug 2026 shift on five
impacts (environment 39→54, home energy costs 38→50, quality of life nearby
30→49, local jobs 15→24, local tax revenue 12→21) which would make a strong
companion slope chart if there is room.

**Why this one earns its place in the story.** It is the only chart in the
project with a person in it. Everything else is megawatts, facilities and
terawatt hours, and the main message ends on "your voice can shape it" — which
is a claim the piece currently never shows evidence for.

---

## Draft C — Which states added the jobs

**From Sketch 15 (Evan White).** Original question: *what is the percent
increase in employment from 2021 to 2025 in computing infrastructure and
related services within US states, with a cutoff of at least 3,000 employees?*

![Draft C: a dot plot of percent change in NAICS 518 employment by state](img/drafts/draft-employment-dotplot.png)

**What changed from the sketch, and why**

1. **Rebased from 2021 to 2022, and this changes the answer.** NAICS 518 was
   redefined in the 2022 NAICS revision and absorbed part of 519130. The
   national establishment count jumps 27% in that single year, most of it
   reclassification rather than hiring. The sketch's +54.6% for Washington is
   measuring a definition change as if it were job growth. On a clean 2022 base
   the leader is New Jersey at +24.4%, and nothing in the top ten clears +25%.
   This is the same guard the choropleth on the start screen already applies,
   and applying it to employment too keeps one rule across the project.
2. **The cutoff moves to the new base year.** At least 3,000 employees in 2022
   rather than 2020. 31 states clear it.
3. **Lollipops rather than bars.** The quantity is a change, the labels carry
   the raw counts, and at ten rows a dot on a common scale is easier to compare
   than ten bars of near-identical length. The thin stem to zero keeps the
   anchor visible without the ink of a bar.
4. **The absolute counts ride under each state name.** 3,315 → 3,970 is a very
   different fact from 66,805 → 81,355, and a percentage alone hides which is
   which. A percentage with no magnitude behind it is the "is that a lot?"
   problem the rest of the project works hard to avoid.

**Encoding**

| channel | column | notes |
|---|---|---|
| x position | `emp_growth_pct` | linear, zero-anchored |
| y position | state | sorted by the value, never alphabetical |
| dot | the value | one accent colour, no ramp — there is only one quantity |
| stem | zero to value | rule weight, so it reads as an anchor and not as a bar |
| sub-label | `emp_2022`, `emp_2025` | the raw counts, because the percentage alone is not interpretable |

**Data: already in the repo.** `emp_2022`, `emp_2025` and `emp_growth_pct` are
already columns of `data/processed/us_state_growth.csv`, produced by
`scripts/04_us_growth.py`. No new pipeline work at all; this draft is a chart
module and nothing else.

**Where it would go.** Directly under the start-screen map, as a scroll
section. It shares a key with the choropleth — the state — so it would join the
same `selectedState` in `store.js` and become a third linked view: pick Georgia
on the map, and the jobs chart highlights Georgia without being filtered down
to it.

---

---

## Draft D — The location of US data centres in 2026

Built, then cut, and worth keeping as a draft because the reason it was cut is
the useful part.

It was a second US map on the 2076 board: the same 1,376 filed sites as Viz 1
but with the choropleth dropped, no megawatt floor, and the sites themselves as
the subject rather than an overlay. It shared `selectedState` with the start
screen in both directions, so a state locked in 2026 was still locked fifty
years later — a genuine cross-screen linked view, and the strongest evidence we
had for that requirement.

**Why it went.** The site dots were encoded *identically* in both: same
`scaleSqrt` on capacity, same orange ring for Planned, same blue square for
Operating. That consistency is correct by our own palette rule — one encoding
per variable across the whole piece — and it is exactly what made the two maps
read as the same chart twice at a glance. "We removed the choropleth" is a
thin answer to "why are there two US maps". Losing a linked view hurt less
than shipping a duplicate.

**What would make it work.** Stop drawing dots. Make it a hex cartogram: one
equal hexagon per state, filled or sized by planned megawatts. Texas and
Virginia dominate by *shape*, nothing on it resembles screen 1, and the linked
selection survives. Data needs no new pipeline — `mw_planned` is already a
column of `us_state_growth.csv`. That is the version to build if there is time.

---

## Ranked, if we only build one more

1. **Draft D as a hex cartogram.** No new data, restores the cross-screen
   linked view, and cannot be confused with the start screen.
2. **Draft C.** Data already cleaned and in the repo, linked view for free, and
   it answers a question the audience actually has about whether any of this is
   good for the places it lands in.
3. **Draft B.** The most valuable to the story and the most work: new data
   entry, and a careful decision about how to show a survey where half the
   breakdowns are not published.
