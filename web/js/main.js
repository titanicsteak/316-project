/**
 * Screen machine and the jumps between them.
 *
 * Screen 1 is the start screen: five scroll-snapped slides (title, then a
 * sticky map shown one layer at a time, then the button). After that the reader
 * travels down one road three times, each further into the future and each
 * worse than the last:
 *
 *   2026 --25y--> 2051 garden --25y--> 2076 sprawl --50y--> 2126 wasteland
 *
 * Every level ends at a live billboard, and every billboard is a real chart:
 * 2051 carries the electricity projection, 2076 the 2026 site map, 2126 the
 * companies chart. Each level is built the first time it is visited and kept.
 *
 * The year is never more than a glance away. A fixed rail across the top of
 * both screens shows all four stops with the current one lit, so the reader
 * always knows when they are standing even after the warp has faded.
 */

import { checkContrast } from './palette.js?v=24';
import { createStoryMap } from './viz/storyMap.js?v=24';
import { createHexStory } from './viz/hexmap.js?v=24';
import { createBoardChart, leadingCompany } from './viz/companies.js?v=24';
// Versioned so a browser holding an older copy is forced to refetch. Bump the
// number everywhere it appears (index.html, here, level.js, and every import
// of palette.js) whenever any of these files change. A module left
// unversioned stays cached, and if a newer file needs something it lacks the
// whole module graph fails and no chart draws. Every importer of a module must
// use the same query string, or the browser loads two separate copies.
import { createEnergyBoard } from './viz/energy.js?v=24';
import { createWasteBoard } from './viz/waste.js?v=24';
import { createLevel } from './world/level.js?v=24';
import { THEMES } from './world/themes.js?v=24';

const el = (id) => document.getElementById(id);

const PRESENT_YEAR = 2026;
const PRESENT_BG = '#0E1116';

/**
 * The road, in order. Each level owns its year, its world, its billboard and
 * its era strip.
 *
 * `header` is the plank bolted over each billboard, and it is the voice of the
 * company that owns the town: awards in 2051, zero-waste leadership in 2076
 * while the water is rationed, and in 2126, with a population of zero, "look
 * how great we were 100 years back". It gets more pleased with itself as the
 * place empties out, and that is the joke.
 *
 * The charts underneath never join in. The letterhead line along the top of
 * each board brags in the same voice, because it is the company's stationery,
 * but every title, number, caption and source line is literal. The world
 * lies; the data does not.
 *
 * `era` is the in-world furniture: the numbers painted on the welcome sign and
 * run along the bottom of the HUD. They are FICTION and the UI says so out
 * loud. Only the billboards carry data. Keeping the invented numbers visually
 * separate from the charted ones is the whole reason the era strip is styled
 * like a roadside sign and not like a chart.
 */
const LEVELS = [
  {
    year: 2051,
    theme: THEMES.garden,
    place: (co) => `${co} Green Campus`,
    makeBoard: (L, co) => createEnergyBoard({
      year: L.year, place: L.place(co), colors: L.theme.board.colors,
    }),
    header: 'YOUR GREENEST NEIGHBOUR · ELEVEN AWARDS AND COUNTING',
    prompt: 'The board is live. Hover the line, press the buttons painted on it.',
    era: {
      pop: '48,210',
      water: '$0.92 / m³',
      heat: '41 °C',
      note: 'Campus tours every Saturday · everyone welcome',
    },
  },
  {
    year: 2076,
    theme: THEMES.sprawl,
    place: (co) => `${co} Industrial Corridor`,
    makeBoard: (L, co) => createWasteBoard({
      year: L.year, place: L.place(co), colors: L.theme.board.colors,
    }),
    header: 'ZERO-WASTE LEADERSHIP · TWELVE YEARS RUNNING',
    prompt: 'The board is live. Hover the sites, press the buttons painted on it.',
    era: {
      pop: '3,117',
      water: '$14.60 / m³',
      heat: '47 °C',
      note: 'Water ration in effect · thank you for conserving',
    },
  },
  {
    year: 2126,
    theme: THEMES.wasteland,
    chart: true,
    place: (co) => `${co} Data Center Town`,
    header: 'LOOK HOW GREAT WE WERE 100 YEARS BACK',
    prompt: 'The board is live. Hover it, click the buttons on it.',
    era: {
      pop: '0',
      water: 'not for sale',
      heat: '53 °C',
      note: 'Celebrating one hundred years of service · office unstaffed',
    },
  },
];

/** The welcome sign at the roadside, built from the same era strip. */
function signFor(L, co) {
  const name = L.place(co).toUpperCase();
  return `WELCOME TO\n${name}\n\nPOP. ${L.era.pop}\nWATER ${L.era.water.toUpperCase()}`;
}

const screens = {
  present: el('screen-present'),
  future: el('screen-future'),
  after: el('screen-after'),
};

/** Show exactly one screen. Three of them now, so this stops being ad hoc. */
function showScreen(name) {
  Object.entries(screens).forEach(([k, node]) => {
    node.classList.toggle('is-active', k === name);
  });
  document.body.dataset.screen = name;
  // On <html> too: scroll snapping lives on the root scroller, and only the
  // slides on the start screen should snap.
  document.documentElement.dataset.screen = name;
}

const built = new Map();     // level index -> { world, canvas }
let current = -1;            // -1 is the present
let leader = null;
let busy = false;

// The billboard prompt fades after the reader has stood by the board this long.
const PROMPT_SECONDS = 5;

/** Fade the billboard prompt in or out (the CSS handles the fade). */
function setPrompt(show) {
  const p = el('billboard-prompt');
  if (show) {
    p.hidden = false;
    p.classList.remove('is-gone');
  } else if (!p.hidden) {
    p.classList.add('is-gone');
  }
}

/**
 * The controls hint gets out of the way the moment the reader has
 * demonstrably got it, but it does not leave.
 *
 * It opens in the middle of the screen on the first road. After about two
 * seconds of movement - roughly twenty paces - or on reaching the board,
 * whichever comes first, it docks in the bottom-right corner and stays there
 * for 2076 and 2126, so "click the billboard" is always a glance away without
 * ever sitting over a chart.
 */
const HINT_METRES = 20;
const HINT_SECONDS = 4;
let walkedDist = 0;
let walkedTime = 0;
let hintDocked = false;

function onWalk(dt, metres = 0) {
  if (hintDocked) return;
  walkedDist += metres;
  walkedTime += dt;
  if (walkedDist >= HINT_METRES || walkedTime >= HINT_SECONDS) dockHint();
}

/** Also docked on reaching the board, so it never sits over the chart. */
function dockHint() {
  if (hintDocked) return;
  hintDocked = true;
  el('controls-hint').classList.add('is-docked');
}

/**
 * On each arrival: centred until the reader has been taught once, docked
 * from then on. Going back to 2026 and returning keeps it docked.
 */
function resetHint() {
  walkedDist = 0;
  walkedTime = 0;
  el('controls-hint').classList.toggle('is-docked', hintDocked);
}

init();

async function init() {
  // Logged rather than asserted: a failing pair should be visible in the
  // console at the Judge step, not swallowed.
  console.table(checkContrast());

  const storyMap = await createStoryMap(el('map-root'));
  setupSlides(screens.present, storyMap);
  leader = await leadingCompany();

  buildRail();
  markRail(-1);
  document.body.dataset.screen = 'present';
  document.documentElement.dataset.screen = 'present';

  el('btn-leap').addEventListener('click', () => travelTo(0));
  el('btn-goto').addEventListener('click', () => built.get(current)?.world.goToBoard());
  el('btn-travel').addEventListener('click', () => travelTo(current + 1));
  el('btn-after').addEventListener('click', goAfter);
  el('btn-restart').addEventListener('click', goPresent);

  // The closing screen is built once, up front: it is the last beat of the
  // story and it must not make the reader wait at the end of the road.
  const hexStory = await createHexStory(el('hex-root'));
  setupSlides(screens.after, hexStory);
}

/**
 * The slides on the start and closing screens. Whichever slide crosses the
 * middle of the viewport is the current one: it lights its dot in the side
 * nav, and if it is one of the map slides it tells that screen's sticky map
 * which layer to show.
 */
function setupSlides(screen, storyMap) {
  const slides = [...screen.querySelectorAll('.slide')];
  const nav = screen.querySelector('.slide-dots');
  const dots = slides.map((slide, n) => {
    const b = document.createElement('button');
    b.className = 'slide-dot';
    b.type = 'button';
    b.setAttribute('aria-label', `Slide ${n + 1}: ${slide.dataset.label}`);
    b.title = slide.dataset.label;
    b.addEventListener('click', () => slide.scrollIntoView({ behavior: 'smooth' }));
    nav.appendChild(b);
    return b;
  });

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const n = slides.indexOf(e.target);
      dots.forEach((d, k) => {
        d.classList.toggle('is-on', k === n);
        if (k === n) d.setAttribute('aria-current', 'step');
        else d.removeAttribute('aria-current');
      });
      // `is-current` starts a slide's staged reveal; leaving resets it, so
      // coming back plays it again rather than showing everything at once.
      slides.forEach((s, k) => s.classList.toggle('is-current', k === n));
      if (e.target.dataset.step) storyMap.setStep(e.target.dataset.step);
    });
  }, { rootMargin: '-50% 0px -50% 0px' });
  slides.forEach((s) => observer.observe(s));
}

/** Build a level once: its board, its canvas, its world. */
async function buildLevel(i) {
  if (built.has(i)) return built.get(i);
  const L = LEVELS[i];
  const next = LEVELS[i + 1];

  const chart = L.chart
    ? await createBoardChart()
    : await L.makeBoard(L, leader.company);

  // Every board's SVG stays in the DOM so it can be serialised for the texture
  // and still be reached by a screen reader. Only the level you are standing
  // in should be reachable, though: without this the three boards all answer
  // at once and a screen reader reads 2051's chart while you are in 2126.
  const holder = document.createElement('div');
  holder.className = 'board-slot';
  holder.dataset.level = String(i);
  holder.hidden = true;
  holder.appendChild(chart.node);
  el('board-source').appendChild(holder);

  const canvas = document.createElement('canvas');
  canvas.className = 'world';
  canvas.hidden = true;
  el('world-host').appendChild(canvas);

  const world = createLevel(canvas, {
    theme: L.theme,
    board: chart,
    signText: signFor(L, leader.company),
    headerText: L.header,
    onWalk,
  });
  const entry = { world, canvas, holder, used: false, prompted: false, promptTimer: 0 };

  canvas.addEventListener('billboard-proximity', (e) => {
    if (current !== i) return;
    if (e.detail.near) dockHint();
    clearTimeout(entry.promptTimer);
    // The nudge is done once the board has been clicked, or once the reader
    // has stood by it for PROMPT_SECONDS and has clearly seen it.
    const show = e.detail.near && !entry.used && !entry.prompted;
    setPrompt(show);
    if (show) {
      entry.promptTimer = setTimeout(() => {
        entry.prompted = true;
        if (current === i) setPrompt(false);
      }, PROMPT_SECONDS * 1000);
    }
  });

  // Using the board opens the way on: the travel button takes the
  // bottom-centre slot and stays there for the rest of this visit.
  canvas.addEventListener('board-click', () => {
    if (current !== i) return;
    entry.used = true;
    clearTimeout(entry.promptTimer);
    setPrompt(false);
    // Reading the last board is what earns the ending, so the way out of the
    // story only appears once the reader has actually used it.
    el(next ? 'btn-travel' : 'btn-after').hidden = false;
    el('btn-goto').hidden = true;
  });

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
    const entry = await building;
    const { world, canvas } = entry;
    // Each visit starts fresh: click the board again, see the nudge again.
    entry.used = false;
    entry.prompted = false;
    clearTimeout(entry.promptTimer);

    const prev = built.get(current);
    if (prev) { prev.world.stop(); prev.canvas.hidden = true; prev.holder.hidden = true; }
    entry.holder.hidden = false;

    current = i;
    showLevelHud(i);
    showScreen('future');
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
  markRail(i);
  // Only the first road is taught centre-screen; after that the panel waits
  // in the corner.
  resetHint();
  el('hud-place').textContent = L.place(leader.company);
  el('billboard-prompt').textContent = L.prompt;
  el('billboard-prompt').hidden = true;
  el('billboard-prompt').classList.remove('is-gone');
  const travel = el('btn-travel');
  travel.hidden = true;
  el('btn-after').hidden = true;
  el('btn-goto').hidden = false;
  if (next) travel.textContent = `Travel to ${next.year} →`;
}

function goPresent() {
  stopWorld();
  current = -1;
  showScreen('present');
  markRail(-1);
  window.scrollTo({ top: 0 });
}

/**
 * The end of the road, which is the beginning of it: back in 2026, with the
 * hundred years behind you marked as the guess it was and the part that is
 * still undecided on screen.
 */
function goAfter() {
  stopWorld();
  current = -1;
  showScreen('after');
  markRail(-1);
  window.scrollTo({ top: 0 });
}

function stopWorld() {
  const lvl = built.get(current);
  if (lvl) { lvl.world.stop(); lvl.canvas.hidden = true; lvl.holder.hidden = true; }
}

/* ------------------------------------------------------------------ the rail
 * Four stops, always on screen, always clickable. This is the answer to the
 * reader losing track of when they are: the warp year is a moment, the rail
 * is permanent.
 */

const STOPS = [{ year: PRESENT_YEAR, label: 'today' }]
  .concat(LEVELS.map((L) => ({ year: L.year, label: `+${L.year - PRESENT_YEAR}y` })));

function buildRail() {
  const rail = el('timerail');
  rail.innerHTML = '';
  STOPS.forEach((stop, n) => {
    const i = n - 1;                      // -1 is the present
    const b = document.createElement('button');
    b.className = 'rail-stop';
    b.dataset.index = String(i);
    b.innerHTML = `<span class="rail-year">${stop.year}</span>`
      + `<span class="rail-label">${stop.label}</span>`;
    b.addEventListener('click', () => {
      if (i < 0) { if (current !== -1) goPresent(); return; }
      if (i !== current) travelTo(i);
    });
    rail.appendChild(b);
    if (n < STOPS.length - 1) {
      const tick = document.createElement('span');
      tick.className = 'rail-tick';
      tick.setAttribute('aria-hidden', 'true');
      rail.appendChild(tick);
    }
  });
}

/** Light the stop you are standing on and dim the rest. */
function markRail(i) {
  el('timerail').querySelectorAll('.rail-stop').forEach((b) => {
    const at = Number(b.dataset.index) === i;
    b.classList.toggle('is-now', at);
    if (at) b.setAttribute('aria-current', 'date');
    else b.removeAttribute('aria-current');
  });
  const now = i < 0 ? PRESENT_YEAR : LEVELS[i].year;
  el('timerail').dataset.year = String(now);
  // The era strip under the rail. Blank in the present, because the present
  // is the one year on this road we are not making up.
  const strip = el('erastrip');
  if (i < 0) {
    strip.hidden = true;
    strip.innerHTML = '';
    return;
  }
  const e = LEVELS[i].era;
  strip.hidden = false;
  // The tag is not decoration. These numbers sit in the same band as the real
  // ones on the boards, and without it a reader has no way to tell a town the
  // story made up from a figure somebody measured.
  strip.innerHTML = '<span class="era-tag">imagined</span>'
    + [['pop.', e.pop], ['water', e.water], ['august high', e.heat]]
      .map(([k, v]) => `<span class="era-item"><b>${k}</b> ${v}</span>`).join('')
    + `<span class="era-note">${e.note}</span>`;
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
    // The counter stops here and the destination year is held, big, for long
    // enough to actually read before the world appears behind it. Without the
    // hold the year flickered past and readers arrived not knowing when they
    // were, which is the whole thing this piece is about.
    const HOLD = 900;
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
      yearEl.style.opacity = 1;
      // Grows as it settles, so the last year reads as an arrival, not as one
      // more frame of the counter.
      yearEl.style.transform = `scale(${1 + 0.22 * d3.easeCubicOut(p)})`;

      if (p < 1) { requestAnimationFrame(tick); return; }

      yearEl.classList.add('is-landed');
      setTimeout(() => {
        warp.classList.remove('is-on');
        yearEl.classList.remove('is-landed');
        yearEl.style.transform = '';
        resolve();
      }, HOLD);
    }
    requestAnimationFrame(tick);
  });
}
