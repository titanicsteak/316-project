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
 * @param {number|null} o.nextYear year the travel button goes to (null hides it)
 * @param {string} o.place        town name for the eyebrow line
 * @param {object} o.colors       { panel, ink, dim, rule, accent, accentInk }
 * @param {Function} o.onTravel   called when the travel button is clicked
 */
export function createPlaceholderBoard({ year, nextYear, place, colors, onTravel }) {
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
  let hover = null;          // 'slot' | 'travel' | null
  let onChange = () => {};

  const SLOT = { x: 48, y: 232, w: BOARD_W - 96, h: 470 };
  const BTN_H = 78;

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

    // The reserved slot. Hovering it lights it up, so the reader learns the
    // board answers the pointer before there is anything on it.
    const on = hover === 'slot';
    g.append('rect')
      .attr('x', SLOT.x).attr('y', SLOT.y).attr('width', SLOT.w).attr('height', SLOT.h)
      .attr('rx', 10)
      .attr('fill', on ? C.accent : 'none').attr('fill-opacity', on ? 0.14 : 0)
      .attr('stroke', on ? C.accent : C.rule).attr('stroke-width', 3)
      .attr('stroke-dasharray', '18 12');
    g.append('text')
      .attr('x', SLOT.x + SLOT.w / 2).attr('y', SLOT.y + SLOT.h / 2 - 10)
      .attr('text-anchor', 'middle')
      .attr('fill', on ? C.ink : C.dim).attr('font-family', MONO).attr('font-size', 30)
      .attr('letter-spacing', 4)
      .text('[ CHART SLOT ]');
    g.append('text')
      .attr('x', SLOT.x + SLOT.w / 2).attr('y', SLOT.y + SLOT.h / 2 + 34)
      .attr('text-anchor', 'middle')
      .attr('fill', C.dim).attr('font-size', 21)
      .text(on ? 'Pointer received. Nothing to show yet.' : 'Hover here to test the board');
    hotspots.push({ x: SLOT.x, y: SLOT.y, w: SLOT.w, h: SLOT.h, hover: () => setHover('slot') });

    if (nextYear) {
      const label = `TRAVEL TO ${nextYear}  →`;
      const w = label.length * 17 + 80;
      const x = BOARD_W - 48 - w;
      const y = BOARD_H - 48 - BTN_H;
      const hot = hover === 'travel';
      g.append('rect')
        .attr('x', x).attr('y', y).attr('width', w).attr('height', BTN_H).attr('rx', 10)
        .attr('fill', hot ? C.ink : C.accent)
        .attr('stroke', C.accent).attr('stroke-width', 3);
      g.append('text')
        .attr('x', x + w / 2).attr('y', y + BTN_H / 2 + 11).attr('text-anchor', 'middle')
        .attr('fill', hot ? C.panel : C.accentInk)
        .attr('font-family', MONO).attr('font-size', 30).attr('font-weight', 700)
        .attr('letter-spacing', 2)
        .text(label);
      hotspots.push({
        x, y, w, h: BTN_H,
        hover: () => setHover('travel'),
        click: () => onTravel?.(),
      });

      g.append('text')
        .attr('x', 48).attr('y', BOARD_H - 48 - BTN_H / 2 + 8)
        .attr('fill', C.dim).attr('font-size', 22)
        .text(`Done here? The road keeps going, ${nextYear - year} more years.`);
    }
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
