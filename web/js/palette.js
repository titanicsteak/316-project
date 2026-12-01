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
 * The colour dictionary. Amounts are carried by length or position; colour
 * says what KIND of thing a mark is, and each hue keeps one meaning on every
 * screen and every board:
 *
 *   planned    orange      a planned site; the planned totals on screen
 *   operating  blue        a built, operating site
 *   power      purples     how much power: MW shading on the map and the
 *                          hexmap, and the electricity line on the 2051 board
 *   growth red/blue        the growth map's own RdBu, borrowed by the
 *                          boards: red for what the story warns about
 *                          (landfill in 2076; the company that owns the town
 *                          in 2126), blue for diverted waste
 *
 * Everything else is neutral: the board's own ink and greys. SELECTION IS
 * NEVER A HUE - a picked mark gets an ink outline and the rest dim. Buttons
 * and other controls are NEUTRAL too (light ink, dark text; css --control):
 * they used to be the planned amber, which made every button look like it
 * was saying something about planned sites.
 *
 * Planned and operating are the spine of the story (93% is still unbuilt),
 * so no other two-way split borrows that pair. Diverted waste takes the
 * growth ramp's blue (#2166AC), not the operating blue (#0072B2).
 *
 * The three hues drawn together on the map - purple shading, orange rings,
 * blue squares - were picked to stay apart, including under deuteranopia and
 * protanopia. The growth view's red/blue ramp does share a blue with the
 * operating squares, so those squares carry a dark casing (map.js).
 */
const DATA = {
  planned: '#E69F00',    // Okabe-Ito orange
  operating: '#0072B2',  // Okabe-Ito blue
  power: '#9E9AC8',      // Purples, 5th of 9: the line, 6.5:1 on the board
  powerDim: '#54278F',   // Purples, 8th of 9
  // The 2051 losses band. It was powerDim at 45% opacity, which on the dark
  // board was barely a tint. Purples 6th of 9, drawn at 60%: still the same
  // hue as the line (a part of the same total) but plainly a band.
  powerBand: '#807DBA',
  // Taken from d3.interpolateRdBu, the growth map's ramp, so a board's red
  // is a red the map uses for a fast-growing state. The 3rd and 9th of 11
  // steps rather than the deepest ones: those fall under 3:1 on the dark
  // board panel (2.5:1 and 2.9:1), these clear it (4.7:1 and 5.1:1).
  growthRed: '#D6604D',       // RdBu, 3rd of 11
  growthBlue: '#4393C3',      // RdBu, 9th of 11
  // The 2076 waste stack: a DARK red over a LIGHT blue, both from RdBu (2nd
  // and 8th of 11), drawn at full opacity. The two segments touch, so they
  // must differ in lightness as well as hue; the old mid red / mid blue pair
  // was close in lightness and the blue was further washed out at 72%.
  wasteDisposed: '#B2182B',
  wasteDiverted: '#92C5DE',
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

  // --- the billboards: the start screen's dark scheme, on all three --------
  // Every board uses the same panel, ink and controls as screen 1, so the
  // charts down the road read as the same piece as the map they follow. The
  // board face self-lights a little in level.js so the dark panel still
  // reads in the dim 2076 and 2126 worlds. The world around each board still
  // changes (frame, lighting, grime).
  board: {
    panel: '#161B22',     // screen 1 panel
    ink: '#E6EDF3',       // 14.6:1 on panel
    dim: '#9BA7B4',       //  7.1:1 on panel
    rule: '#3D4652',      // a step brighter than screen 1's rule: gridlines
                          // have to survive a raycast at a distance
    control: '#E6EDF3',   // neutral, as css --control: no data hue on a button
    controlInk: '#0E1116',
    // The plank bolted over every board: one neutral, all three years.
    plankBg: '#2A313B',
    plankInk: '#E6EDF3',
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
