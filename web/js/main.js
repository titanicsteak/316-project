/**
 * Screen machine and the jumps between them.
 *
 * Screen 1 is the start screen: the map, and a button. After that the reader
 * travels down one road three times, each further into the future and each
 * worse than the last:
 *
 *   2026 --25y--> 2051 garden --25y--> 2076 sprawl --50y--> 2126 wasteland
 *
 * Every level ends at a live billboard. 2051 and 2076 carry blank placeholder
 * boards (charts still to come) with a travel button on them; 2126 carries the
 * companies chart. Each level is built the first time it is visited and kept.
 */

import { checkContrast } from './palette.js';
import { renderMap } from './viz/map.js';
import { createBoardChart, leadingCompany } from './viz/companies.js';
import { createPlaceholderBoard } from './viz/placeholderBoard.js';
import { createLevel } from './world/level.js';
import { THEMES } from './world/themes.js';

const el = (id) => document.getElementById(id);

const PRESENT_YEAR = 2026;
const PRESENT_BG = '#0E1116';

/** The road, in order. `chart` marks the level that hangs the real chart. */
const LEVELS = [
  {
    year: 2051,
    theme: THEMES.garden,
    place: (co) => `${co} Green Campus`,
    sign: (co) => `WELCOME TO\n${co.toUpperCase()}\nGREEN CAMPUS\n\nPOP. 48,210`,
    header: 'COMMUNITY NOTICE BOARD · EST. 2051',
    prompt: 'This board is live. Hover it, then take the button on it to travel on.',
  },
  {
    year: 2076,
    theme: THEMES.sprawl,
    place: (co) => `${co} Industrial Corridor`,
    sign: (co) => `${co.toUpperCase()}\nINDUSTRIAL CORRIDOR\nAUTHORIZED PERSONNEL\n\nPOP. 3,117`,
    header: 'QUARTERLY CAPACITY REPORT · 2076',
    prompt: 'This board is live. Hover it, then take the button on it to travel on.',
  },
  {
    year: 2126,
    theme: THEMES.wasteland,
    chart: true,
    place: (co) => `${co} Data Center Town`,
    sign: (co) => `WELCOME TO\n${co.toUpperCase()}\nDATA CENTER TOWN\n\nPOP. 0`,
    header: 'LOOK AT OUR STATS FROM 100 YEARS BACK',
    prompt: 'The board is live. Hover it, click the buttons on it.',
  },
];

const screens = {
  present: el('screen-present'),
  future: el('screen-future'),
};

const built = new Map();     // level index -> { world, canvas }
let current = -1;            // -1 is the present
let leader = null;
let busy = false;

init();

async function init() {
  // Logged rather than asserted: a failing pair should be visible in the
  // console at the Judge step, not swallowed.
  console.table(checkContrast());

  await renderMap(el('map-root'));
  leader = await leadingCompany();

  el('btn-leap').addEventListener('click', () => travelTo(0));
  el('btn-back').addEventListener('click', goPresent);
  el('btn-goto').addEventListener('click', () => built.get(current)?.world.goToBoard());
  el('btn-travel').addEventListener('click', () => travelTo(current + 1));
}

/** Build a level once: its board, its canvas, its world. */
async function buildLevel(i) {
  if (built.has(i)) return built.get(i);
  const L = LEVELS[i];
  const next = LEVELS[i + 1];

  const chart = L.chart
    ? await createBoardChart()
    : createPlaceholderBoard({
      year: L.year,
      nextYear: next?.year ?? null,
      place: L.place(leader.company),
      colors: L.theme.board.colors,
      onTravel: () => travelTo(i + 1),
    });
  el('board-source').appendChild(chart.node);

  const canvas = document.createElement('canvas');
  canvas.className = 'world';
  canvas.hidden = true;
  el('world-host').appendChild(canvas);

  const world = createLevel(canvas, {
    theme: L.theme,
    board: chart,
    signText: L.sign(leader.company),
    headerText: L.header,
  });

  canvas.addEventListener('billboard-proximity', (e) => {
    if (current !== i) return;
    el('billboard-prompt').hidden = !e.detail.near;
    // Once the reader has reached the board, the way on stays open.
    if (e.detail.near && next) el('btn-travel').hidden = false;
  });

  const entry = { world, canvas };
  built.set(i, entry);
  return entry;
}

async function travelTo(i) {
  if (busy || !LEVELS[i]) return;
  busy = true;
  const from = current < 0 ? { year: PRESENT_YEAR, color: PRESENT_BG } : {
    year: LEVELS[current].year, color: LEVELS[current].theme.sky,
  };
  const L = LEVELS[i];

  try {
    // Build the next level while the warp runs, so it is painted on arrival.
    const building = buildLevel(i);
    await runWarp({
      fromYear: from.year, toYear: L.year,
      fromColor: from.color, toColor: L.theme.warp.color, streak: L.theme.warp.streak,
    });
    const { world, canvas } = await building;

    const prev = built.get(current);
    if (prev) { prev.world.stop(); prev.canvas.hidden = true; }

    current = i;
    showLevelHud(i);
    screens.present.classList.remove('is-active');
    screens.future.classList.add('is-active');
    screens.future.dataset.theme = L.theme.key;
    canvas.hidden = false;
    world.reset();
    world.resize();
    world.start();
  } finally {
    busy = false;
  }
}

function showLevelHud(i) {
  const L = LEVELS[i];
  const next = LEVELS[i + 1];
  el('hud-year').textContent = L.year;
  el('hud-place').textContent = L.place(leader.company);
  el('billboard-prompt').textContent = L.prompt;
  el('billboard-prompt').hidden = true;
  const travel = el('btn-travel');
  travel.hidden = true;
  if (next) travel.textContent = `Travel to ${next.year} →`;
}

function goPresent() {
  const lvl = built.get(current);
  if (lvl) { lvl.world.stop(); lvl.canvas.hidden = true; }
  current = -1;
  screens.future.classList.remove('is-active');
  screens.present.classList.add('is-active');
  window.scrollTo({ top: 0 });
}

/**
 * The time jump. A canvas of streaks while the year counter runs from one
 * year to the next and the colour bleeds into the destination's sky.
 */
function runWarp({ fromYear, toYear, fromColor, toColor, streak }) {
  return new Promise((resolve) => {
    const warp = el('warp');
    const canvas = el('warp-canvas');
    const yearEl = el('warp-year');
    const ctx = canvas.getContext('2d');

    const DURATION = 2400;
    const dpr = Math.min(window.devicePixelRatio, 2);
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;

    const streaks = Array.from({ length: 420 }, () => ({
      a: Math.random() * Math.PI * 2,
      r: Math.random() * 60,
      v: 2 + Math.random() * 11,
      w: 0.6 + Math.random() * 2.4,
    }));

    yearEl.textContent = fromYear;
    warp.classList.add('is-on');
    const t0 = performance.now();
    const tint = d3.interpolateRgb(fromColor, toColor);

    function tick(now) {
      const p = Math.min(1, (now - t0) / DURATION);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;

      ctx.fillStyle = tint(d3.easeCubicIn(p));
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = `rgba(${streak},${0.1 + 0.6 * Math.sin(p * Math.PI)})`;
      streaks.forEach((s) => {
        s.r += s.v * (1 + p * 9);
        if (s.r > Math.hypot(cx, cy)) { s.r = 0; s.a = Math.random() * Math.PI * 2; }
        const x1 = cx + Math.cos(s.a) * s.r;
        const y1 = cy + Math.sin(s.a) * s.r;
        const len = 14 + p * 190;
        ctx.lineWidth = s.w * dpr;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(cx + Math.cos(s.a) * (s.r + len), cy + Math.sin(s.a) * (s.r + len));
        ctx.stroke();
      });

      yearEl.textContent = Math.round(fromYear + (toYear - fromYear) * d3.easeCubicInOut(p));
      yearEl.style.opacity = p < 0.9 ? 1 : (1 - p) * 10;

      if (p < 1) { requestAnimationFrame(tick); return; }
      warp.classList.remove('is-on');
      resolve();
    }
    requestAnimationFrame(tick);
  });
}
