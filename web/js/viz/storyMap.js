/**
 * Viz 1, told as slides - "Where in the US are data centers being built the
 * fastest?"
 *
 * One map, pinned in place while the reader scrolls, that shows ONE thing per
 * slide. The old start screen put every layer, control and side panel on the
 * page at once; this version lets each layer land on its own before the next
 * one is added:
 *
 *   growth    state fill = growth vs the national trend, nothing else
 *   status    every site at its real coordinates, planned rings vs operating
 *             squares, on neutral states
 *   capacity  state fill = planned MW, site area = planned MW
 *
 * Channels (§3) - every one names a column:
 *   state fill      growth_vs_national (diverging, anchored at 0) | mw_planned
 *   state hatch     small_base           texture, not a colour
 *   dot x,y         lon, lat             albersUsa projection
 *   dot hue+shape   status               two hues AND two shapes (§6)
 *   dot area        capacity_mw          scaleSqrt, zero-anchored (capacity only)
 *
 * LINKED VIEW: clicking a state selects it in store.js (`selectedState`),
 * which the closing hex cartogram reads and writes too. Pick Georgia here and
 * it is already picked when the reader reaches the end; pick a state there
 * and it is picked here on the next walk. Selection is an ink outline with
 * everything else dimmed, never a hue.
 *
 * The facts the slide text quotes (counts, totals, the leading states) are
 * computed here from the same rows the map draws, and written into any
 * element carrying a matching `data-fact` attribute, so the words cannot
 * drift from the picture.
 */

import { PALETTE } from '../palette.js?v=24';
import * as store from '../store.js';

const W = 820;
const H = 520;
const M = { t: 10, r: 10, b: 10, l: 10 };
const LEGEND_H = 74;
const NEUTRAL = '#252C35';
const fmt = d3.format(',');

export async function createStoryMap(root) {
  const [us, states, sites, meta] = await Promise.all([
    d3.json('data/us-states-10m.json'),
    d3.csv('data/us_state_growth.csv', d3.autoType),
    d3.csv('data/us_pipeline_sites.csv', d3.autoType),
    d3.json('data/us_growth_meta.json'),
  ]);

  // pandas writes booleans as "True"/"False"; d3.autoType only knows lowercase.
  states.forEach((d) => { d.small_base = String(d.small_base).toLowerCase() === 'true'; });

  const byFips = new Map(states.map((d) => [String(d.fips).padStart(2, '0'), d]));
  const geo = topojson.feature(us, us.objects.states);
  const mesh = topojson.mesh(us, us.objects.states, (a, b) => a !== b);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DUR = reduce ? 0 : 750;

  root.innerHTML = `
    <figure class="story-figure">
      <svg class="story-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet"
           role="img" aria-label="Map of the United States"></svg>
      <div class="map-sel" hidden>
        <span class="map-sel-text"></span>
        <button type="button" class="map-sel-clear">Clear</button>
      </div>
      <div class="map-tip" hidden></div>
      <figcaption class="story-source"></figcaption>
    </figure>`;

  const svg = d3.select(root).select('svg');
  const tip = root.querySelector('.map-tip');
  const selBox = root.querySelector('.map-sel');
  const source = root.querySelector('.story-source');
  selBox.querySelector('button').addEventListener('click', () => store.set({ selectedState: null }));

  const projection = d3.geoAlbersUsa().fitExtent(
    [[M.l, M.t], [W - M.r, H - M.b - LEGEND_H]], geo);
  const path = d3.geoPath(projection);

  // --- scales ---------------------------------------------------------------
  const gExtent = d3.max(states, (d) => Math.abs(d.growth_vs_national ?? 0));
  const growthColor = d3.scaleDiverging(PALETTE.diverging).domain([-gExtent, 0, gExtent]);
  const mwColor = d3.scaleSequentialSqrt(PALETTE.power)
    .domain([0, d3.max(states, (d) => d.mw_planned)]);
  const radius = d3.scaleSqrt()
    .domain([0, d3.max(sites, (d) => d.capacity_mw || 0)])
    .range([0, 22]);

  // --- defs -----------------------------------------------------------------
  const defs = svg.append('defs');
  defs.append('pattern')
    .attr('id', 'story-hatch')
    .attr('width', 6).attr('height', 6)
    .attr('patternUnits', 'userSpaceOnUse')
    .attr('patternTransform', 'rotate(45)')
    .append('line')
    .attr('x1', 0).attr('y1', 0).attr('x2', 0).attr('y2', 6)
    .attr('stroke', PALETTE.present.inkDim)
    .attr('stroke-width', 2.5);

  // --- states -----------------------------------------------------------------
  const rowOf = (f) => byFips.get(String(f.id).padStart(2, '0'));
  let step = null;

  const statePaths = svg.append('g').selectAll('path')
    .data(geo.features)
    .join('path')
    .attr('d', path)
    .attr('class', 'story-state')
    .attr('fill', NEUTRAL)
    .attr('tabindex', 0)
    .attr('role', 'button')
    .attr('aria-label', (f) => rowOf(f)?.state_name ?? 'No data')
    .on('pointermove', (e, f) => showTip(e, stateTip(rowOf(f))))
    .on('pointerleave', hideTip)
    .on('click', (e, f) => toggleState(rowOf(f)))
    .on('keydown', (e, f) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      toggleState(rowOf(f));
    });

  function toggleState(d) {
    if (!d) return;
    store.set({ selectedState: store.get().selectedState === d.state ? null : d.state });
  }

  svg.append('path')
    .attr('d', path(mesh))
    .attr('fill', 'none')
    .attr('stroke', PALETTE.present.bg)
    .attr('stroke-width', 0.7)
    .attr('pointer-events', 'none');

  // --- sites ----------------------------------------------------------------
  // Unit shapes scaled by transform, so a step change is one interpolated
  // transform per site rather than a rebuilt path. Biggest drawn first so the
  // small sites stay on top and hoverable.
  const placed = sites
    .map((d) => ({ ...d, xy: projection([d.lon, d.lat]) }))
    .filter((d) => d.xy)
    .sort((a, b) => d3.descending(a.capacity_mw || 0, b.capacity_mw || 0));

  // Same AREA for both shapes (pi at scale 1), so a square never reads as a
  // bigger site than a ring of the same capacity. It was 0.8x before.
  const ring = d3.symbol(d3.symbolCircle, Math.PI)();
  const square = d3.symbol(d3.symbolSquare, Math.PI)();

  const gDots = svg.append('g').attr('class', 'story-dots').attr('opacity', 0);
  const dots = gDots.selectAll('path')
    .data(placed)
    .join('path')
    .attr('d', (d) => (d.status === 'Planned' ? ring : square))
    .attr('vector-effect', 'non-scaling-stroke')
    .attr('fill', (d) => (d.status === 'Planned' ? 'none' : PALETTE.status.Operating))
    .attr('fill-opacity', 0.8)
    .attr('stroke', (d) => (d.status === 'Planned' ? PALETTE.status.Planned : PALETTE.present.bg))
    .attr('stroke-width', (d) => (d.status === 'Planned' ? 1.3 : 0.8))
    .attr('transform', (d) => `translate(${d.xy}) scale(0.01)`)
    .on('pointermove', (e, d) => showTip(e, siteTip(d)))
    .on('pointerleave', hideTip);

  // --- legends, one per step, cross-faded ----------------------------------
  const gLegend = svg.append('g').attr('transform', `translate(${M.l + 6},${H - LEGEND_H + 26})`);
  const legends = {
    growth: legendGrowth(gLegend.append('g')),
    status: legendStatus(gLegend.append('g')),
    capacity: legendCapacity(gLegend.append('g')),
  };
  Object.values(legends).forEach((g) => g.attr('opacity', 0));

  function ramp(g, id, scale, dom, w) {
    defs.select(`#${id}`).remove();
    const grad = defs.append('linearGradient').attr('id', id);
    d3.range(0, 1.001, 0.05).forEach((t) => {
      grad.append('stop')
        .attr('offset', `${t * 100}%`)
        .attr('stop-color', scale(dom[0] + t * (dom[1] - dom[0])));
    });
    g.append('rect').attr('width', w).attr('height', 11).attr('rx', 2)
      .attr('fill', `url(#${id})`).attr('stroke', PALETTE.present.rule);
  }

  function legendGrowth(g) {
    const w = 240;
    g.append('text').attr('class', 'legend-label').attr('y', -8)
      .text(`Growth vs the national +${meta.national_estab_growth_pct}%`);
    ramp(g, 'story-ramp-growth', growthColor, [-gExtent, gExtent], w);
    g.append('line').attr('x1', w / 2).attr('x2', w / 2).attr('y1', -3).attr('y2', 14)
      .attr('stroke', PALETTE.present.ink).attr('stroke-width', 1.5);
    [['slower', 0, 'start'], ['national trend', w / 2, 'middle'], ['faster', w, 'end']]
      .forEach(([t, x, a]) => g.append('text').attr('class', 'legend-end')
        .attr('x', x).attr('y', 27).attr('text-anchor', a).text(t));
    const hg = g.append('g').attr('transform', `translate(${w + 36},0)`);
    hg.append('rect').attr('width', 16).attr('height', 11)
      .attr('fill', 'url(#story-hatch)').attr('stroke', PALETTE.present.rule);
    hg.append('text').attr('class', 'legend-end').attr('x', 22).attr('y', 10)
      .attr('text-anchor', 'start').text('tiny 2022 base, left out');
    return g;
  }

  function legendStatus(g) {
    g.append('text').attr('class', 'legend-label').attr('y', -8).text('Site status');
    const planned = placed.filter((d) => d.status === 'Planned').length;
    const operating = placed.length - planned;
    [['Planned', planned, 0], ['Operating', operating, 170]].forEach(([k, n, dx]) => {
      const isPlanned = k === 'Planned';
      g.append('path')
        .attr('transform', `translate(${dx + 7},6)`)
        .attr('d', d3.symbol(isPlanned ? d3.symbolCircle : d3.symbolSquare, 110)())
        .attr('fill', isPlanned ? 'none' : PALETTE.status.Operating)
        .attr('stroke', PALETTE.status[k]).attr('stroke-width', 1.6);
      g.append('text').attr('class', 'legend-end').attr('x', dx + 22).attr('y', 10)
        .attr('text-anchor', 'start').text(`${k} · ${fmt(n)} sites`);
    });
    return g;
  }

  function legendCapacity(g) {
    const w = 200;
    g.append('text').attr('class', 'legend-label').attr('y', -8).text('Planned capacity per state');
    ramp(g, 'story-ramp-mw', mwColor, [0, mwColor.domain()[1]], w);
    g.append('text').attr('class', 'legend-end').attr('y', 27).attr('text-anchor', 'start').text('0 MW');
    g.append('text').attr('class', 'legend-end').attr('x', w).attr('y', 27).attr('text-anchor', 'end')
      .text(`${fmt(Math.round(mwColor.domain()[1]))} MW`);

    // Nested circles on one baseline: the only layout that compares AREA (§3).
    const sg = g.append('g').attr('transform', `translate(${w + 50},0)`);
    const refs = [9200, 2000, 200];
    const rMax = radius(refs[0]);
    const baseY = 30;
    // Above the biggest circle, which reaches higher than the ramp beside it.
    sg.append('text').attr('class', 'legend-label').attr('y', baseY - rMax * 2 - 12)
      .text('Site capacity, MW');
    refs.forEach((mw) => {
      const r = radius(mw);
      sg.append('circle').attr('cx', rMax).attr('cy', baseY - r).attr('r', r)
        .attr('fill', 'none').attr('stroke', PALETTE.status.Planned).attr('stroke-width', 1.2);
      sg.append('line').attr('x1', rMax).attr('x2', rMax * 2 + 10)
        .attr('y1', baseY - r * 2).attr('y2', baseY - r * 2)
        .attr('stroke', PALETTE.present.rule).attr('stroke-width', 0.8);
      sg.append('text').attr('class', 'legend-end').attr('x', rMax * 2 + 14)
        .attr('y', baseY - r * 2 + 4).attr('text-anchor', 'start').text(fmt(mw));
    });
    return g;
  }

  // --- tooltips -------------------------------------------------------------
  function stateTip(d) {
    if (!d) return null;
    if (step === 'growth') {
      return `<strong>${d.state_name}</strong>`
        + `${signed(d.estab_growth_pct)}% growth`
        + `<small>${fmt(d.estabs_2022)} → ${fmt(d.estabs_2025)} establishments`
        + `${d.small_base ? '<br>tiny 2022 base: left out of the colour' : ''}</small>`;
    }
    if (step === 'status') {
      return `<strong>${d.state_name}</strong>`
        + `${fmt(d.sites_planned)} planned · ${fmt(d.sites_operating)} operating sites`;
    }
    return `<strong>${d.state_name}</strong>${fmt(d.mw_planned)} MW planned`
      + `<small>${fmt(d.mw_operating)} MW operating today</small>`;
  }

  function siteTip(d) {
    const mw = d.capacity_mw ? `${fmt(d.capacity_mw)} MW` : 'capacity not recorded';
    return `<strong>${d.name}</strong>${d.status} · ${mw}`
      + `<small>${d.company ?? 'operator not recorded'}</small>`;
  }

  function showTip(e, html) {
    if (!html) { hideTip(); return; }
    const box = root.getBoundingClientRect();
    tip.innerHTML = html;
    tip.hidden = false;
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    // Flip to the left of the pointer near the right edge.
    const flip = x > box.width * 0.62;
    tip.style.left = `${flip ? x - tip.offsetWidth - 14 : x + 14}px`;
    tip.style.top = `${Math.max(0, y - tip.offsetHeight - 10)}px`;
  }

  function hideTip() { tip.hidden = true; }

  // --- steps ----------------------------------------------------------------
  function fillFor(d, s) {
    if (!d) return PALETTE.present.noData;
    if (s === 'growth') {
      if (d.small_base) return 'url(#story-hatch)';
      return d.growth_vs_national == null ? PALETTE.present.noData : growthColor(d.growth_vs_national);
    }
    if (s === 'capacity') return mwColor(d.mw_planned || 0);
    return NEUTRAL;
  }

  function scaleFor(d, s) {
    if (s === 'status') return 2.5;
    if (s === 'capacity') return d.capacity_mw ? Math.max(1.6, radius(d.capacity_mw)) : 1.2;
    return 0.01;
  }

  // --- selection, shared with the closing cartogram -------------------------
  let sel = null;

  function dotOpacity(d, s) {
    if (sel && d.state !== sel) return 0.12;
    return s === 'capacity' && !d.capacity_mw ? 0.35 : 0.92;
  }

  function applySelection() {
    statePaths
      .attr('stroke', (f) => (sel && rowOf(f)?.state === sel ? PALETTE.present.ink : 'none'))
      .attr('stroke-width', 2)
      .attr('opacity', (f) => (sel && rowOf(f)?.state !== sel ? 0.4 : 1));
    // The selected state's outline must sit above its neighbours' fills.
    statePaths.filter((f) => rowOf(f)?.state === sel).raise();
    dots.attr('opacity', (d) => dotOpacity(d, step));
    const row = sel ? states.find((d) => d.state === sel) : null;
    selBox.hidden = !row;
    if (row) {
      selBox.querySelector('.map-sel-text').textContent =
        `${row.state_name} selected · also picked on the closing map`;
    }
  }

  store.subscribe((st) => {
    if (st.selectedState === sel) return;   // only react to selection changes
    sel = st.selectedState;
    applySelection();
  });

  const SOURCES = {
    growth: 'Click a state to pick it out; the pick carries to the closing map. '
      + `Source: BLS QCEW, NAICS 518 establishments, ${meta.growth_window}.`,
    status: 'Click a state to pick it out; the pick carries to the closing map. '
      + 'Source: datacentermap.com via ringmast4r/Global-Data-Center-Map.',
    capacity: 'Click a state to pick it out; the pick carries to the closing map. '
      + 'Source: datacentermap.com via ringmast4r/Global-Data-Center-Map (capacity as filed, MW).',
  };

  function setStep(s) {
    if (s === step || !legends[s]) return;
    step = s;
    hideTip();
    source.textContent = SOURCES[s];
    svg.attr('aria-label', {
      growth: `Map of US states coloured by growth in data centre establishments against the national +${meta.national_estab_growth_pct}%`,
      status: `Map of ${fmt(placed.length)} US data centre sites, planned and operating`,
      capacity: `Map of US states coloured by planned megawatts, sites sized by capacity`,
    }[s]);

    const t = svg.transition().duration(DUR).ease(d3.easeCubicInOut);
    statePaths.transition(t).attr('fill', (f) => fillFor(rowOf(f), s));
    gDots.transition(t).attr('opacity', s === 'growth' ? 0 : 1);
    gDots.style('pointer-events', s === 'growth' ? 'none' : null);
    dots.transition(t)
      .attr('transform', (d) => `translate(${d.xy}) scale(${scaleFor(d, s)})`)
      .attr('opacity', (d) => dotOpacity(d, s));
    Object.entries(legends).forEach(([k, g]) => g.transition(t).attr('opacity', k === s ? 1 : 0));
  }

  // --- facts for the slide text --------------------------------------------
  const ranked = states.filter((d) => !d.small_base && d.growth_vs_national != null)
    .sort((a, b) => d3.descending(a.growth_vs_national, b.growth_vs_national));
  const byMW = [...states].sort((a, b) => d3.descending(a.mw_planned, b.mw_planned));
  const top2MW = byMW.slice(0, 2);
  const topGrowth10 = new Set(ranked.slice(0, 10).map((d) => d.state));
  const both = byMW.slice(0, 10).filter((d) => topGrowth10.has(d.state));
  const planned = placed.filter((d) => d.status === 'Planned').length;

  const facts = {
    'national-growth': `+${meta.national_estab_growth_pct}%`,
    'growth-window': meta.growth_window,
    'top-growth': listOf(ranked.slice(0, 3).map((d) => d.state_name)),
    'site-count': fmt(placed.length),
    'planned-count': fmt(planned),
    'operating-count': fmt(placed.length - planned),
    'planned-mw': fmt(Math.round(meta.total_planned_mw)),
    'operating-mw': fmt(Math.round(meta.total_operating_mw)),
    'top-mw': listOf(top2MW.map((d) => d.state_name)),
    'top-mw-share': shareWords(d3.sum(top2MW, (d) => d.mw_planned) / d3.sum(states, (d) => d.mw_planned)),
    both: listOf(both.map((d) => d.state_name)),
  };
  document.querySelectorAll('[data-fact]').forEach((node) => {
    const v = facts[node.dataset.fact];
    if (v) node.textContent = v;
  });
  // A sentence about states high on both lists only makes sense if there are any.
  document.querySelectorAll('[data-if-fact]').forEach((node) => {
    node.hidden = !facts[node.dataset.ifFact];
  });

  setStep('growth');
  return { setStep };
}

function signed(v) {
  if (v == null || Number.isNaN(v)) return 'n/a';
  return (v > 0 ? '+' : '') + d3.format('.1f')(v);
}

function listOf(names) {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** 0.41 -> "two fifths". Falls back to a percentage when no fraction is close. */
function shareWords(p) {
  const words = [[1 / 4, 'a quarter'], [1 / 3, 'a third'], [2 / 5, 'two fifths'],
    [1 / 2, 'half'], [3 / 5, 'three fifths'], [2 / 3, 'two thirds'], [3 / 4, 'three quarters']];
  const [frac, w] = words.reduce((a, b) => (Math.abs(b[0] - p) < Math.abs(a[0] - p) ? b : a));
  return Math.abs(frac - p) < 0.025 ? w : `${Math.round(p * 100)}%`;
}
