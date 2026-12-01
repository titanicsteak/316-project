/**
 * Viz 4 - "How much solid waste does a data centre fleet leave behind?"
 *
 * Hangs on the board in 2076, on a corridor that is mostly sheds and fences.
 * Same billboard contract as companies.js and energy.js: one self-contained
 * SVG with inline presentation attributes, hit testing by arithmetic.
 *
 * From Sketch 11 (Evan White). The sketch drew diverted and disposed as two
 * bars side by side; they are stacked here, because the question has two
 * answers at once - how much in total, and how much of it was buried - and a
 * stack puts the total on the full bar without making the reader add.
 *
 * THE TOGGLE IS THE ARGUMENT
 * --------------------------
 * In SHARE the chart is five bars all the same height and the diverted band
 * barely moves: 83, 83, 82, 85, 84. Read that way the fleet looks like it has
 * the problem under control. In TONNES the same five years double the landfill
 * pile, 3,700 to 7,400. Neither view is wrong and the rate is not spin - it is
 * just the wrong denominator for the question "how much waste". Putting the
 * two a click apart is the most honest way we found to say so.
 *
 * ONE COMPANY, NOT AN INDUSTRY
 * ----------------------------
 * Google is the only hyperscaler that publishes an audited waste figure split
 * into diverted and disposed. So the title names Google rather than implying
 * this is the sector, and the caption says it again. A chart that said "data
 * centres" off one firm's disclosure would be overclaiming.
 *
 * Channels (<-> critique checklist s3):
 *   x position   year               band scale, 2020-2024
 *   y length     tonnes or share    stacked, ZERO baseline both ways
 *   colour       disposed/diverted  dark red / light blue from the growth
 *                                   map's RdBu, full opacity, so the first
 *                                   screen's colours carry on and the two
 *                                   segments differ in lightness too
 *   label        the total          printed above the bar so it is never
 *                                   estimated off an axis
 */

import { PALETTE } from '../palette.js?v=24';
import * as store from '../store.js';

export const BOARD_W = 1600;
export const BOARD_H = 900;

const MONO = '"Courier New", monospace';
const SANS = 'Inter, "Helvetica Neue", Arial, sans-serif';

const M = { t: 296, r: 150, b: 214, l: 170 };

// A dark/light pair from the growth map's RdBu ramp, at full opacity, so the
// two touching segments separate on lightness and not only on hue.
const DISPOSED = PALETTE.data.wasteDisposed;   // dark red
const DIVERTED = PALETTE.data.wasteDiverted;   // light blue

export async function createWasteBoard({ year, place, colors }) {
  const C = colors;
  const [rows, meta] = await Promise.all([
    d3.csv('data/google_dc_waste.csv', d3.autoType),
    d3.json('data/google_dc_waste_meta.json'),
  ]);

  const svg = d3.create('svg')
    .attr('xmlns', 'http://www.w3.org/2000/svg')
    .attr('width', BOARD_W).attr('height', BOARD_H)
    .attr('viewBox', `0 0 ${BOARD_W} ${BOARD_H}`)
    .attr('role', 'img')
    .attr('font-family', SANS);

  svg.append('title').text('Google data centre waste, diverted against disposed');
  const desc = svg.append('desc');
  svg.append('rect').attr('width', BOARD_W).attr('height', BOARD_H).attr('fill', C.panel);

  const gHead = svg.append('g');
  const gCtrl = svg.append('g');
  const gMarks = svg.append('g');
  const gAxis = svg.append('g');
  const gFoot = svg.append('g');

  let hotspots = [];
  let onChange = () => {};

  const first = rows[0];
  const last = rows[rows.length - 1];
  const pileGrowth = last.disposed_t / first.disposed_t;

  function draw(s) {
    hotspots = [];
    const share = s.wasteForm === 'share';
    const only = s.wasteFocus === 'disposed';
    const hoverYear = s.wasteYear;

    const val = (d, key) => (share ? (d[key] / d.total_t) * 100 : d[key]);
    const yMax = share ? 100 : d3.max(rows, (d) => d.total_t);

    const x = d3.scaleBand()
      .domain(rows.map((d) => d.year))
      .range([M.l, BOARD_W - M.r])
      .padding(0.34);
    const y = d3.scaleLinear()
      .domain([0, yMax]).nice()
      .range([BOARD_H - M.b, M.t]);

    // ------------------------------------------------------------------ head
    gHead.selectAll('*').remove();
    gHead.append('text')
      .attr('x', 48).attr('y', 46)
      .attr('fill', C.dim).attr('font-family', MONO).attr('font-size', 19)
      .attr('letter-spacing', 3)
      .text(`${place.toUpperCase()} · A CLEANER TOMORROW · POSTED ${year}`);

    // Both views state their finding in the title (§1, §5). The tonnes one
    // is computed, so it cannot drift from the bars.
    const pileWord = pileGrowth >= 1.98 ? 'doubled' : `rose ${d3.format('.1f')(pileGrowth)}x`;
    wrap(gHead, share
      ? 'The share of data centre waste kept out of landfill barely moved'
      : `The waste Google's data centres burned or buried ${pileWord}, ${first.year} to ${last.year}`,
    { x: 48, y: 104, width: 1030, size: 42, weight: 650, fill: C.ink, lead: 48 });

    wrap(gHead, share
      ? `${meta.rate_first}% diverted in ${first.year}, ${meta.rate_last}% in ${last.year}. `
        + 'Read as a rate the fleet looks steady. Switch to tonnes: the pile it is a '
        + `share of grew ${d3.format('.1f')(last.total_t / first.total_t)} times over in the same five years.`
      : `Total waste went ${d3.format(',')(first.total_t)} to ${d3.format(',')(last.total_t)} tonnes, `
        + `and the part that went to landfill or an incinerator `
        + `${d3.format(',')(first.disposed_t)} to ${d3.format(',')(last.disposed_t)}.`,
    { x: 48, y: 180, width: 1030, size: 23, fill: C.dim, lead: 29 });

    // -------------------------------------------------------------- controls
    gCtrl.selectAll('*').remove();
    seg(gCtrl, 1148, 52, 'MEASURED IN', [['Tonnes', 'tonnes'], ['Share', 'share']],
      s.wasteForm || 'tonnes', (v) => store.set({ wasteForm: v }));
    seg(gCtrl, 1148, 136, 'SHOW', [['Both', 'both'], ['Landfill', 'disposed']],
      s.wasteFocus || 'both', (v) => store.set({ wasteFocus: v }));

    // ----------------------------------------------------------------- marks
    gMarks.selectAll('*').remove();
    rows.forEach((d) => {
      const dv = val(d, 'diverted_t');
      const ds = val(d, 'disposed_t');
      const dim = hoverYear != null && hoverYear !== d.year;

      // Diverted sits on zero because it is the larger, slower quantity.
      // Disposed rides on top: the top of a stack is the only other segment
      // with a baseline you can actually read a change against.
      if (!only) {
        gMarks.append('rect')
          .attr('x', x(d.year)).attr('y', y(dv))
          .attr('width', x.bandwidth()).attr('height', y(0) - y(dv))
          .attr('fill', DIVERTED).attr('fill-opacity', dim ? 0.3 : 1);
      }
      const base = only ? y(0) : y(dv);
      gMarks.append('rect')
        .attr('x', x(d.year)).attr('y', base - (y(0) - y(ds)))
        .attr('width', x.bandwidth()).attr('height', y(0) - y(ds))
        .attr('fill', DISPOSED).attr('fill-opacity', dim ? 0.35 : 1);

      // The total, printed on the bar. Suppressed in SHARE when both series
      // are stacked, because every bar is 100% and five identical labels are
      // noise that the readout then has to fight for space with.
      const topY = only ? y(ds) : y(dv + ds);
      if (!(share && !only)) {
        gMarks.append('text')
          .attr('x', x(d.year) + x.bandwidth() / 2).attr('y', topY - 16)
          .attr('text-anchor', 'middle')
          .attr('fill', C.ink).attr('font-size', 25).attr('font-weight', 650)
          .attr('font-family', MONO).attr('opacity', dim ? 0.45 : 1)
          .text(share ? `${d3.format('.0f')(ds)}%` : d3.format(',')(only ? d.disposed_t : d.total_t));
      }

      // The landfill segment is labelled inside the bar when it is tall
      // enough to hold the text, so it never needs a legend lookup.
      const segH = y(0) - y(ds);
      if (segH > 42) {
        gMarks.append('text')
          .attr('x', x(d.year) + x.bandwidth() / 2)
          .attr('y', base - segH / 2).attr('dy', '0.35em')
          .attr('text-anchor', 'middle')
          // White on the dark red (6.9:1); the old dark ink fell to 2.5:1 on it.
          .attr('fill', '#FFFFFF').attr('font-size', 20).attr('font-weight', 600)
          .attr('font-family', MONO).attr('opacity', dim ? 0.5 : 1)
          .text(share ? `${d3.format('.0f')(ds)}%` : d3.format(',')(d.disposed_t));
      }

      gMarks.append('text')
        .attr('x', x(d.year) + x.bandwidth() / 2).attr('y', BOARD_H - M.b + 38)
        .attr('text-anchor', 'middle')
        .attr('fill', C.dim).attr('font-size', 23).attr('font-family', MONO)
        .attr('opacity', dim ? 0.5 : 1)
        .text(d.year);

      hotspots.push({
        x: x(d.year) - 12, y: M.t - 40,
        w: x.bandwidth() + 24, h: BOARD_H - M.b - M.t + 80,
        hover: () => store.set({ wasteYear: d.year }),
      });
    });

    // The readout for the year under the pointer. Right-aligned under the
    // controls: parked on the left it landed on the wrapped subtitle.
    const shown = hoverYear != null ? rows.find((d) => d.year === hoverYear) : null;
    if (shown) {
      const rx = BOARD_W - M.r;
      const t = gMarks.append('text')
        .attr('x', rx).attr('y', M.t - 64).attr('text-anchor', 'end').attr('fill', C.ink);
      t.append('tspan').attr('x', rx)
        .attr('font-family', MONO).attr('font-size', 21).attr('fill', C.dim)
        .text(`${shown.year} · ${d3.format(',')(shown.total_t)} t generated · `
          + `${shown.diversion_rate_pct}% diverted`);
      t.append('tspan').attr('x', rx).attr('dy', '1.45em')
        .attr('font-size', 28).attr('font-weight', 650)
        .text(`${d3.format(',')(shown.disposed_t)} t to landfill`);
    }

    // ------------------------------------------------------------------ axes
    gAxis.selectAll('*').remove();
    const ticks = share ? [0, 25, 50, 75, 100] : y.ticks(5);
    ticks.forEach((tk) => {
      gAxis.append('line')
        .attr('x1', M.l).attr('x2', BOARD_W - M.r)
        .attr('y1', y(tk)).attr('y2', y(tk))
        .attr('stroke', C.rule).attr('stroke-width', tk === 0 ? 2.5 : 1)
        .attr('stroke-opacity', tk === 0 ? 1 : 0.55);
      gAxis.append('text')
        .attr('x', M.l - 18).attr('y', y(tk)).attr('dy', '0.35em')
        .attr('text-anchor', 'end')
        .attr('fill', C.dim).attr('font-size', 20).attr('font-family', MONO)
        .text(share ? `${tk}%` : d3.format(',')(tk));
    });
    gAxis.append('text')
      .attr('x', M.l - 76).attr('y', M.t - 44)
      .attr('fill', C.dim).attr('font-size', 19).attr('font-family', MONO)
      .attr('letter-spacing', 2)
      .text(share ? 'SHARE OF WASTE GENERATED' : 'METRIC TONS');

    // ---------------------------------------------------------------- legend
    const ly = BOARD_H - M.b + 78;
    gAxis.append('rect').attr('x', M.l).attr('y', ly - 13)
      .attr('width', 17).attr('height', 17).attr('fill', DISPOSED);
    gAxis.append('text').attr('x', M.l + 26).attr('y', ly)
      .attr('fill', C.dim).attr('font-size', 21)
      .text('Disposed — landfill or incinerated');
    if (!only) {
      gAxis.append('rect').attr('x', M.l + 390).attr('y', ly - 13)
        .attr('width', 17).attr('height', 17).attr('fill', DIVERTED);
      gAxis.append('text').attr('x', M.l + 416).attr('y', ly)
        .attr('fill', C.dim).attr('font-size', 21)
        .text('Diverted — reused, recycled or composted');
    }

    // ---------------------------------------------------------------- footer
    gFoot.selectAll('*').remove();
    // Three lines, and no more: a fourth ran off the bottom of the board.
    wrap(gFoot,
      `Source: ${meta.source}. Google-owned data centres only; offices are reported `
      + 'separately and excluded. Google is not the industry, it is the one hyperscaler '
      + 'that publishes an audited split like this, which is why the title names it. Some '
      + '2020-23 figures were restated in 2024 and these are the restated ones. Parsed by '
      + 'scripts/06_waste.py, every year checked against the published subtotal.',
      { x: 48, y: BOARD_H - 74, width: BOARD_W - 96, size: 18, fill: C.dim, lead: 24 });

    desc.text(rows.map((d) => `${d.year}: ${d.total_t} tonnes generated, `
      + `${d.disposed_t} disposed, ${d.diverted_t} diverted, `
      + `${d.diversion_rate_pct}% diversion rate`).join('; '));
    onChange();
  }

  function seg(g, x, y, label, options, current, onPick) {
    g.append('text')
      .attr('x', x).attr('y', y - 12)
      .attr('fill', C.dim).attr('font-family', MONO).attr('font-size', 17)
      .attr('letter-spacing', 2)
      .text(label);

    let cx = x;
    options.forEach(([text, value]) => {
      const w = text.length * 13 + 42;
      const on = current === value;
      g.append('rect')
        .attr('x', cx).attr('y', y).attr('width', w).attr('height', 46).attr('rx', 6)
        .attr('fill', on ? C.control : 'none')
        .attr('stroke', on ? C.control : C.rule).attr('stroke-width', 2);
      g.append('text')
        .attr('x', cx + w / 2).attr('y', y + 30).attr('text-anchor', 'middle')
        .attr('fill', on ? C.controlInk : C.dim)
        .attr('font-size', 21).attr('font-weight', on ? 650 : 400)
        .text(text);
      hotspots.push({ x: cx, y, w, h: 46, click: () => onPick(value) });
      cx += w + 10;
    });
  }

  /** SVG will not wrap text, so measure by character width and break by hand. */
  function wrap(g, text, { x, y, width, size, fill, lead, weight = 400 }) {
    const max = Math.floor(width / (size * 0.54));
    const lines = [];
    let line = '';
    text.split(/\s+/).forEach((w) => {
      if ((`${line} ${w}`).trim().length > max) { lines.push(line.trim()); line = w; }
      else line = (`${line} ${w}`).trim();
    });
    if (line) lines.push(line);
    lines.forEach((ln, i) => {
      g.append('text')
        .attr('x', x).attr('y', y + i * lead)
        .attr('fill', fill).attr('font-size', size).attr('font-weight', weight)
        .text(ln);
    });
    return lines.length;
  }

  store.subscribe(draw);

  return {
    node: svg.node(),
    width: BOARD_W,
    height: BOARD_H,

    hit(px, py, kind) {
      const found = [...hotspots].reverse().find((h) =>
        px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h);
      if (!found) {
        if (kind === 'move' && store.get().wasteYear != null) store.set({ wasteYear: null });
        return false;
      }
      if (kind === 'click' && found.click) { found.click(); return true; }
      if (kind === 'move' && found.hover) { found.hover(); return true; }
      return Boolean(found.click);
    },

    leave() { store.set({ wasteYear: null }); },

    onRedraw(fn) { onChange = fn; fn(); },
  };
}
