/**
 * The three years the road passes through, each a little worse than the last.
 *
 *   2051  garden     green hills, trees, wind turbines, a clean campus
 *   2076  sprawl     server halls lining the road, smokestacks, dying trees
 *   2126  wasteland  ruined halls, dead pylons, dust (the original world)
 *
 * A theme is pure configuration plus a `build(ctx)` that dresses the
 * roadside. The engine (world/level.js) owns the road, the billboard, the
 * controls and the loop; a theme only decides what the world looks like.
 * `build` may return `{ update(dt, t) }` for anything that moves.
 */

import { PALETTE } from '../palette.js';

const W = PALETTE.waste;

// ---------------------------------------------------------------------------
// shared props
// ---------------------------------------------------------------------------

/** A server hall: a long shed. `ruin` 0 is pristine, 1 is roofless. */
function hall(ctx, { x, z, len, wide, h, rot = 0, body, roof, unit, ruin = 0 }) {
  const { THREE, group, rnd, groundHeight } = ctx;
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.BoxGeometry(len, h, wide), body);
  shell.position.y = h / 2;
  shell.castShadow = true; shell.receiveShadow = true;
  g.add(shell);

  const slabs = Math.max(3, Math.round(len / 4));
  for (let i = 0; i < slabs; i += 1) {
    if (rnd() < ruin * 0.35) continue;
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry((len / slabs) * (ruin ? 0.94 : 1), 0.3, wide * 1.04), roof);
    slab.position.set(-len / 2 + (i + 0.5) * (len / slabs), h + 0.15, 0);
    slab.rotation.z = (rnd() - 0.5) * 0.06 * ruin;
    slab.castShadow = true;
    g.add(slab);
  }

  if (ruin) {
    // Dead cooling units slumped against the wall.
    for (let i = 0; i < Math.round(len / 3); i += 1) {
      const u = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 0.6), unit);
      u.position.set(-len / 2 + 1.6 + i * 3, 1.1, wide / 2 + 0.3);
      u.castShadow = true;
      g.add(u);
    }
  } else {
    // Working chillers in a row along the roof.
    for (let i = 0; i < Math.floor(len / 5); i += 1) {
      const u = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3, 2.4), unit);
      u.position.set(-len / 2 + 3 + i * 5, h + 0.95, (rnd() - 0.5) * wide * 0.4);
      u.castShadow = true;
      g.add(u);
    }
  }
  g.position.set(x, groundHeight(x, z) - 0.25, z);
  g.rotation.y = rot;
  group.add(g);
  return g;
}

/** A hyperboloid-ish cooling tower. */
function coolingTower(ctx, x, z, h, r, color) {
  const { THREE, group, groundHeight } = ctx;
  const shell = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.78, r, h, 28, 1, true),
    new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide }));
  shell.position.set(x, groundHeight(x, z) + h / 2, z);
  shell.castShadow = true; shell.receiveShadow = true;
  group.add(shell);
  return { x, y: groundHeight(x, z) + h, z };
}

/** A transmission pylon. Returns the world positions of its arm tips. */
function pylon(ctx, x, z, color, { lean = 0 } = {}) {
  const { THREE, group, groundHeight } = ctx;
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.3 });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 15, 0.22), steel);
    leg.position.set(lx * 0.72, 7.5, lz * 0.72);
    leg.rotation.set(lz * 0.03, 0, -lx * 0.03);
    leg.castShadow = true;
    g.add(leg);
  });
  const tips = [];
  [5.5, 10.5, 14].forEach((y, i) => {
    const w = 9 - i * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, w), steel);
    arm.position.y = y; arm.castShadow = true;
    g.add(arm);
    tips.push([y, -w / 2], [y, w / 2]);
  });
  const y0 = groundHeight(x, z);
  g.position.set(x, y0, z);
  g.rotation.x = lean;
  group.add(g);
  return tips.map(([y, dz]) => new THREE.Vector3(x, y0 + y, z + dz));
}

/** Sagging wires strung between consecutive pylons. */
function wires(ctx, towers, color) {
  const { THREE, group } = ctx;
  const mat = new THREE.LineBasicMaterial({ color });
  for (let i = 0; i < towers.length - 1; i += 1) {
    towers[i].forEach((a, k) => {
      const b = towers[i + 1][k];
      const mid = a.clone().lerp(b, 0.5); mid.y -= 2.2;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(16)), mat));
    });
  }
}

/** Blades turn, so the turbine hands its hub back to be animated. */
function turbine(ctx, x, z, h) {
  const { THREE, group, groundHeight } = ctx;
  const white = new THREE.MeshStandardMaterial({ color: '#F4F6F4', roughness: 0.5 });
  const g = new THREE.Group();
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.7, h, 12), white);
  mast.position.y = h / 2;
  const nacelle = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 3), white);
  nacelle.position.set(0, h, -0.4);
  const hub = new THREE.Group();
  hub.position.set(0, h, 1.2);
  for (let k = 0; k < 3; k += 1) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.7, 11, 0.18), white);
    blade.position.y = 5.5;
    const arm = new THREE.Group();
    arm.rotation.z = (k * Math.PI * 2) / 3;
    arm.add(blade);
    hub.add(arm);
  }
  [mast, nacelle].forEach((m) => { m.castShadow = true; g.add(m); });
  hub.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  g.add(hub);
  g.position.set(x, groundHeight(x, z) - 0.3, z);
  g.rotation.y = Math.atan2(-x, 90 - z) * 0.6;   // roughly face the road
  group.add(g);
  return hub;
}

/** Point-sprite smoke rising from a set of chimney tops. */
function smoke(ctx, emitters, { color, size, opacity, rise, life, spread }) {
  const { THREE, scene, rnd } = ctx;
  const per = 70;
  const n = emitters.length * per;
  const posArr = new Float32Array(n * 3);
  const seeds = Array.from({ length: n }, (_, i) => ({
    e: emitters[Math.floor(i / per)],
    age: rnd() * life,
    dx: (rnd() - 0.5) * spread,
    dz: (rnd() - 0.5) * spread,
  }));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    color, size, transparent: true, opacity, depthWrite: false,
  }));
  scene.add(pts);
  return (dt) => {
    seeds.forEach((s, i) => {
      s.age += dt;
      if (s.age > life) s.age = 0;
      const k = s.age / life;
      // Plumes lean downwind and widen as they climb.
      posArr[i * 3] = s.e.x + s.dx * (0.3 + k * 2) + k * 14;
      posArr[i * 3 + 1] = s.e.y + s.age * rise;
      posArr[i * 3 + 2] = s.e.z + s.dz * (0.3 + k * 2);
    });
    geo.attributes.position.needsUpdate = true;
  };
}

const inRect = (p, [x0, z0, x1, z1]) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1;

// ---------------------------------------------------------------------------
// 2051 · garden
// ---------------------------------------------------------------------------

export const garden = {
  key: 'garden',
  seed: 2051,
  sky: '#8FCBEF',
  fog: '#CFE8E6',
  fogNear: 80,
  fogFar: 320,
  hills: 1.35,
  ground: '#5FA046',
  groundAlt: '#3F7F34',
  sun: { color: 0xfff3dc, intensity: 2.7, offset: [-50, 80, 40] },
  // A clean white sun, high and small, with no haze around it.
  disc: {
    size: 7, color: '#FFFBEF', opacity: 0.95, dir: [-150, 115, -230],
    halo: '#FFFFFF', haloOpacity: 0.1,
  },
  // Water in 2051: the tower is full, the sprinklers run on the lawn at
  // midday, and the price sign is advertising rather than warning.
  water: {
    level: 0.92, mode: 'spray', cans: 0,
    metal: '#D8DEDB', dark: '#49514C', water: '#5FB7E8', can: '#3E7F4E',
    dust: '#CFCBB4', person: '#4A5B52',
    signBg: '#2F5D3A', signInk: '#F3F0E2', signAlert: false,
    notice: ['MUNICIPAL WATER', '$0.92 / m³', 'NO RESTRICTIONS IN EFFECT'],
  },
  hemi: ['#CDEBFF', '#4A7A34', 0.95],
  ambient: ['#ffffff', 0.32],
  warp: { color: '#8FCBEF', streak: '255,255,240' },

  road: {
    color: '#3C4146',
    roughness: 0.85,
    sidewalk: '#C9C6BB',
    dashes: '#F2C230',
    edges: '#F4F4EE',
    lamps: { color: '#2F5D3A', every: 22, head: '#F6F3E6' },
  },

  board: {
    frame: '#EAE4D4', back: '#CFC7B3', legs: '#8C969B',
    plankBg: '#2F5D3A', plankInk: '#F3F0E2',
    signBg: '#2F5D3A', signInk: '#F3F0E2',
    lamp: 0xfff2d6, lampIntensity: 4,
    grime: 0.08, weather: false,
    colors: {
      panel: '#F5F2E7', ink: '#1E3A29', dim: '#5A7262', rule: '#A9BBA6',
      land: '#D9DFCF', accent: '#2F8F4E', accentInk: '#FFFFFF',
    },
  },

  particles: { count: 520, color: 0xfffbd8, size: 0.2, opacity: 0.75, vy: 0.25, sway: 0.5, height: 16 },

  build(ctx) {
    const { THREE, group, rnd, groundHeight, scatter, spot, BOARD_Z, ROAD_END } = ctx;

    // Kept clear of trees: a solar field and two green-roofed campuses.
    const SOLAR = [-58, 92, -22, 146];
    const CAMPUS = [
      { x: 36, z: -2, len: 26, wide: 14 },
      { x: -38, z: -18, len: 22, wide: 13 },
    ];
    const clear = (p) => inRect(p, SOLAR)
      || CAMPUS.some((c) => Math.abs(p.x - c.x) < c.len / 2 + 4 && Math.abs(p.z - c.z) < c.wide / 2 + 4);

    const greens = ['#3E8E3A', '#4FA244', '#2F7A34', '#5DB04E', '#367F2E'];
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#6B4A2E', roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true });

    const trunks = []; const crowns = []; const pineTrunks = []; const pines = [];
    function tree(x, z, s, round) {
      const y = groundHeight(x, z);
      if (round) {
        trunks.push({ x, y: y + 1.6 * s, z, s });
        crowns.push({
          x, y: y + (3.9 + rnd() * 0.5) * s, z,
          sx: s * (1 + rnd() * 0.35), sy: s * (0.9 + rnd() * 0.3), sz: s * (1 + rnd() * 0.35),
          ry: rnd() * 6, color: pick(greens),
        });
      } else {
        pineTrunks.push({ x, y: y + 0.8 * s, z, s });
        pines.push({ x, y: y + 4.6 * s, z, s, ry: rnd() * 6, color: pick(['#2C6B35', '#22592C', '#337A3B']) });
      }
    }

    // An avenue of round trees right along the pavement.
    for (let z = BOARD_Z + 16; z < ROAD_END - 4; z += 11) {
      const zl = z + rnd() * 2;
      if (Math.abs(zl - ctx.SIGN_POS.z) > 7 && !ctx.blocked(-8.8, zl)) {
        tree(-8.8, zl, 0.95 + rnd() * 0.2, true);
      }
      const zr = z + 5 + rnd() * 2;
      if (!ctx.blocked(8.8, zr)) tree(8.8, zr, 0.95 + rnd() * 0.2, true);
    }
    // And a forest beyond it.
    for (let i = 0; i < 360; i += 1) {
      const p = spot(13, 160, -120, 215);
      if (clear(p)) continue;
      tree(p.x, p.z, 0.8 + rnd() * 1.0, rnd() < 0.55);
    }
    scatter(new THREE.CylinderGeometry(0.25, 0.36, 3.2, 7), trunkMat, trunks);
    scatter(new THREE.IcosahedronGeometry(2.3, 1), leafMat, crowns);
    scatter(new THREE.CylinderGeometry(0.2, 0.3, 1.6, 6), trunkMat, pineTrunks);
    scatter(new THREE.ConeGeometry(2, 7, 8), leafMat, pines);

    // Hedges, flowers and grass.
    const bushes = []; const flowers = []; const tufts = [];
    for (let i = 0; i < 240; i += 1) {
      const p = spot(6.8, 45); if (clear(p)) continue;
      const s = 0.6 + rnd() * 0.8;
      bushes.push({ x: p.x, y: groundHeight(p.x, p.z) + s * 0.4, z: p.z, s, sy: s * 0.75, color: pick(greens) });
    }
    const petals = ['#F4D35E', '#EE6C9B', '#FFFFFF', '#B48CF2', '#F28C38', '#E9475A'];
    for (let i = 0; i < 1400; i += 1) {
      const p = spot(6.6, 55); if (clear(p)) continue;
      flowers.push({ x: p.x, y: groundHeight(p.x, p.z) + 0.18, z: p.z, s: 0.7 + rnd() * 0.6, ry: rnd() * 3, color: pick(petals) });
    }
    for (let i = 0; i < 2200; i += 1) {
      const p = spot(6.4, 90);
      tufts.push({ x: p.x, y: groundHeight(p.x, p.z) + 0.25, z: p.z, s: 0.8 + rnd() * 0.9, ry: rnd() * 3, color: pick(['#5BAA45', '#6CBF50', '#4A9A3A']) });
    }
    scatter(new THREE.IcosahedronGeometry(1, 0), leafMat, bushes);
    scatter(new THREE.BoxGeometry(0.28, 0.28, 0.28), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }), flowers, { cast: false });
    scatter(new THREE.ConeGeometry(0.12, 0.6, 3), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), tufts, { cast: false });

    // A solar field: the data centre era, done the hopeful way.
    const panels = [];
    for (let x = SOLAR[0] + 3; x < SOLAR[2] - 2; x += 4.2) {
      for (let z = SOLAR[1] + 3; z < SOLAR[3] - 2; z += 3.6) {
        panels.push({ x, y: groundHeight(x, z) + 1.1, z, rx: -0.55 });
      }
    }
    scatter(new THREE.BoxGeometry(3.6, 0.08, 2), new THREE.MeshStandardMaterial({ color: '#1F3D66', roughness: 0.3, metalness: 0.5 }), panels);
    scatter(new THREE.BoxGeometry(0.12, 1.1, 0.12), new THREE.MeshStandardMaterial({ color: '#9AA0A3' }),
      panels.map((p) => ({ x: p.x, y: p.y - 0.55, z: p.z })));

    // Small campuses with grass roofs and a band of glass.
    const white = new THREE.MeshStandardMaterial({ color: '#EFEFE8', roughness: 0.7 });
    const grassRoof = new THREE.MeshStandardMaterial({ color: '#4E9A40', roughness: 1 });
    const glass = new THREE.MeshStandardMaterial({ color: '#7FB6D6', roughness: 0.15, metalness: 0.6 });
    CAMPUS.forEach((c) => {
      const y = groundHeight(c.x, c.z);
      const body = new THREE.Mesh(new THREE.BoxGeometry(c.len, 6, c.wide), white);
      body.position.set(c.x, y + 3, c.z);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(c.len + 0.6, 0.6, c.wide + 0.6), grassRoof);
      roof.position.set(c.x, y + 6.3, c.z);
      const band = new THREE.Mesh(new THREE.BoxGeometry(c.len + 0.05, 1.6, c.wide + 0.05), glass);
      band.position.set(c.x, y + 3.6, c.z);
      [body, roof, band].forEach((m) => { m.castShadow = true; m.receiveShadow = true; group.add(m); });
    });

    // Wind turbines on the hills.
    const hubs = [[-72, -40, 30], [-98, 24, 34], [78, -56, 32], [104, 12, 28], [-124, 96, 34], [128, 104, 30], [-60, 210, 30], [70, 220, 32]]
      .map(([x, z, h]) => turbine(ctx, x, z, h));

    // A few clouds, unfogged so they stay white.
    const cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', fog: false });
    const clouds = [];
    for (let i = 0; i < 12; i += 1) {
      const c = new THREE.Group();
      for (let k = 0; k < 4; k += 1) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(5 + rnd() * 4, 10, 8), cloudMat);
        puff.position.set(k * 6 - 9, rnd() * 2, rnd() * 4);
        puff.scale.y = 0.55;
        c.add(puff);
      }
      c.position.set((rnd() - 0.5) * 320, 70 + rnd() * 25, -120 + rnd() * 300);
      group.add(c);
      clouds.push(c);
    }

    return {
      update(dt) {
        hubs.forEach((h, i) => { h.rotation.z += dt * (0.7 + (i % 3) * 0.15); });
        clouds.forEach((c) => { c.position.x += dt * 1.2; if (c.position.x > 180) c.position.x = -180; });
      },
    };
  },
};

// ---------------------------------------------------------------------------
// 2076 · sprawl
// ---------------------------------------------------------------------------

export const sprawl = {
  key: 'sprawl',
  seed: 2076,
  sky: '#B5AC8A',
  fog: '#A69E80',
  fogNear: 45,
  fogFar: 230,
  hills: 0.8,
  ground: '#71693F',
  groundAlt: '#5A5034',
  sun: { color: 0xffe6b0, intensity: 1.7, offset: [-60, 55, 30] },
  // Lower, bigger and gone yellow, with a dirty halo. You can look at it now.
  disc: {
    size: 13, color: '#E8C878', opacity: 0.6, dir: [-150, 58, -230],
    halo: '#C9B47A', haloOpacity: 0.2,
  },
  // Water in 2076: a quarter of a tank, a ration queue at the standpipe, one
  // drop at a time, and the price sign has become a notice.
  water: {
    level: 0.24, mode: 'ration', cans: 7,
    metal: '#8E9490', dark: '#30342F', water: '#6E9FB4', can: '#8A6A2E',
    dust: '#BDB49A', person: '#4B4A42',
    signBg: '#3A3D33', signInk: '#F0E6B8', signAlert: true,
    notice: ['WATER RATION', '$14.60 / m³', '40 L PER RESIDENT PER DAY'],
  },
  hemi: ['#C9BF98', '#4E4632', 0.85],
  ambient: ['#f2e6c8', 0.3],
  warp: { color: '#B5AC8A', streak: '240,232,200' },

  road: {
    color: '#3A3A38',
    sidewalk: '#8E8B80',
    dashes: '#C9A93A', dashSkip: 0.25,
    edges: '#BDBAB0', edgeSkip: 0.3,
    patches: { count: 46, color: '#262624', size: [0.4, 1.3] },
    lamps: { color: '#55595C', every: 20, missing: 0.2, tilt: 0.12, head: '#D9D2B8' },
  },

  board: {
    frame: '#55595D', back: '#3D4145', legs: '#6A6E72',
    plankBg: '#2E3236', plankInk: '#E9D9A6',
    signBg: '#3A3D33', signInk: '#F0E6B8', signLean: 0.03,
    lamp: 0xffe6b0, lampIntensity: 6,
    grime: 0.5, weather: true,
    // A printed quarterly report pinned to the board. The corridor is dim
    // and the old dark panel sank into it; paper is what reads at distance.
    colors: {
      panel: '#DAD7CC', ink: '#22262A', dim: '#5B615F', rule: '#A8ACA3',
      land: '#BFC3B8', accent: '#9A6B16', accentInk: '#FFFFFF',
    },
  },

  particles: { count: 1200, color: 0xd6cfb4, size: 0.26, opacity: 0.45, vy: -0.6, sway: 0.2, height: 28 },

  build(ctx) {
    const { THREE, group, rnd, groundHeight, scatter, BOARD_Z, ROAD_END } = ctx;
    const body = new THREE.MeshStandardMaterial({ color: '#A2A5A2', roughness: 0.9 });
    const bodyDark = new THREE.MeshStandardMaterial({ color: '#7E8280', roughness: 0.9 });
    const roof = new THREE.MeshStandardMaterial({ color: '#5E6367', roughness: 0.8 });
    const unit = new THREE.MeshStandardMaterial({ color: '#7D8287', roughness: 0.6, metalness: 0.4 });

    // Halls shoulder to shoulder down both sides of the road.
    for (let z = BOARD_Z + 16; z < ROAD_END; z += 23) {
      [-1, 1].forEach((side) => hall(ctx, {
        x: side * (21 + rnd() * 2), z: z + rnd() * 3, len: 20, wide: 12, h: 7 + rnd() * 2,
        rot: Math.PI / 2, body, roof, unit,
      }));
    }
    for (let z = BOARD_Z + 6; z < ROAD_END + 20; z += 34) {
      [-1, 1].forEach((side) => hall(ctx, {
        x: side * (46 + rnd() * 3), z, len: 30, wide: 16, h: 10 + rnd() * 3,
        rot: Math.PI / 2, body: bodyDark, roof, unit,
      }));
    }
    // A campus behind the board.
    [-60, -42, -24, -6].forEach((z, i) => {
      hall(ctx, { x: -26, z, len: 30, wide: 12, h: 9 + i, body, roof, unit });
      hall(ctx, { x: 26, z, len: 30, wide: 12, h: 9 + i, body: bodyDark, roof, unit });
    });

    // Chain-link fence along the pavement.
    const FENCE_X = 12.8;
    const posts = [];
    for (let z = BOARD_Z + 14; z < ROAD_END - 1; z += 4) {
      posts.push({ x: -FENCE_X, y: 1.2, z }, { x: FENCE_X, y: 1.2, z });
    }
    scatter(new THREE.CylinderGeometry(0.07, 0.07, 2.4, 6), unit, posts);
    const mesh = new THREE.MeshStandardMaterial({ color: '#9EA3A6', transparent: true, opacity: 0.28, roughness: 0.6, side: THREE.DoubleSide, depthWrite: false });
    const fenceLen = ROAD_END - (BOARD_Z + 14);
    [-FENCE_X, FENCE_X].forEach((x) => {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(fenceLen, 2.2), mesh);
      f.rotation.y = Math.PI / 2;
      f.position.set(x, 1.2, BOARD_Z + 14 + fenceLen / 2);
      group.add(f);
    });

    // Smokestacks, red-banded, with aviation lights.
    const stackMat = new THREE.MeshStandardMaterial({ color: '#8D8A84', roughness: 0.9 });
    const bandMat = new THREE.MeshStandardMaterial({ color: '#A8473A', roughness: 0.8 });
    const lightMat = new THREE.MeshBasicMaterial({ color: '#FF3B2F' });
    const emitters = []; const beacons = [];
    [[-66, 30, 34], [66, 70, 38], [-66, 120, 30], [66, 150, 36], [-14, -74, 42], [18, -80, 40]].forEach(([x, z, h]) => {
      const y0 = groundHeight(x, z);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.7, h, 16), stackMat);
      stack.position.set(x, y0 + h / 2, z);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.2, 2.4, 16), bandMat);
      band.position.set(x, y0 + h - 2.4, z);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), lightMat);
      beacon.position.set(x, y0 + h + 0.4, z);
      [stack, band].forEach((m) => { m.castShadow = true; group.add(m); });
      group.add(beacon);
      beacons.push(beacon);
      emitters.push({ x, y: y0 + h, z });
    });
    emitters.push(coolingTower(ctx, -58, -70, 26, 10, '#A39F97'));
    emitters.push(coolingTower(ctx, 52, -62, 24, 9, '#A39F97'));
    const puff = smoke(ctx, emitters, { color: '#8E8C86', size: 3.4, opacity: 0.3, rise: 3.2, life: 9, spread: 3 });

    // Power lines feeding it all.
    [-82, 82].forEach((x) => {
      const towers = [];
      for (let z = -70; z < ROAD_END + 40; z += 32) towers.push(pylon(ctx, x, z, '#6B6E70'));
      wires(ctx, towers, '#3A3C3E');
    });

    // What is left of the trees, kept out of the hall rows.
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const spot = (xMin, xMax) => {
      for (let k = 0; k < 8; k += 1) {
        const p = ctx.spot(xMin, xMax);
        const ax = Math.abs(p.x);
        if (!((ax > 13.5 && ax < 29) || (ax > 36 && ax < 57))) return p;
      }
      return ctx.spot(60, xMax);
    };
    const bark = new THREE.MeshStandardMaterial({ color: '#5A4632', roughness: 1 });
    const sick = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true });
    const deadTrunks = []; const deadBranches = []; const sickCones = []; const stumps = []; const tufts = [];
    for (let i = 0; i < 60; i += 1) {
      const p = spot(12.5, 130);
      const y = groundHeight(p.x, p.z); const s = 0.8 + rnd() * 0.7;
      deadTrunks.push({ x: p.x, y: y + 2.5 * s, z: p.z, s, rz: (rnd() - 0.5) * 0.15 });
      for (let k = 0; k < 2; k += 1) {
        deadBranches.push({ x: p.x, y: y + (3 + k * 1.2) * s, z: p.z, s, rz: (k ? -1 : 1) * (0.7 + rnd() * 0.3), ry: rnd() * 3 });
      }
    }
    for (let i = 0; i < 40; i += 1) {
      const p = spot(12.5, 120);
      const y = groundHeight(p.x, p.z); const s = 0.7 + rnd() * 0.5;
      sickCones.push({ x: p.x, y: y + 3.6 * s, z: p.z, s, color: pick(['#6E6B38', '#7A6A3A', '#5E6236']) });
      deadTrunks.push({ x: p.x, y: y + 1 * s, z: p.z, sx: s, sy: s * 0.4, sz: s });
    }
    for (let i = 0; i < 90; i += 1) {
      const p = spot(12, 100);
      stumps.push({ x: p.x, y: groundHeight(p.x, p.z) + 0.3, z: p.z, s: 0.8 + rnd() * 0.6 });
    }
    for (let i = 0; i < 900; i += 1) {
      const p = spot(6.4, 70);
      tufts.push({ x: p.x, y: groundHeight(p.x, p.z) + 0.2, z: p.z, s: 0.6 + rnd() * 0.7, color: pick(['#8C8443', '#9A8A4C', '#6F7039']) });
    }
    scatter(new THREE.CylinderGeometry(0.18, 0.3, 5, 6), bark, deadTrunks);
    scatter(new THREE.CylinderGeometry(0.06, 0.12, 2.2, 5), bark, deadBranches);
    scatter(new THREE.ConeGeometry(1.6, 5, 7), sick, sickCones);
    scatter(new THREE.CylinderGeometry(0.4, 0.5, 0.6, 7), bark, stumps);
    scatter(new THREE.ConeGeometry(0.1, 0.5, 3), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), tufts, { cast: false });

    return {
      update(dt, t) {
        puff(dt);
        const on = Math.sin(t * 3) > 0.3;
        beacons.forEach((b) => { b.visible = on; });
      },
    };
  },
};

// ---------------------------------------------------------------------------
// 2126 · wasteland (the original world, now laid along the road)
// ---------------------------------------------------------------------------

export const wasteland = {
  key: 'wasteland',
  seed: 20260316,
  sky: W.sky,
  fog: W.fog,
  fogNear: 46,
  fogFar: 205,
  hills: 1,
  ground: W.ground,
  groundAlt: '#7B5C3D',
  sun: { color: 0xffd9a0, intensity: 2.1, offset: [-46, 26, 34] },
  // Not a sun any more. A dull red coin sitting on the horizon in the dust,
  // the same size as the one in 2076 but with none of the light left in it.
  disc: {
    size: 17, color: '#A9472A', opacity: 0.5, dir: [-150, 16, -230],
    halo: '#8A3C22', haloOpacity: 0.22,
  },
  // Water in 2126: the tower is off its legs, the cans are tipped over and
  // half-buried, dust devils turn where the lawn was, and the sign has
  // stopped quoting a price.
  water: {
    level: 0, towerFallen: true, mode: 'dry', cans: 6,
    metal: '#7A6A58', dark: '#3A2D20', water: '#6E5A3E', can: '#7A4A2E',
    dust: '#E0BE92', person: '#5A4430',
    signBg: '#2B2118', signInk: W.ink, signAlert: false,
    notice: ['MUNICIPAL WATER', 'NOT FOR SALE', 'SUPPLY ENDED 2104'],
  },
  hemi: [W.sky, W.groundDark, 0.8],
  ambient: ['#ffe2bd', 0.3],
  warp: { color: W.sky, streak: '255,214,160' },

  road: {
    color: '#5C4C3B',
    roughness: 1,
    dashes: '#9C8458', dashSkip: 0.7, dashWobble: 0.6,
    patches: { count: 70, color: W.ground, size: [0.8, 2.6], raised: true },
    lamps: { color: '#5E4A36', every: 22, missing: 0.45, tilt: 0.6, head: '#4A3A2A' },
  },

  board: {
    frame: '#4A3A2A', back: '#3A2D20', legs: W.rust,
    plankBg: '#3A2A1A', plankInk: '#F6DFB8',
    signBg: '#2B2118', signInk: W.ink, signLean: -0.06,
    lamp: 0xffc98a, lampIntensity: 8,
    grime: 1, weather: true,
  },

  particles: { count: 1000, color: 0xffe0b0, size: 0.28, opacity: 0.5, vy: -1.1, sway: 0.4, height: 30 },

  build(ctx) {
    const { THREE, group, rnd, groundHeight, scatter, spot, BOARD_Z, ROAD_END } = ctx;
    const concrete = new THREE.MeshStandardMaterial({ color: W.concrete, roughness: 0.94 });
    const rust = new THREE.MeshStandardMaterial({ color: W.rust, roughness: 0.98 });
    const dark = new THREE.MeshStandardMaterial({ color: W.groundDark, roughness: 1 });

    // Halls behind the board, as in the original town.
    [-46, -38, -30, -22, -14, -6].forEach((z, i) => {
      const len = 16 - i * 0.5;
      hall(ctx, { x: -25 - rnd() * 3, z, len, wide: 9, h: 4.6 + rnd() * 2.2, rot: 0.02 - rnd() * 0.04, body: concrete, roof: rust, unit: dark, ruin: 1 });
      hall(ctx, { x: 25 + rnd() * 3, z, len, wide: 9, h: 4.6 + rnd() * 2.2, rot: 0.02 - rnd() * 0.04, body: concrete, roof: rust, unit: dark, ruin: 1 });
    });
    // And the same halls, gutted, down both sides of the road.
    for (let z = BOARD_Z + 18; z < ROAD_END; z += 25) {
      [-1, 1].forEach((side) => hall(ctx, {
        x: side * (22 + rnd() * 4), z: z + rnd() * 4, len: 16, wide: 9, h: 4 + rnd() * 2.5,
        rot: Math.PI / 2 + (rnd() - 0.5) * 0.1, body: concrete, roof: rust, unit: dark, ruin: 1,
      }));
    }

    coolingTower(ctx, -34, -54, 26, 9, W.concrete);
    coolingTower(ctx, -10, -66, 22, 7.5, W.concrete);
    coolingTower(ctx, 30, -58, 29, 10, W.concrete);
    coolingTower(ctx, -70, 120, 24, 8.5, W.concrete);

    // Dead pylons, some of them leaning, no wires left.
    [-48, -22, 4, 60, 110, 160].forEach((z) => pylon(ctx, -56, z, '#6E5B46', { lean: (rnd() - 0.5) * 0.12 }));
    [-40, -12, 14, 80, 140].forEach((z) => pylon(ctx, 56, z, '#6E5B46', { lean: (rnd() - 0.5) * 0.12 }));

    // Junk, stumps and burnt-out cars.
    const junkRust = []; const junkDark = []; const stumps = [];
    for (let i = 0; i < 300; i += 1) {
      const p = spot(6, 150);
      const s = 0.25 + rnd() * 1.5;
      (rnd() < 0.5 ? junkRust : junkDark).push({
        x: p.x, y: groundHeight(p.x, p.z) + s * 0.25, z: p.z,
        sx: s * (1 + rnd() * 2), sy: s * 0.5, sz: s,
        rx: rnd() * 0.4, ry: rnd() * Math.PI, rz: rnd() * 0.4,
      });
    }
    for (let i = 0; i < 60; i += 1) {
      const p = spot(8, 120);
      stumps.push({ x: p.x, y: groundHeight(p.x, p.z) + 0.5, z: p.z, s: 0.7 + rnd() * 0.6, sy: 1 + rnd() * 2.5, rz: (rnd() - 0.5) * 0.3 });
    }
    scatter(new THREE.BoxGeometry(1, 1, 1), rust, junkRust);
    scatter(new THREE.BoxGeometry(1, 1, 1), dark, junkDark);
    scatter(new THREE.CylinderGeometry(0.22, 0.35, 1, 6), new THREE.MeshStandardMaterial({ color: '#2E2219', roughness: 1 }), stumps);

    const cars = []; const cabs = [];
    for (let i = 0; i < 9; i += 1) {
      const side = rnd() < 0.5 ? -1 : 1;
      const x = side * (2 + rnd() * 4);
      const z = BOARD_Z + 30 + rnd() * (ROAD_END - BOARD_Z - 50);
      const ry = (rnd() - 0.5) * 1.4;
      cars.push({ x, y: 0.55, z, ry, rz: (rnd() - 0.5) * 0.1 });
      cabs.push({ x, y: 1.4, z, ry, sx: 0.9 });
    }
    scatter(new THREE.BoxGeometry(1.9, 1, 4.2), rust, cars);
    scatter(new THREE.BoxGeometry(1.7, 0.8, 2), dark, cabs);
  },
};

export const THEMES = { garden, sprawl, wasteland };
