/**
 * Viz 5 - "Most of it is still a drawing"
 *
 * The closing screen, told as slides like the start screen: the hex map is
 * sticky and the text cards scroll past it, one layer per slide.
 *
 *   operating  hex fill = MW running in each state today
 *   planned    hex fill = MW filed and planned, ON THE SAME SCALE, so the jump
 *              from the first slide to this one is the 93% unbuilt
 *   open       same as planned, and a click on a state reads it out in the card
 *
 * LINKED VIEW: the selection lives in store.js (`selectedState`) and is
 * shared with the start screen's map. A state picked there arrives here
 * already picked, and a state picked here is picked there on the next walk.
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
 * snapped to the nearest free cell on a grid. So the arrangement is derived
 * from the geography rather than from someone's memory of where Vermont goes.
 *
 * Channels (<-> critique checklist s3, s7):
 *   hex position   state       real centroid, snapped to a grid
 *   hex fill       mw_operating | mw_planned, one shared sequential scale,
 *                               square-rooted in the DOMAIN (right-skewed).
 *                               Same purple ramp the start screen uses for MW.
 *   hex outline    selection   ink, never a hue (palette.js dictionary)
 *   label          state code  position, so colour is never the only signal
 *
 * Facts the cards quote are computed here from the same rows and written into
 * matching `data-fact` elements, so the words cannot drift from the picture.
 */

import { PALETTE } from '../palette.js?v=24';
import * as store from '../store.js';

const COLS = 12;
const ROWS = 8;
const fmt = d3.format(',.0f');

export async function createHexStory(root) {
  const [us, states] = await Promise.all([
    d3.json('data/us-states-10m.json'),
    d3.csv('data/us_state_growth.csv', d3.autoType),
  ]);

  const geo = topojson.feature(us, us.objects.states);
  const byFips = new Map(states.map((d) => [String(d.fips).padStart(2, '0'), d]));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DUR = reduce ? 0 : 750;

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
      const row = byFips.get(String(f.id).padStart(2, '0'));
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
        // Odd columns sit half a row lower, so compare in drawn space.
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
  const PAD = { l: 42, t: 20 };
  const LEGEND_H = 56;
  const svgW = PAD.l * 2 + COLS * W + R;
  const svgH = PAD.t * 2 + ROWS * H + H / 2 + LEGEND_H;

  // One scale for both layers, anchored on the planned maximum, so operating
  // and planned are directly comparable and the operating slide reads pale.
  const mwColor = d3.scaleSequentialSqrt(PALETTE.power)
    .domain([0, d3.max(placed, (d) => d.mw_planned || 0)]);

  root.innerHTML = `
    <figure class="story-figure">
      <svg class="story-svg hex-svg" viewBox="0 0 ${svgW} ${svgH}"
           preserveAspectRatio="xMidYMid meet" role="img"
           aria-label="Hexagon map of US states"></svg>
      <div class="map-tip" hidden></div>
      <figcaption class="story-source">
        One hexagon per state, all the same size. Click one to pick it; the pick is
        shared with the map at the start.
        Source: datacentermap.com via ringmast4r/Global-Data-Center-Map (capacity as filed, MW).
      </figcaption>
    </figure>`;

  const svg = d3.select(root).select('svg');
  const tip = root.querySelector('.map-tip');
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

  let step = null;
  const selectedRow = () => placed.find((d) => d.state === store.get().selectedState) ?? null;

  const cells = gHex.selectAll('g.hex')
    .data(placed, (d) => d.state)
    .join('g')
    .attr('class', 'hex')
    .attr('transform', (d) => `translate(${cellX(d)},${cellY(d)})`)
    .attr('tabindex', 0)
    .attr('role', 'button')
    .attr('aria-label', (d) => `${d.state_name}: ${fmt(d.mw_planned || 0)} MW planned, `
      + `${fmt(d.mw_operating || 0)} MW operating`)
    .on('click', (e, d) => select(d))
    .on('keydown', (e, d) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      select(d);
    })
    .on('pointermove', (e, d) => showTip(e, d))
    .on('pointerleave', hideTip);

  cells.append('polygon').attr('points', hexPath)
    .attr('stroke', 'var(--bg)').attr('stroke-width', 1.5);
  cells.append('text')
    .attr('text-anchor', 'middle').attr('dy', '0.34em')
    .attr('class', 'hex-label')
    .text((d) => d.state);

  // --- legend ---------------------------------------------------------------
  const legendW = 220;
  const lx = (svgW - legendW) / 2;
  const ly = svgH - 26;
  const defs = svg.append('defs');
  // "None" is a texture as well as a grey: plain dark grey on the dark page
  // was hard to tell from the page itself.
  const NONE = 'url(#hex-none)';
  const hatch = defs.append('pattern')
    .attr('id', 'hex-none')
    .attr('width', 7).attr('height', 7)
    .attr('patternUnits', 'userSpaceOnUse')
    .attr('patternTransform', 'rotate(45)');
  hatch.append('rect').attr('width', 7).attr('height', 7).attr('fill', '#3A424D');
  hatch.append('line')
    .attr('x1', 0).attr('y1', 0).attr('x2', 0).attr('y2', 7)
    .attr('stroke', '#6B7684').attr('stroke-width', 2.5);
  const grad = defs.append('linearGradient').attr('id', 'hex-ramp');
  d3.range(0, 1.01, 0.1).forEach((t) => {
    grad.append('stop')
      .attr('offset', `${t * 100}%`)
      .attr('stop-color', mwColor(mwColor.domain()[1] * t));
  });
  gLegend.append('rect')
    .attr('x', lx).attr('y', ly - 10).attr('width', legendW).attr('height', 10)
    .attr('fill', 'url(#hex-ramp)').attr('stroke', PALETTE.present.rule);
  const legendTitle = gLegend.append('text')
    .attr('x', lx).attr('y', ly - 16).attr('class', 'legend-label');
  gLegend.append('text')
    .attr('x', lx).attr('y', ly + 13).attr('class', 'legend-end').text('0 MW');
  gLegend.append('text')
    .attr('x', lx + legendW).attr('y', ly + 13).attr('text-anchor', 'end')
    .attr('class', 'legend-end').text(`${fmt(mwColor.domain()[1])} MW`);
  // Zero is drawn as no-data grey, not as the palest purple, so say so.
  gLegend.append('rect')
    .attr('x', lx + legendW + 24).attr('y', ly - 10).attr('width', 14).attr('height', 10)
    .attr('fill', NONE).attr('stroke', PALETTE.present.rule);
  gLegend.append('text')
    .attr('x', lx + legendW + 44).attr('y', ly).attr('class', 'legend-end')
    .attr('text-anchor', 'start').text('none');

  // --- tooltip --------------------------------------------------------------
  function showTip(e, d) {
    const box = root.getBoundingClientRect();
    const total = (d.mw_planned || 0) + (d.mw_operating || 0);
    const unbuilt = total ? Math.round(((d.mw_planned || 0) / total) * 100) : null;
    tip.innerHTML = `<strong>${d.state_name}</strong>`
      + `${fmt(d.mw_operating || 0)} MW running · ${fmt(d.mw_planned || 0)} MW filed`
      + (unbuilt != null ? `<small>${unbuilt}% of its capacity is not built yet</small>` : '');
    tip.hidden = false;
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    const flip = x > box.width * 0.62;
    tip.style.left = `${flip ? x - tip.offsetWidth - 14 : x + 14}px`;
    tip.style.top = `${Math.max(0, y - tip.offsetHeight - 10)}px`;
  }
  function hideTip() { tip.hidden = true; }

  // --- drawing --------------------------------------------------------------
  const valueOf = (d) => (step === 'operating' ? d.mw_operating : d.mw_planned) || 0;

  function paint(animate) {
    const sel = store.get().selectedState;
    const t = svg.transition().duration(animate ? DUR : 0).ease(d3.easeCubicInOut);
    cells.select('polygon').transition(t)
      .attr('fill', (d) => (valueOf(d) > 0 ? mwColor(valueOf(d)) : NONE))
      .attr('opacity', (d) => (sel && d.state !== sel ? 0.55 : 1));
    cells.select('polygon')
      .attr('stroke', (d) => (d.state === sel ? 'var(--ink)' : 'var(--bg)'))
      .attr('stroke-width', (d) => (d.state === sel ? 3 : 1.5));
    cells.filter((d) => d.state === sel).raise();
    // Light text on the dark end of the ramp and on "none", dark on the pale end.
    cells.select('text.hex-label').transition(t)
      .attr('fill', (d) => {
        const v = valueOf(d);
        if (v <= 0) return '#C9D1DA';
        return v > mwColor.domain()[1] * 0.42 ? '#FFFFFF' : '#1B1F26';
      });
    legendTitle.text(step === 'operating'
      ? 'Operating today, megawatts' : 'Filed and planned, megawatts');
  }

  function select(d) {
    store.set({ selectedState: store.get().selectedState === d.state ? null : d.state });
  }

  // Repaint when the shared selection changes, from here or from the start map.
  let lastSel = store.get().selectedState;
  store.subscribe((st) => {
    if (st.selectedState === lastSel) return;
    lastSel = st.selectedState;
    if (step) paint(false);
    writePick();
  });

  /** The "still open" card reads out whichever state is selected. */
  function writePick() {
    const node = document.querySelector('[data-hex-pick]');
    if (!node) return;
    const s = selectedRow();
    if (!s) {
      node.innerHTML = 'Click a state on the map to see what is filed there.';
      return;
    }
    node.innerHTML = `<strong>${s.state_name}</strong> has <strong>${fmt(s.mw_planned || 0)} MW</strong> `
      + `filed against <strong>${fmt(s.mw_operating || 0)} MW</strong> running. Every one of those `
      + 'filings goes through a local body that holds public meetings.';
  }

  function setStep(s) {
    if (s === step || !['operating', 'planned', 'open'].includes(s)) return;
    step = s;
    hideTip();
    svg.attr('aria-label', s === 'operating'
      ? 'Hexagon map of US states shaded by data centre megawatts operating today'
      : 'Hexagon map of US states shaded by data centre megawatts filed and planned');
    paint(true);
  }

  // --- facts for the cards --------------------------------------------------
  const totalPlanned = d3.sum(placed, (d) => d.mw_planned || 0);
  const totalOperating = d3.sum(placed, (d) => d.mw_operating || 0);
  const facts = {
    'hex-unbuilt': `${d3.format('.0f')((totalPlanned / (totalPlanned + totalOperating)) * 100)}%`,
    'hex-planned': fmt(totalPlanned),
    'hex-operating': fmt(totalOperating),
  };
  document.querySelectorAll('[data-fact]').forEach((node) => {
    const v = facts[node.dataset.fact];
    if (v) node.textContent = v;
  });

  setStep('operating');
  writePick();
  return { setStep };
}
