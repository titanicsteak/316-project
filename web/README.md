# Data Center Town

Three screens. The first is a start screen with the map; the second is one
road walked three times, each 25 or 50 years further on, with a live chart on
a billboard at the end; the third is back in 2026, where the ending is still
open.

```
screen 1   D3    "Where in the US are data centres being built the fastest?"
   |              choropleth of growth (or planned MW) + site dots sized by MW
   |       [ Let's go 25 years into the future ]
   v
screen 2   three.js   one company town, walked in three years:
   |         2051 garden     D3 board: projected electricity consumption
   |         2076 sprawl     D3 board: Google data centre waste
   |         2126 wasteland  D3 board: which companies operate the most
   |                  a welcome sign at the roadside, and every chart read
   |                  and operated ON its billboard, in the world
   |       [ None of this has happened yet -> ]
   v
screen 3   D3    "Most of it is still a drawing"
                  hexmap of planned MW, linked back to the screen 1 map
```

## Running it

```bash
make serve          # or: cd web && python3 -m http.server 8316
```

then open <http://localhost:8316>. A server is required: the charts `fetch`
their CSVs, which `file://` blocks.

No build step and no network at run time. `d3`, `topojson-client` and `three`
are vendored into `vendor/`, and `data/` holds the output of the pipeline in
`../scripts/`.

Modules are imported with a `?v=` query string so a browser holding an old
copy refetches. When any module changes, bump the number everywhere it
appears (`index.html`, `main.js`, `level.js`, and every import of
`palette.js`), and keep every importer of a module on the same string.

## Why three.js for the world and D3 for the charts

The towns are scenery. Nothing in them encodes data except the boards.

Each board is a real D3 chart, not a picture of one. There is no overlay and
no second page: the SVG is rasterised onto a canvas texture, and the pointer
reaches it by raycast. A hit on the board face gives a UV, UV maps to a point
in the SVG's own coordinate system, and the chart hit-tests that point itself.
Hovering a bar out there dims the others out there, hovering the 2051 line
scrubs it year by year, and the buttons painted on each board are real
buttons. Every interaction redraws the SVG, which repaints the texture, so the
board always shows the live chart.

Three consequences worth knowing, because they shaped the code:

- **No stylesheet reaches the board.** External CSS does not survive
  serialisation, so each chart sets every visual property as a presentation
  attribute and lays itself out in fixed bands.
- **No DOM events reach the marks.** Every interactive thing registers a
  rectangle, and the hit test is arithmetic rather than event bubbling. Row
  targets span the full width: a 30px bar read from across a street is not
  something anyone can point at.
- **Repaints can be asked for faster than they finish.** A hover fires every
  frame, so a repaint already in flight sets a dirty flag rather than queueing,
  and exactly one more runs when it lands.

The boards face the reader square-on for a reason. Perspective is fine for the
world, but a bar chart on a tilted plane breaks every length comparison it
depends on, which is the whole point of it being a bar chart. Walk off to the
side and you lose the comparison, which is honest: that is what happens when
you read a billboard at an angle.

Each board's SVG also stays in the DOM, off-screen in `#board-source`, with a
`<title>` and a `<desc>` that lists its values in order (the ranking, or the
year-by-year figures), so every chart is still reachable without WebGL. Only
the board for the year you are standing in is exposed to a screen reader.

## Files

| file | what it does |
|---|---|
| `js/main.js` | the three screens, the road's three stops, and the jumps between them |
| `js/store.js` | the one selection state every view derives from |
| `js/palette.js` | colour tokens (the data dictionary and the shared board scheme) and a WCAG contrast self-check, logged on boot |
| `js/viz/storyMap.js` | Viz 1, the start screen's sticky map, shown one layer per slide: growth, status, capacity |
| `js/viz/map.js` | the earlier all-in-one interactive version of Viz 1 (controls, detail panel, ranked list); not currently loaded |
| `js/viz/energy.js` | Viz 3, the 2051 board: projected electricity consumption |
| `js/viz/waste.js` | Viz 4, the 2076 board: Google data centre waste, diverted against disposed |
| `js/viz/companies.js` | Viz 2, the 2126 board: which companies operate the most data centres |
| `js/viz/hexmap.js` | Viz 5, the closing screen's sticky hex cartogram, shown one layer per slide: running today, filed, still open |
| `js/world/boardTexture.js` | rasterises those SVGs onto each board's canvas texture |
| `js/world/level.js` | the walkable road engine: controls, billboard, plank, welcome sign, and the raycast that reaches the board |
| `js/world/themes.js` | the three years (2051 garden, 2076 sprawl, 2126 wasteland) |
| `js/world/water.js` | the invented water story: the tower, the lawn, the standpipe, the price sign |

Every board speaks the same contract -
`{ node, width, height, hit, leave, onRedraw }` - so `level.js` cannot tell one
chart from another and a board can be swapped without touching the world.

## Against the design critique checklist

**§1 Truthful and readable.** Every title states the finding, not the topic,
in every view. Where a toggle reframes a chart, the title changes with it: the
2051 board reads "Data centres are projected to use 4.3 times as much
electricity by 2050", and with the losses shown, "45% of the energy for data
centres in 2050 is lost before it arrives"; the 2076 board reads "The waste
Google's data centres burned or buried doubled, 2020 to 2024", and as a share,
"The share of data centre waste kept out of landfill barely moved". The
numbers in those titles are computed from the rows, so they cannot drift from
the marks.

Every counting choice is on the chart: the NAICS 518 redefinition and why the
growth window starts at 2022, that NAICS 518 is broader than data centres, how
many sites have no recorded capacity and what happens to them at the current
filter, that the energy series is all projection (dashed end to end) with its
conversion constants, that the waste figures are one company's and were
checked against the published subtotal, and that a "facility" is a directory
entry rather than a building or a megawatt. Each chart is the form its
question calls for: a trend is a line (2051), a composition a stacked bar
(2076), a ranking sorted bars (2126). The site loads with no console errors.

**§2 Comparing sketches.** Each board started from a team sketch and departs
from it on purpose. The 2051 board is Sketch 12 (one line in quadrillion Btu)
restated in TWh and homes, with the power-station losses drawn as a band
instead of left out. The 2076 board is Sketch 11 with diverted and disposed
stacked rather than side by side, so the total sits on the full bar. The 2126
sketch was a bubble chart; sorted bars are the default and the bubbles are a
toggle, and both forms receive the same rows and the same measure, so the
comparison between them is fair. Plotted values are checked against the
pipeline outputs in `data/`: the waste years against Google's published
subtotal, the energy conversion against the constants printed in the caption.

**§3 Encoding and channels.** Every channel names a column (listed at the top of
each viz file). Site area is `scaleSqrt` anchored at zero, with a
nested-circle size legend so area is actually decodable; the 2126 bubbles use
the same rule. Bars have a zero baseline in every view, the 2051 y axis is
zero-anchored, and the hexmap draws every state the same size so area never
stands in for megawatts.

**§4 Interaction and coordination.** All seven Yi et al. intents are reachable:
*select* (hover or click a state, a hexagon, a company), *explore* (walking the
road, scrubbing a board year by year), *abstract/elaborate* (the detail panel,
the scrub readout), *reconfigure* (bars ↔ bubbles), *encode* (growth ↔
megawatts, TWh ↔ homes, delivered ↔ delivered-plus-losses, tonnes ↔ share,
resolved ↔ as-filed names), *filter* (the megawatt floor, the small-base
toggle, landfill only), *connect* (the map and the hexmap). Hovering a state
or a company highlights and dims the rest; the megawatt slider and the
landfill toggle remove marks, and the caption recounts, so a filter never
pretends to be the whole set. "Clear selection" is the way back on the map,
and a second click on a hexagon clears it on the closing screen. Each board
says it is live when you reach it, and "Stand in front of the board" walks you
there.

**Coordination.** There is one `store.js` and one state object, holding the map
selection and every board's toggles and scrub year. Views subscribe and
redraw from it; nothing pushes into another view directly. Screen 1 is four
views off one `selectedState`: the choropleth, the site overlay, the detail
panel and the ranked list all move together. The closing screen's cartogram
reads and writes the same selection across screens, in both directions.

An earlier version of the 2076 board was a second geographic US map sharing
that selection. It was cut: its dot layer was encoded identically to screen
1's and the two read as the same map twice. The cartogram is the replacement -
same linked selection, nothing in common visually.

**The ending.** The road used to stop at 2126 with a dead town and no way on,
which is the overwhelm-to-inaction failure and the opposite of the storyboard's
last frame. Reading the final board now opens a closing screen: back in 2026,
the invented century named as invented, and 93% of the capacity still unpoured
with two concrete places that gets decided. Two, not twenty - a long list of
options is its own kind of overwhelm.

**The world lies and the data does not.** The plank over each billboard is the
owning company's voice and gets more pleased with itself as the town empties:
"eleven awards and counting" in 2051, "zero-waste leadership" in 2076 while
the water is rationed, and "look how great we were 100 years back" in 2126 at a
population of zero. The letterhead line along the top of each chart brags in
the same voice. Every title, number, caption and source line underneath is
literal. The roadside furniture - the water tower, the ration queue, the price
sign, the welcome sign's population - is invented and styled as painted
signage so it cannot be mistaken for a mark.

**Units the audience can actually picture.** Our audience note says young
adults cannot read TWh. So the 2051 board carries a units toggle that restates
the whole chart in millions of American homes, and the scrub readout always
prints both. The conversion constants are in the caption and in
`scripts/05_energy_projection.py`, so the relatable number stays auditable
rather than becoming a second, softer claim.

**§5 Story and annotation.** One idea per screen. The start screen: growth and
scale come apart. 2051: data centre electricity more than quadruples by 2050,
and nearly as much again is burned at the power station. 2076: the diversion
rate holds near 83% while the landfill pile doubles. 2126: cleaning the names
changes who wins. The closing screen: 93% of the capacity is not built yet.
The world carries one more: the town is named after whoever wins the 2126
board, read from the data at load time rather than hardcoded, so the ownership
story is the place you are standing in.

Each graphic is derived from the one store, never updated imperatively, and
each sentence on a board is computed from its data (the multipliers, the first
and last years, the leader's name), so the text cannot drift from the marks.
Reframings are labelled: switching TWh to homes or tonnes to share rewrites the
axis label, and switching tonnes to share or adding the 2051 losses rewrites
the title too.

**§6 Perception and critique.** Status is carried by hue *and* shape (ring vs
square), so it survives greyscale. The small-base flag is a hatch, not a
colour. The ranked list repeats the choropleth's values on length and position,
so the map is never the only way to read the ranking. On the 2126 board the
leader pops out on one channel, a single red bar against neutral ink, and it
also sits first in a sorted list with a bold label. Contrast pairs are asserted
at boot and printed to the console.

The current colours were rechecked by rendering every view in headless Chrome
and running the screenshots through the Machado et al. (2009) deuteranopia and
protanopia matrices and a luminance-only greyscale. Every category stays
distinguishable under both deficiencies. Two boxes are weak rather than
failing: in greyscale the landfill and diverted segments come out close in
lightness (about 1.4:1), so on the 2076 board landfill is told apart by
position (always on top), the legend and the printed tonnages rather than by
colour; and under deuteranopia the orange planned rings lose some contrast
against the reddest states in the growth view, where the ring shape still
carries them.

Failures caught along the way, all of which the code had rated as fine:

- 1,376 site dots at full strength buried the choropleth. The megawatt floor now
  opens at 100 MW, and the slider walks down to the long tail.
- The megawatt ramp was orange-brown, the same hue family as the orange site
  rings, so the heaviest states swallowed their own dots. It is purple now.
- On the board, the subtitle's position chained off how many lines the title
  wrapped to, and at the longer title it landed on top of the first bar. The
  layout is fixed bands now.
- The welcome sign sized its text off the canvas width alone, so the long
  header plank ran off both ends. It measures the real glyphs and shrinks to
  fit.
- In the growth view the operating squares vanished into below-average states:
  the growth ramp's blue end is close to the operating blue. A screenshot
  showed it; the squares now carry a dark casing.
- Moving the boards to the dark scheme, the deepest RdBu red and blue measured
  2.5:1 and 2.9:1 against the panel, under the 3:1 floor for marks. The boards
  use the ramp's 3rd and 9th steps instead (4.7:1 and 5.1:1).
- The 2051 losses band at 70% opacity drowned the delivered line it sits on.
  It is 45% now.

**§7 Colour and colormaps.** Growth against the national average is signed with
a meaningful zero, so it gets a **diverging** ramp (RdBu reversed) anchored
exactly on zero with a symmetric domain, and the legend marks and names that
zero. Planned megawatts is unsigned and right-skewed, so it gets a
**sequential** ramp (Purples) with the skew handled by a square-rooted domain
rather than by bending the palette; the map and the hexmap read the same ramp
from `palette.js`, so they cannot disagree. Build status is nominal with two
levels, so two Okabe-Ito hues. No chart carries more than two nominal hues. No
rainbow anywhere. Legend ends are labelled in words as well as numbers.

**One colour dictionary across every chart.** Amounts are carried by length
or position; colour says what kind of thing a mark is, and a hue keeps its
meaning from one view to the next (`PALETTE.data` in `js/palette.js`):

| hue | means | where |
|---|---|---|
| orange | planned | planned site rings; the planned totals on screen |
| blue (Okabe-Ito) | operating | operating site squares |
| purples | how much power | MW shading on the map and hexmap; the 2051 electricity line (losses dimmer, same hue) |
| growth red / blue (RdBu) | the first map's colours, carried onto the boards | 2076: landfill red, diverted blue. 2126: the leading company, the one the town is named after, in red. The boards use the ramp's 3rd and 9th steps, which clear 3:1 on the dark panel |

The red is the one place a hue shifts meaning: on the map it is
"growing faster than the national trend", on the boards it marks what the story
warns about. That is a deliberate trade for visual continuity from the first
screen to the boards. The map's legend names its reading ("slower" / "faster")
and the 2076 legend names landfill; the 2126 red has no legend, and relies on
the title naming the leader.

Everything else is neutral ink, including the other 2126 company bars. All
three billboards use screen 1's dark scheme (`PALETTE.board`): the same panel,
ink and amber controls as the map, so the charts down the road read as the
same piece. The plank bolted over every board is one neutral grey in all three
years. Selection is an outline, never a hue. Page controls keep the amber
accent (`--control` in the stylesheet). Operating squares have a dark casing
against the growth ramp's blue; planned rings have none, which is the
deuteranopia weakness noted under §6.

### What the checklist cannot tell us

Whether a reader who has never seen the piece gets "growth and scale come
apart" out of the map, and whether the closing screen's 93% lands as something
still open rather than as one more piece of bad news. That needs a
think-aloud, which is Lab 8.
