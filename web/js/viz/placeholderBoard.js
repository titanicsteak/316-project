/**
 * A blank, interactive billboard: a reserved slot for a chart that has not
 * been built yet.
 *
 * It speaks exactly the same interface as the real chart board in
 * companies.js ({ node, width, height, hit, leave, onRedraw }), so a level
 * cannot tell the difference. Dropping a real chart in later means swapping
 * this for a chart module with that same shape; nothing in the world changes.
 *
 * Like the real chart, everything lives in one SVG with inline presentation
 * attributes (external CSS does not survive being painted onto a texture),
 * and interaction is a list of hotspot rectangles hit-tested by arithmetic.
 */

export const BOARD_W = 1600;
export const BOARD_H = 900;

const MONO = '"Courier New", monospace';
const SANS = 'Inter, "Helvetica Neue", Arial, sans-serif';

/**
 * @param {object} o
 * @param {number} o.year         the year this board is posted in
 * @param {string} o.place        town name for the eyebrow line
 * @param {object} o.colors       { panel, ink, dim, rule, accent, accentInk }
 */
export function createPlaceholderBoard({ year, place, colors }) {
  const C = colors;
  const svg = d3.create('svg')
    .attr('xmlns', 'http://www.w3.org/2000/svg')
    .attr('width', BOARD_W).attr('height', BOARD_H)
    .attr('viewBox', `0 0 ${BOARD_W} ${BOARD_H}`)
    .attr('role', 'img')
    .attr('font-family', SANS);

  svg.append('title').text(`Public notice board, ${year}. Chart coming soon.`);
  const g = svg.append('g');

  let hotspots = [];
  let hover = null;          // 'slot' | null
  let clicked = false;
  let onChange = () => {};

  const SLOT = { x: 48, y: 232, w: BOARD_W - 96, h: 600 };

  function draw() {
    hotspots = [];
    g.selectAll('*').remove();

    g.append('rect').attr('width', BOARD_W).attr('height', BOARD_H).attr('fill', C.panel);

    g.append('text')
      .attr('x', 48).attr('y', 58)
      .attr('fill', C.dim).attr('font-family', MONO).attr('font-size', 20)
      .attr('letter-spacing', 3)
      .text(`${place.toUpperCase()} · PUBLIC NOTICE BOARD · POSTED ${year}`);

    g.append('text')
      .attr('x', 48).attr('y', 128)
      .attr('fill', C.ink).attr('font-size', 52).attr('font-weight', 650)
      .text('Chart coming soon');

    g.append('text')
      .attr('x', 48).attr('y', 182)
      .attr('fill', C.dim).attr('font-size', 24)
      .text(`This board is live. The chart for ${year} will be posted in the slot below.`);

    // The reserved slot. Hovering lights it up and clicking marks it, so the
    // reader learns the board answers the pointer before there is a chart.
    const on = hover === 'slot';
    g.append('rect')
      .attr('x', SLOT.x).attr('y', SLOT.y).attr('width', SLOT.w).attr('height', SLOT.h)
      .attr('rx', 10)
      .attr('fill', on || clicked ? C.accent : 'none')
      .attr('fill-opacity', clicked ? 0.2 : (on ? 0.12 : 0))
      .attr('stroke', on || clicked ? C.accent : C.rule).attr('stroke-width', 3)
      .attr('stroke-dasharray', '18 12');
    g.append('text')
      .attr('x', SLOT.x + SLOT.w / 2).attr('y', SLOT.y + SLOT.h / 2 - 10)
      .attr('text-anchor', 'middle')
      .attr('fill', on || clicked ? C.ink : C.dim).attr('font-family', MONO).attr('font-size', 30)
      .attr('letter-spacing', 4)
      .text('[ CHART SLOT ]');
    let hint = 'Click here to test the board';
    if (clicked) hint = 'Click received. The chart will go here.';
    else if (on) hint = 'Click to test the board';
    g.append('text')
      .attr('x', SLOT.x + SLOT.w / 2).attr('y', SLOT.y + SLOT.h / 2 + 34)
      .attr('text-anchor', 'middle')
      .attr('fill', C.dim).attr('font-size', 21)
      .text(hint);
    hotspots.push({
      x: SLOT.x, y: SLOT.y, w: SLOT.w, h: SLOT.h,
      hover: () => setHover('slot'),
      click: () => { if (!clicked) { clicked = true; draw(); onChange(); } },
    });
  }

  function setHover(h) {
    if (hover === h) return;
    hover = h;
    draw();
    onChange();
  }

  draw();

  return {
    node: svg.node(),
    width: BOARD_W,
    height: BOARD_H,

    hit(px, py, kind) {
      const found = [...hotspots].reverse().find((h) =>
        px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h);
      if (!found) {
        if (kind === 'move') setHover(null);
        return false;
      }
      if (kind === 'click' && found.click) { found.click(); return true; }
      if (kind === 'move' && found.hover) found.hover();
      return Boolean(found.click);
    },

    leave() { setHover(null); },

    onRedraw(fn) { onChange = fn; fn(); },
  };
}
