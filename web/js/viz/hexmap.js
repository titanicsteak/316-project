/**
 * Viz 5 - "Most of it is still a drawing"
 *
 * The last screen. Not a billboard: this one is back in 2026, in the DOM, and
 * it is the story's "next step" beat.
 *
 * WHY A CARTOGRAM AND NOT A MAP
 * -----------------------------
 * The start screen already has a geographic map and we are not shipping two.
 * Here every state is one equal hexagon, so Rhode Island is the same size as
 * Texas and the only thing area can say is "a state". That is the point: the
 * decisions this screen is about - rezonings, hearings, rate cases - happen
 * one jurisdiction at a time, and a jurisdiction is a jurisdiction whatever
 * its acreage. An area-true map would say the opposite.
 *
 * The hex positions are NOT hand-typed from a published layout. Each state's
 * real centroid is projected with the same albersUsa the start screen uses and
 * snapped to the nearest free cell on a grid, collisions resolved by walking
 * outward. So the arrangement is derived from the geography rather than from
 * someone's memory of where Vermont goes, and it cannot quietly be wrong in a
 * way nobody checks.
 *
 * THIS IS THE LINKED VIEW
 * -----------------------
 * It reads and writes the same `selectedState` in store.js as the start
 * screen's choropleth. Click Georgia here and the map at the top of the page
 * is filtered to Georgia; clear it there and this clears too.
 *
 * Channels (<-> critique checklist s3, s7):
 *   hex position   state      real centroid, snapped to a grid
 *   hex fill       mw_planned sequential, square-rooted in the DOMAIN because
 *                             the quantity is badly right-skewed. Same purple
 *                             ramp the start screen uses for the same column,
 *                             so the two cannot disagree about what a colour
 *                             means
 *   hex outline    selection  ink, never a hue (palette.js dictionary)
 *   label          state code position, so colour is never the only signal
 */

import { PALETTE } from '../palette.js?v=18';
import * as store from '../store.js';

const COLS = 12;
const ROWS = 8;

export async function renderHexmap(root) {
  const [us, states] = await Promise.all([
    d3.json('data/us-states-10m.json'),
    d3.csv('data/us_state_growth.csv', d3.autoType),
  ]);

  const geo = topojson.feature(us, us.objects.states);
  const byFips = new Map(states.map((d) => [String(d.fips).padStart(2, '0'), d]));

  // --- derive the grid from the real geography -----------------------------
  const projection = d3.geoAlbersUsa().fitExtent([[0, 0], [COLS, ROWS]], geo);
  const path = d3.geoPath(projection);

  const placed = [];
  const taken = new Set();
  const key = (c, r) => `${c},${r}`;

  // Big states first: they have the strongest claim to their own cell, and a
  // displaced Rhode Island is less wrong than a displaced Texas.
  const candidates = geo.features
    .map((f) => {
      const row = byFips.get(String(f.id));
      if (!row) return null;
      const c = path.centroid(f);
      if (!c || Number.isNaN(c[0])) return null;
      return { row, cx: c[0], cy: c[1], area: path.area(f) };
    })
    .filter(Boolean)
    .sort((a, b) => d3.descending(a.area, b.area));

  candidates.forEach((d) => {
    // The free cell whose centre is genuinely closest to the state's real
    // position. Scanning in rings and taking the first hit biased every
    // collision the same direction and put Indiana on the Gulf coast.
    let best = null;
    let bestDist = Infinity;
    for (let c = 0; c < COLS; c += 1) {
      for (let r = 0; r < ROWS; r += 1) {
        if (taken.has(key(c, r))) continue;
        // Odd columns sit half a row lower, so compare in the same space the
        // hexes are actually drawn in.
        const dist = Math.hypot(c - d.cx, (r + (c % 2 ? 0.5 : 0)) - d.cy);
        if (dist < bestDist) { bestDist = dist; best = { c, r }; }
      }
    }
    if (!best) return;
    taken.add(key(best.c, best.r));
    placed.push({ ...d.row, c: best.c, r: best.r });
  });

  // --- layout ---------------------------------------------------------------
  const R = 30;                       // hex circumradius, flat-top
  const W = R * 1.5;                  // horizontal step
  const H = Math.sqrt(3) * R;         // vertical step
  const PAD = { l: 42, t: 30 };
  const svgW = PAD.l * 2 + COLS * W + R;
  const svgH = PAD.t * 2 + ROWS * H + H / 2;

  const mwColor = d3.scaleSequentialSqrt(PALETTE.power)
    .domain([0, d3.max(placed, (d) => d.mw_planned || 0)]);

  root.innerHTML = `
    <header class="viz-head">
      <h2 id="hex-title">Most of it is still a drawing</h2>
      <p class="sub" id="hex-sub"></p>
    </header>
    <div class="hex-grid">
      <figure class="hex-figure">
        <svg id="hex-svg" role="img" aria-labelledby="hex-title"></svg>
        <figcaption id="hex-caption"></figcaption>
      </figure>
      <aside class="hex-side" id="hex-side"></aside>
    </div>`;

  const svg = d3.select(root).select('#hex-svg')
    .attr('viewBox', `0 0 ${svgW} ${svgH}`)
    .attr('preserveAspectRatio', 'xMidYMid meet');

  const gHex = svg.append('g');
  const gLegend = svg.append('g');

  /** Flat-top hexagon centred on (0,0). */
  const hexPath = d3.range(6)
    .map((i) => {
      const a = (Math.PI / 180) * (60 * i);
      return `${(R * Math.cos(a)).toFixed(2)},${(R * Math.sin(a)).toFixed(2)}`;
    })
    .join(' ');

  const cellX = (d) => PAD.l + d.c * W + R;
  const cellY = (d) => PAD.t + d.r * H + (d.c % 2 ? H / 2 : 0) + H / 2;

  const cells = gHex.selectAll('g.hex')
    .data(placed, (d) => d.state)
    .join('g')
    .attr('class', 'hex')
    .attr('transform', (d) => `translate(${cellX(d)},${cellY(d)})`)
    .attr('tabindex', 0)
    .attr('role', 'button')
    .on('click', (e, d) => {
      const cur = store.get().selectedState;
      store.set({ selectedState: cur === d.state ? null : d.state });
    })
    .on('keydown', (e, d) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      const cur = store.get().selectedState;
      store.set({ selectedState: cur === d.state ? null : d.state });
    })
    .on('pointerenter', (e, d) => store.set({ hoveredState: d.state }))
    .on('pointerleave', () => store.set({ hoveredState: null }));

  cells.append('polygon').attr('points', hexPath);
  cells.append('text')
    .attr('text-anchor', 'middle').attr('dy', '0.34em')
    .attr('class', 'hex-label')
    .text((d) => d.state);
  cells.append('title')
    .text((d) => `${d.state_name}: ${d3.format(',.0f')(d.mw_planned || 0)} MW planned, `
      + `${d3.format(',.0f')(d.mw_operating || 0)} MW operating`);

  drawLegend();

  function drawLegend() {
    const w = 190;
    const x = svgW - w - PAD.l;
    const y = svgH - 26;
    const id = 'hex-ramp';
    const defs = svg.append('defs');
    const grad = defs.append('linearGradient').attr('id', id);
    d3.range(0, 1.01, 0.1).forEach((t) => {
      grad.append('stop')
        .attr('offset', `${t * 100}%`)
        .attr('stop-color', mwColor(mwColor.domain()[1] * t));
    });
    gLegend.append('rect')
      .attr('x', x).attr('y', y - 10).attr('width', w).attr('height', 10)
      .attr('fill', `url(#${id})`);
    gLegend.append('text')
      .attr('x', x).attr('y', y - 16)
      .attr('class', 'legend-label')
      .text('Planned megawatts');
    gLegend.append('text')
      .attr('x', x).attr('y', y + 13).attr('class', 'legend-end').text('0');
    gLegend.append('text')
      .attr('x', x + w).attr('y', y + 13).attr('text-anchor', 'end')
      .attr('class', 'legend-end')
      .text(d3.format(',.0f')(mwColor.domain()[1]));
  }

  const totalPlanned = d3.sum(placed, (d) => d.mw_planned || 0);
  const totalOperating = d3.sum(placed, (d) => d.mw_operating || 0);
  const unbuiltPct = (totalPlanned / (totalPlanned + totalOperating)) * 100;

  function draw(s) {
    const sel = s.selectedState;
    const hov = s.hoveredState;

    cells.select('polygon')
      .attr('fill', (d) => ((d.mw_planned || 0) > 0 ? mwColor(d.mw_planned) : 'var(--no-data)'))
      .attr('stroke', (d) => (d.state === sel ? 'var(--ink)' : 'var(--bg)'))
      .attr('stroke-width', (d) => (d.state === sel ? 3 : 1.5))
      .attr('opacity', (d) => {
        // Dimmed, not erased. At 0.34 the purple ramp stopped being readable
        // on the dark panel and the unselected states lost their values.
        if (sel && d.state !== sel) return 0.55;
        if (!sel && hov && d.state !== hov) return 0.72;
        return 1;
      });

    // Light text on the dark end of the ramp, dark text on the pale end.
    cells.select('text.hex-label')
      .attr('fill', (d) => ((d.mw_planned || 0) > mwColor.domain()[1] * 0.42
        ? '#FFFFFF' : '#1B1F26'));

    const row = sel ? placed.find((d) => d.state === sel) : null;
    d3.select('#hex-sub').html(row
      ? `<strong>${row.state_name}</strong> has <strong>${d3.format(',.0f')(row.mw_planned || 0)} MW</strong> `
        + `of data centre capacity filed and <strong>${d3.format(',.0f')(row.mw_operating || 0)} MW</strong> running. `
        + 'Every one of those filings goes through a local body that holds public meetings.'
      : `<strong>${d3.format('.0f')(unbuiltPct)}% of the capacity in this story has not been built.</strong> `
        + `${d3.format(',.0f')(totalPlanned)} MW is filed and planned against `
        + `${d3.format(',.0f')(totalOperating)} MW operating. One hexagon is one state, `
        + 'whatever its size, because a rezoning hearing in Rhode Island is a rezoning hearing in Texas.');

    d3.select('#hex-side').html(sideHtml(row));
    d3.select('#hex-caption').html(
      'One hexagon per state, all the same size, because this is about decisions rather '
      + 'than acreage. Shading is planned capacity in megawatts, square-rooted so Texas and '
      + 'Virginia do not flatten everywhere else. Click a hexagon to filter the map at the '
      + 'top of the page; click it again to clear. '
      + 'Source: datacentermap.com via ringmast4r/Global-Data-Center-Map.');
  }

  function sideHtml(row) {
    return `
      <div class="after-panel">
        <h3>The last hundred years were a guess</h3>
        <p>
          The town, the price of water, the heat, the people who left — invented.
          One way this could land, not a forecast.
        </p>
        <p>
          The boards you stopped at along the road were not invented. Every
          number on them is published and sourced, and every source is named
          underneath it.
        </p>
      </div>
      <div class="after-panel is-action">
        <h3>What is actually still open</h3>
        <p>
          ${row
            ? `In <strong>${row.state_name}</strong>, the pipeline is`
            : 'The pipeline is'} overwhelmingly <strong>unbuilt</strong>. A
          filed site is a site that still needs land, power and permission, and
          all three are granted locally.
        </p>
        <ul class="after-list">
          <li><strong>Rezonings and site plans</strong> go to a county or municipal
            board. Those meetings are public and are usually sparsely attended.</li>
          <li><strong>Who pays for the grid upgrade</strong> is decided in a state
            utility rate case, and ratepayers can file comments in one.</li>
        </ul>
        <p class="after-close">
          Two things, not twenty. The road you walked only had one ending because
          somebody drew it that way — and
          ${d3.format('.0f')(unbuiltPct)}% of the real thing has not been poured.
        </p>
      </div>`;
  }

  store.subscribe(draw);
}
