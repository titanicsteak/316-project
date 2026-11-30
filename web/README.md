# Data Center Town

Two screens. The first is a start screen; the second is a walkable ruin with
the chart still nailed to a billboard.

```
screen 1   D3    "Where in the US are data centers being built the fastest?"
   |              choropleth of growth + site dots sized by megawatts
   |       [ Let's go 100 years into the future ]
   v
screen 2   three.js   a company town, a hundred years on
                      two boards side by side: a welcome sign, and
           D3         "Which companies have the most data centers?"
                      read and operated ON the board, in the world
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

## Why three.js for the world and D3 for the charts

The wasteland is scenery. Nothing in it encodes data except the board.

The board is a real D3 chart, not a picture of one. There is no overlay and no
second page: the SVG is rasterised onto a canvas texture, and the pointer
reaches it by raycast. A hit on the board face gives a UV, UV maps to a point
in the SVG's own coordinate system, and the chart hit-tests that point itself.
Hovering a bar out there dims the others out there; the buttons painted on the
board are real buttons. Every interaction redraws the SVG, which repaints the
texture, so the board always shows the live chart.

Three consequences worth knowing, because they shaped the code:

- **No stylesheet reaches the board.** External CSS does not survive
  serialisation, so the chart sets every visual property as a presentation
  attribute and lays itself out in fixed bands.
- **No DOM events reach the marks.** Every interactive thing registers a
  rectangle, and the hit test is arithmetic rather than event bubbling. Row
  targets span the full width: a 30px bar read from across a street is not
  something anyone can point at.
- **Repaints can be asked for faster than they finish.** A hover fires every
  frame, so a repaint already in flight sets a dirty flag rather than queueing,
  and exactly one more runs when it lands.

The board faces the reader square-on for a reason. Perspective is fine for the
world, but a bar chart on a tilted plane breaks every length comparison it
depends on, which is the whole point of it being a bar chart. Walk off to the
side and you lose the comparison, which is honest: that is what happens when
you read a billboard at an angle.

The SVG also stays in the DOM, off-screen, with a `<title>` and a `<desc>`
listing the ranking in order, so the chart is still reachable without WebGL.

## Files

| file | what it does |
|---|---|
| `js/main.js` | screen machine and the hundred-year transition |
| `js/store.js` | the one selection state every view derives from |
| `js/palette.js` | colour tokens and a WCAG contrast self-check, logged on boot |
| `js/viz/map.js` | Viz 1, the start screen choropleth |
| `js/viz/hexmap.js` | Viz 5, the closing screen cartogram and the story's last beat |
| `js/viz/energy.js` | Viz 3, the 2051 board: projected electricity consumption |
| `js/viz/waste.js` | Viz 4, the 2076 board: Google data centre waste, diverted against disposed |
| `js/viz/companies.js` | Viz 2, the 2126 board, as one self-contained SVG with its own hit map |
| `js/world/boardTexture.js` | rasterises those SVGs onto each board's canvas texture |
| `js/world/level.js` | the walkable road engine: controls, billboard, and the raycast that reaches it |
| `js/world/themes.js` | the three years (2051 garden, 2076 sprawl, 2126 wasteland) |

Every board speaks the same four-function contract -
`{ node, width, height, hit, leave, onRedraw }` - so `level.js` cannot tell one
chart from another and a board can be swapped without touching the world.

## Against the design critique checklist

**§1 Truthful and readable.** Both titles state the finding, not the topic.
Every counting choice is in the figure caption: the NAICS 518 redefinition and
why the window starts at 2022, that NAICS 518 is broader than data centres,
how many sites have no recorded capacity and what happens to them at the
current filter, and that a "facility" is a directory entry rather than a
building or a megawatt.

**§2 Components and reactivity.** One `store.js`, one selection object. Views
subscribe; nothing pushes into another view directly.

**§3 Encoding and channels.** Every channel names a column (listed at the top of
each viz file). Area is `scaleSqrt` anchored at zero, with a nested-circle size
legend so area is actually decodable. Bars have a zero baseline.

**§4 Interaction and coordination.** All seven Yi et al. intents are reachable:
*select* (hover or click a state), *explore* and *abstract/elaborate* (walking
the world, the detail panel, scrubbing the projection line year by year),
*reconfigure* (bars ↔ bubbles), *encode* (growth ↔ megawatts, TWh ↔ homes,
delivered ↔ delivered-plus-losses), *filter* (the megawatt floor, the
small-base toggle, the site status toggle), *connect*. Hovering a state
highlights; the megawatt slider removes and the caption recounts, so a filter
never pretends to be the whole set. "Clear selection" is the way back.

**Coordination.** Screen 1 is four views off one `selectedState`: the
choropleth, the site overlay, the detail panel and the ranked list all move
together, and the caption recounts so a filtered view never claims to be the
whole set. The closing screen's cartogram joins the same selection across
screens, in both directions.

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
awards in 2051, "zero-waste leadership" in 2076 while the water is rationed,
and "look how great we were 100 years back" in 2126 at a population of zero.
The letterhead line along the top of each chart brags in the same voice. Every
title, number, caption and source line underneath is literal. The roadside
furniture - the tower, the ration queue, the price sign, the era strip - is
invented and styled as painted signage so it cannot be mistaken for a mark.

**Units the audience can actually picture.** Our audience note says young
adults cannot read TWh. So the 2051 board carries a units toggle that restates
the whole chart in millions of American homes, and the scrub readout always
prints both. The conversion constants are in the caption and in
`scripts/05_energy_projection.py`, so the relatable number stays auditable
rather than becoming a second, softer claim.

**§5 Story and annotation.** One idea per screen. The start screen has one
finding (growth and scale come apart), the billboard has one (cleaning the
names changes who wins). The world itself carries the third: the town is named
after whoever wins the billboard, read from the data at load time rather than
hardcoded, so the ownership story is the place you are standing in.

**§6 Perception and critique.** Checked in headless Chrome under deuteranopia,
protanopia and achromatopsia. Status is carried by hue *and* shape (ring vs
square), so it survives greyscale. The small-base flag is a hatch, not a
colour. The ranked list repeats the choropleth's values on length and position,
so the map is never the only way to read the ranking. Contrast pairs are
asserted at boot and printed to the console.

Failures this pass caught, all of which the code had rated as fine:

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

**§7 Colour and colormaps.** Growth against the national average is signed with
a meaningful zero, so it gets a **diverging** ramp (RdBu reversed) anchored
exactly on zero with a symmetric domain, and the legend marks and names that
zero. Planned megawatts is unsigned and right-skewed, so it gets a
**sequential** ramp with the skew handled by a square-rooted domain rather than
by bending the palette. Build status is nominal with two levels, so two Okabe-Ito
hues. No rainbow anywhere. Legend ends are labelled in words as well as numbers.

**One colour dictionary across every chart, built from the data up.**
Single amounts (TWh, tonnes, facility counts) are already carried by length or
position, so they get no hue. Colour is spent only where it has to tell things
apart, and each hue means one thing everywhere (`PALETTE.data` in
`js/palette.js`):

| hue | means | where |
|---|---|---|
| orange | planned | planned site rings; the planned totals on screen |
| blue | operating | operating site squares |
| purples | how much power | MW shading on the map and hexmap; the 2051 electricity line (losses paler, same hue) |
| vermillion | the bad part | landfill on the 2076 board; the 2126 ownership bars |

Everything else is neutral ink, including diverted waste ("diverted" does not
mean "operating", so it does not borrow the blue). Selection is an ink
outline, never a hue. Page controls keep the amber accent (`--control` in the
stylesheet). Operating squares have a dark casing: the growth ramp's blue end
is close to the operating blue, and the squares used to vanish into
below-average states. Planned rings are open, so they need none.

### What the checklist cannot tell us

Whether a reader who has never seen the map gets "growth and scale come apart"
out of it. That needs a think-aloud, which is Lab 8.
