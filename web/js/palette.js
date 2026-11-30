/**
 * One palette for the whole piece, so the two screens read as one system.
 *
 * Checklist §7 (colour & colormaps) drove every choice here:
 *
 *  - Growth against the national average is a SIGNED quantity with a
 *    meaningful zero, so it gets a DIVERGING ramp anchored exactly on zero
 *    with a symmetric domain. Not a sequential ramp, not a categorical one.
 *  - Planned capacity in MW is unsigned and badly right-skewed (one site is
 *    9,200 MW, the median is 120), so the SKEW IS HANDLED IN THE DOMAIN with
 *    a square-root scale, not by bending the palette.
 *  - No rainbow / jet anywhere.
 *  - Build status is nominal with two levels, so it gets two distinct hues
 *    AND a distinct shape AND a distinct fill style, never colour alone (§6).
 *
 * Red-Blue is the diverging ramp because it survives deuteranopia and
 * protanopia: both forms keep the red and blue ends apart, which is not true
 * of red-green. Checked in-browser with CDP vision emulation.
 */

/**
 * The colour dictionary, built from the data up. Single amounts (TWh,
 * tonnes, facility counts) are already carried by length or position, so they
 * get NO hue. Colour is spent only where it has to distinguish something, and
 * each hue keeps one meaning on every screen and every board:
 *
 *   planned    orange      a planned site; the planned totals on screen
 *   operating  blue        a built, operating site
 *   power      purples     how much power: MW shading on the map and the
 *                          hexmap, and the electricity line on the 2051 board
 *   cost       vermillion  the bad part: waste sent to landfill, and the
 *                          2126 ownership board
 *
 * Everything else is neutral: the board's own ink and greys. SELECTION IS
 * NEVER A HUE - a picked mark gets an ink outline and the rest dim. Page
 * controls keep the amber accent (css --control).
 *
 * Planned and operating are the spine of the story (93% is still unbuilt),
 * so no other two-way split borrows that pair: diverted waste is neutral, not
 * blue, because "diverted" does not mean "operating".
 *
 * The three hues drawn together on the map - purple shading, orange rings,
 * blue squares - were picked to stay apart, including under deuteranopia and
 * protanopia. The growth view's red/blue ramp does share a blue with the
 * operating squares, so those squares carry a dark casing (map.js).
 */
const DATA = {
  planned: '#E69F00',    // Okabe-Ito orange
  operating: '#0072B2',  // Okabe-Ito blue
  power: '#54278F',      // Purples, 8th of 9: lines and text on light paper
  powerPale: '#BCBDDC',  // Purples, 4th of 9: a part of the same total
  cost: '#D55E00',       // Okabe-Ito vermillion
};

export const PALETTE = {
  data: DATA,

  // --- sequential: how much power --------------------------------------------
  // The same ramp wherever MW is shaded, so the start screen and the closing
  // hexmap cannot disagree about what a shade means.
  power: (t) => d3.interpolatePurples(t),

  // --- diverging: growth relative to the national trend --------------------
  // d3.interpolateRdBu runs blue -> red, so we read it backwards: red = above
  // the national average (building faster), blue = below it.
  diverging: (t) => d3.interpolateRdBu(1 - t),
  divergingName: 'RdBu, reversed',

  // --- nominal: build status -----------------------------------------------
  // Straight from the dictionary. Orange and blue are also the pair furthest apart
  // under both common forms of colour-vision deficiency.
  status: {
    Planned: DATA.planned,
    Operating: DATA.operating,
  },

  // --- screen 1: the clean "present day" briefing --------------------------
  present: {
    bg: '#0E1116',
    panel: '#161B22',
    ink: '#E6EDF3',        // 13.4:1 on bg
    inkDim: '#9BA7B4',     //  6.1:1 on bg, still over the 4.5 floor
    rule: '#2A313B',
    noData: '#30363D',
    accent: '#E69F00',
  },

  // --- screen 2: the wasteland, 100 years on -------------------------------
  // Same hues, pushed toward dust. The billboard chart keeps the real palette
  // so the data stays readable; only the world around it is tinted.
  waste: {
    sky: '#C8783C',
    skyHigh: '#5B3A2E',
    ground: '#8A6A47',
    groundDark: '#5A4430',
    concrete: '#9A9287',
    rust: '#7A4A2E',
    ink: '#F2E6D8',
    fog: '#B07746',
  },
};

/** WCAG relative luminance, used by the contrast self-check below. */
function luminance(hex) {
  const c = hex.replace('#', '').match(/../g).map((h) => {
    const v = parseInt(h, 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

export function contrast(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/**
 * Logged on boot so a failing contrast pair is visible rather than silent.
 * §6: text >= 4.5:1.
 */
export function checkContrast() {
  const p = PALETTE.present;
  const pairs = [
    ['ink on bg', p.ink, p.bg],
    ['inkDim on bg', p.inkDim, p.bg],
    ['ink on panel', p.ink, p.panel],
    ['accent on panel', p.accent, p.panel],
  ];
  // Site marks sit on the dark page, and are held to the 3:1 non-text floor.
  // (The purples and vermillion are drawn on light board paper, not here.)
  const marks = ['planned', 'operating'].map((k) => [`${k} mark on bg`, DATA[k], p.bg, 3]);
  const rows = pairs.map(([label, fg, bg]) => [label, fg, bg, 4.5]).concat(marks)
    .map(([label, fg, bg, floor]) => ({
      pair: label, ratio: +contrast(fg, bg).toFixed(2),
      passesAA: contrast(fg, bg) >= floor,
    }));
  if (rows.some((r) => !r.passesAA)) console.warn('contrast below AA', rows);
  return rows;
}
