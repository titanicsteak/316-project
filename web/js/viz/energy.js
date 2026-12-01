/**
 * Viz 3 - "Projected electricity consumption by data centres"
 *
 * Hangs on the community notice board in 2051. Same billboard contract as
 * companies.js: one self-contained SVG with every visual property set as a
 * presentation attribute, and interaction through `hit()` against a list of
 * hotspot rectangles, because the board has no DOM to hang listeners off.
 *
 * Sketch 12 (Evan White) was a single line of quadrillion Btu, 2026 to 2045.
 * Two things changed on the way to this version:
 *
 *  1. NOBODY KNOWS WHAT A QUADRILLION BTU IS. Our own audience note says young
 *     adults "are unfamiliar with energy units and cannot easily picture what
 *     the numbers mean". So the published unit is never shown on its own. The
 *     default axis is TWh, and the UNITS toggle restates the whole chart in
 *     millions of American homes, which is a quantity you can actually hold in
 *     your head. The conversion is in scripts/05_energy_projection.py and is
 *     printed in the caption, so the relatable unit stays auditable.
 *
 *  2. ONE LINE HID HALF THE ENERGY. EIA publishes the same end use twice:
 *     what is delivered to the building, and the total including what is
 *     burned at the power plant to make it. The second is roughly 1.8x the
 *     first. Plotting only the delivered line would understate the sector by
 *     about 45%, so the losses are a band above the line rather than a
 *     footnote, and the SHOW toggle lets the reader collapse it.
 *
 * Channels (<-> critique checklist s3):
 *   x position    year              linear, 2025-2050
 *   y position    energy            linear, ZERO-ANCHORED. A growth claim on a
 *                                   truncated axis is the oldest lie in the book
 *   line style    measured/projected the whole series is a projection, and the
 *                                   line is dashed from the first year to say so
 *   colour        power (purples)   delivered line light, losses band dim:
 *                                   one hue, because both are amounts of the
 *                                   same power. Dashes, not hue, say projected
 *   ink marker    the year you are  annotation, so neutral ink, never a hue
 *                 standing in
 */

import { PALETTE } from '../palette.js?v=24';
import * as store from '../store.js';

export const BOARD_W = 1600;
export const BOARD_H = 900;

const MONO = '"Courier New", monospace';
const SANS = 'Inter, "Helvetica Neue", Arial, sans-serif';

const M = { t: 300, r: 210, b: 196, l: 150 };

/**
 * @param {object} o
 * @param {number} o.year    the year the board is posted in
 * @param {string} o.place   town name for the eyebrow
 * @param {object} o.colors  PALETTE.board - chrome only; the
 *                            data hues come from PALETTE.data
 */
export async function createEnergyBoard({ year, place, colors }) {
  const C = colors;
  const [rows, meta] = await Promise.all([
    d3.csv('data/dc_energy_projection.csv', d3.autoType),
    d3.json('data/dc_energy_meta.json'),
  ]);

  const svg = d3.create('svg')
    .attr('xmlns', 'http://www.w3.org/2000/svg')
    .attr('width', BOARD_W).attr('height', BOARD_H)
    .attr('viewBox', `0 0 ${BOARD_W} ${BOARD_H}`)
    .attr('role', 'img')
    .attr('font-family', SANS);

  svg.append('title').text('Projected electricity consumption by data centres');
  const desc = svg.append('desc');
  svg.append('rect').attr('width', BOARD_W).attr('height', BOARD_H).attr('fill', C.panel);

  const gHead = svg.append('g');
  const gCtrl = svg.append('g');
  const gPlot = svg.append('g');
  const gAxis = svg.append('g');
  const gFoot = svg.append('g');

  let hotspots = [];
  let onChange = () => {};

  // The two units the chart can speak. `homes` is the whole point of the
  // toggle: it is the same number, said in a way you can picture.
  const UNITS = {
    twh: {
      label: 'Terawatt hours',
      short: 'TWh',
      delivered: (d) => d.delivered_twh,
      total: (d) => d.total_twh,
      fmt: (v) => d3.format(',.0f')(v),
      say: (v) => `${d3.format(',.0f')(v)} TWh`,
    },
    homes: {
      label: 'Millions of homes',
      short: 'M homes',
      delivered: (d) => d.delivered_homes_millions,
      total: (d) => d.total_homes_millions,
      fmt: (v) => d3.format(',.0f')(v),
      say: (v) => `${d3.format(',.1f')(v)} million homes`,
    },
  };

  const first = rows[0];
  const last = rows[rows.length - 1];
  // The board is posted in 2051 and the projection stops in 2050: the reader
  // is standing exactly one year past the end of the last forecast anyone
  // published. That is the single most useful mark on the chart.
  const edge = rows.reduce((a, b) =>
    (Math.abs(b.year - year) < Math.abs(a.year - year) ? b : a));

  function draw(s) {
    hotspots = [];
    const U = UNITS[s.energyUnits] || UNITS.twh;
    const withLosses = s.energyScope === 'total';
    const hoverYear = s.energyYear;

    const yMax = d3.max(rows, (d) => (withLosses ? U.total(d) : U.delivered(d)));
    const x = d3.scaleLinear()
      .domain([first.year, last.year])
      .range([M.l, BOARD_W - M.r]);
    // Zero-anchored. Always.
    const y = d3.scaleLinear()
      .domain([0, yMax]).nice()
      .range([BOARD_H - M.b, M.t]);

    // ---------------------------------------------------------------- header
    gHead.selectAll('*').remove();
    gHead.append('text')
      .attr('x', 48).attr('y', 46)
      .attr('fill', C.dim).attr('font-family', MONO).attr('font-size', 19)
      .attr('letter-spacing', 3)
      .text(`${place.toUpperCase()} · POWERING PROGRESS · POSTED ${year}`);

    // The title states the finding (§1, §5), computed from the rows so it
    // cannot drift from the line. Each view has its own: the losses view is a
    // reframing, and its finding is the share that never arrives.
    const growth = d3.format('.1f')(U.delivered(last) / U.delivered(first));
    const lostPct = d3.format('.0f')(
      ((U.total(last) - U.delivered(last)) / U.total(last)) * 100);
    wrap(gHead, withLosses
      ? `${lostPct}% of the energy for data centres in ${last.year} is lost before it arrives`
      : `Data centres are projected to use ${growth} times as much electricity by ${last.year}`,
    { x: 48, y: 104, width: 1040, size: 42, weight: 650, fill: C.ink, lead: 48 });

    wrap(gHead, withLosses
      ? `Delivered to the building, plus the energy burned at the power station to make it. `
        + `Together they reach ${U.say(U.total(last))} a year by ${last.year}, on the official projection.`
      : `${U.say(U.delivered(first))} a year in ${first.year}, `
        + `${U.say(U.delivered(last))} by ${last.year}, on the official projection.`,
    { x: 48, y: 196, width: 1040, size: 23, fill: C.dim, lead: 29 });

    // --------------------------------------------------------------- controls
    gCtrl.selectAll('*').remove();
    seg(gCtrl, 1148, 52, 'MEASURED IN', [['TWh', 'twh'], ['Homes', 'homes']],
      s.energyUnits, (v) => store.set({ energyUnits: v }));
    seg(gCtrl, 1148, 136, 'SHOW', [['Delivered', 'delivered'], ['+ Losses', 'total']],
      s.energyScope, (v) => store.set({ energyScope: v }));

    // ------------------------------------------------------------------ plot
    gPlot.selectAll('*').remove();

    const lineDelivered = d3.line()
      .x((d) => x(d.year)).y((d) => y(U.delivered(d)));
    const lineTotal = d3.line()
      .x((d) => x(d.year)).y((d) => y(U.total(d)));

    if (withLosses) {
      // The losses are the gap, so they are drawn as the gap.
      const band = d3.area()
        .x((d) => x(d.year))
        .y0((d) => y(U.delivered(d)))
        .y1((d) => y(U.total(d)));
      gPlot.append('path')
        .attr('d', band(rows))
        .attr('fill', PALETTE.data.powerBand).attr('fill-opacity', 0.6);
      gPlot.append('path')
        .attr('d', lineTotal(rows))
        .attr('fill', 'none').attr('stroke', PALETTE.data.power).attr('stroke-width', 3)
        .attr('stroke-opacity', 0.55)
        .attr('stroke-dasharray', '14 9');

      // Hidden while the reader is scrubbing: the readout lands in the same
      // part of the band and the two used to overprint each other.
      const mid = rows[Math.floor(rows.length * 0.42)];
      const label = hoverYear != null ? null : gPlot.append('text')
        .attr('x', x(mid.year) + 14)
        .attr('y', (y(U.delivered(mid)) + y(U.total(mid))) / 2)
        .attr('fill', C.ink).attr('font-size', 21).attr('font-weight', 600);
      if (label) {
        label.append('tspan').attr('x', x(mid.year) + 14)
          .text('Burned at the power station');
        label.append('tspan').attr('x', x(mid.year) + 14).attr('dy', '1.3em')
          .attr('font-weight', 400).attr('fill', C.dim)
          .text('to deliver the line below');
      }
    }

    // The entire series is a forecast, so the entire line is dashed. A solid
    // segment here would claim a measurement that does not exist.
    // Purple: this is an amount of power, the same thing the MW shading on
    // the map measures. The losses are part of the same total, so they are the
    // same hue, paler.
    gPlot.append('path')
      .attr('d', lineDelivered(rows))
      .attr('fill', 'none').attr('stroke', PALETTE.data.power).attr('stroke-width', 5)
      .attr('stroke-dasharray', '20 10')
      .attr('stroke-linecap', 'round');

    // "You are here", on the board's own year.
    gPlot.append('line')
      .attr('x1', x(edge.year)).attr('x2', x(edge.year))
      .attr('y1', M.t - 26).attr('y2', BOARD_H - M.b)
      .attr('stroke', C.ink).attr('stroke-width', 3).attr('stroke-opacity', 0.4);
    gPlot.append('circle')
      .attr('cx', x(edge.year))
      .attr('cy', y(withLosses ? U.total(edge) : U.delivered(edge)))
      .attr('r', 11).attr('fill', C.ink)
      .attr('stroke', C.panel).attr('stroke-width', 4);
    gPlot.append('text')
      .attr('x', x(edge.year)).attr('y', M.t - 38).attr('text-anchor', 'end')
      .attr('fill', C.ink).attr('font-family', MONO).attr('font-size', 20)
      .attr('font-weight', 700)
      .text(`PROJECTION ENDS · ${edge.year}`);

    // ----------------------------------------------------------- the readout
    // One hotspot per year, so the reader can scrub the line and always get a
    // number rather than having to read one off an axis.
    const colW = (x(last.year) - x(first.year)) / (rows.length - 1);
    rows.forEach((d) => {
      hotspots.push({
        x: x(d.year) - colW / 2, y: M.t - 40,
        w: colW, h: BOARD_H - M.b - M.t + 40,
        hover: () => store.set({ energyYear: d.year }),
      });
    });

    const shown = hoverYear != null
      ? rows.find((d) => d.year === hoverYear)
      : null;
    if (shown) {
      const vy = y(withLosses ? U.total(shown) : U.delivered(shown));
      gPlot.append('line')
        .attr('x1', x(shown.year)).attr('x2', x(shown.year))
        .attr('y1', vy).attr('y2', BOARD_H - M.b)
        .attr('stroke', C.ink).attr('stroke-width', 2).attr('stroke-opacity', 0.45);
      gPlot.append('circle')
        .attr('cx', x(shown.year)).attr('cy', vy).attr('r', 9)
        .attr('fill', C.ink);

      // Flip the readout to the left of the pointer near the right edge so it
      // never runs off the board.
      const flip = x(shown.year) > BOARD_W - M.r - 300;
      const tx = x(shown.year) + (flip ? -20 : 20);
      const anchor = flip ? 'end' : 'start';
      const t = gPlot.append('text')
        .attr('x', tx).attr('y', vy - 54).attr('text-anchor', anchor)
        .attr('fill', C.ink);
      t.append('tspan').attr('x', tx)
        .attr('font-family', MONO).attr('font-size', 22).attr('fill', C.dim)
        .text(shown.year);
      t.append('tspan').attr('x', tx).attr('dy', '1.35em')
        .attr('font-size', 34).attr('font-weight', 700)
        .text(U.say(withLosses ? U.total(shown) : U.delivered(shown)));
      // Always say it the other way too, so the unit is never a dead end.
      t.append('tspan').attr('x', tx).attr('dy', '1.25em')
        .attr('font-size', 21).attr('fill', C.dim)
        .text(s.energyUnits === 'twh'
          ? `about ${d3.format(',.0f')(withLosses ? shown.total_homes_millions : shown.delivered_homes_millions)} million homes`
          : `${d3.format(',.0f')(withLosses ? shown.total_twh : shown.delivered_twh)} TWh`);
    }

    // ------------------------------------------------------------------ axes
    gAxis.selectAll('*').remove();
    const y0 = BOARD_H - M.b;

    y.ticks(5).forEach((t) => {
      gAxis.append('line')
        .attr('x1', M.l).attr('x2', BOARD_W - M.r)
        .attr('y1', y(t)).attr('y2', y(t))
        .attr('stroke', C.rule).attr('stroke-width', t === 0 ? 2.5 : 1)
        .attr('stroke-opacity', t === 0 ? 1 : 0.5);
      gAxis.append('text')
        .attr('x', M.l - 18).attr('y', y(t)).attr('dy', '0.35em')
        .attr('text-anchor', 'end')
        .attr('fill', C.dim).attr('font-size', 20).attr('font-family', MONO)
        .text(U.fmt(t));
    });
    // Left-anchored at the axis, not hung off its end: right-anchored it ran
    // off the left edge of the board.
    gAxis.append('text')
      .attr('x', M.l - 56).attr('y', M.t - 44)
      .attr('fill', C.dim).attr('font-size', 19).attr('font-family', MONO)
      .attr('letter-spacing', 2)
      .text(U.label.toUpperCase());

    d3.range(first.year, last.year + 1, 5).concat(last.year).forEach((t) => {
      gAxis.append('line')
        .attr('x1', x(t)).attr('x2', x(t)).attr('y1', y0).attr('y2', y0 + 10)
        .attr('stroke', C.rule).attr('stroke-width', 2);
      gAxis.append('text')
        .attr('x', x(t)).attr('y', y0 + 36).attr('text-anchor', 'middle')
        .attr('fill', C.dim).attr('font-size', 20).attr('font-family', MONO)
        .text(t);
    });

    // ---------------------------------------------------------------- footer
    gFoot.selectAll('*').remove();
    wrap(gFoot,
      `Source: ${meta.source}, ${meta.report}, released ${meta.release_date}. `
      + `${meta.caveat} `
      + `Converted at ${meta.twh_per_quad_btu} TWh per quadrillion Btu, and at `
      + `${d3.format(',')(meta.kwh_per_home_year)} kWh a year for one average US home. `
      + 'Every year on this chart is a projection, which is why the line is dashed end to end.',
      { x: 48, y: BOARD_H - 104, width: BOARD_W - 96, size: 19, fill: C.dim, lead: 25 });

    desc.text(rows.map((d) => `${d.year}: ${d.delivered_twh} TWh delivered, `
      + `${d.total_twh} TWh including generation losses`).join('; '));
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
        if (kind === 'move' && store.get().energyYear != null) {
          store.set({ energyYear: null });
        }
        return false;
      }
      if (kind === 'click' && found.click) { found.click(); return true; }
      if (kind === 'move' && found.hover) { found.hover(); return true; }
      return Boolean(found.click);
    },

    leave() { store.set({ energyYear: null }); },

    onRedraw(fn) { onChange = fn; fn(); },
  };
}
