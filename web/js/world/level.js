/**
 * One walkable level: a road running away from the spawn point, with a live
 * billboard standing at the far end of it.
 *
 * Every year the reader visits (2051, 2076, 2126) is built by this one engine.
 * What changes between them is a THEME (world/themes.js): sky, light, ground,
 * road surface, board finish, particles, and a `build()` that dresses the
 * roadside. What stays the same is everything the reader operates: walking,
 * looking, and pointing at the board.
 *
 * The board is not a picture. It carries a real SVG (a chart, or a blank
 * placeholder with the same interface) rasterised onto a canvas texture. The
 * pointer reaches it by raycast: the hit gives a UV on the board face, UV
 * maps to a point in the SVG's own coordinates, and the SVG module hit-tests
 * that point itself.
 */

import * as THREE from '../../vendor/three.module.js';
import { buildWaterStory, WATER_CLEARINGS } from './water.js?v=24';
import { createBoardTexture } from './boardTexture.js';

export const BOARD_Z = 24;
export const ROAD_W = 9;
export const ROAD_END = 178;
const SPAWN_Z = 112;

const BOARD_X = 0;
const BOARD_Y = 12.2;
const CHART_W = 30;
const CHART_H = 16.9;   // matches the board SVG's 1600x900
const SIGN_W = 8;
const SIGN_H = 5.9;
// The welcome sign stands on the left pavement near the start of the road.
export const SIGN_POS = { x: -8.6, z: SPAWN_Z - 16 };

/**
 * @param {object} opts
 * @param {Function} [opts.onWalk]  called with wall-clock seconds for every frame the walker moves
 *
 * Events dispatched on the canvas:
 *   billboard-proximity  { near }  the board came within / went out of reach
 *   board-click                    a click landed on the board's printed face
 */
export function createLevel(canvas, { theme, board: chart, signText, headerText, onWalk }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(theme.sky);
  scene.fog = new THREE.Fog(theme.fog, theme.fogNear, theme.fogFar);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 420);

  // Deterministic pseudo-random, so each year looks the same every visit.
  let seed = theme.seed ?? 20260316;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };

  // --- light ---------------------------------------------------------------
  // The sun aims at the middle of the road so the shadow box covers the walk.
  const sun = new THREE.DirectionalLight(theme.sun.color, theme.sun.intensity);
  sun.target.position.set(0, 0, 80);
  sun.position.set(...theme.sun.offset).add(sun.target.position);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const d = 120;
  Object.assign(sun.shadow.camera, { left: -d, right: d, top: d, bottom: -d, near: 1, far: 360 });
  sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(theme.hemi[0], theme.hemi[1], theme.hemi[2]));
  scene.add(new THREE.AmbientLight(theme.ambient[0], theme.ambient[1]));

  // --- ground --------------------------------------------------------------
  const hills = theme.hills ?? 1;
  const clamp01 = (v) => Math.min(1, Math.max(0, v));

  /** 0 where the ground is levelled (road corridor, plaza by the board). */
  function flatMask(x, z) {
    const alongRoad = clamp01((z - (BOARD_Z - 40)) / 20);
    const acrossRoad = clamp01((Math.abs(x) - 7) / 22);
    const road = 1 - alongRoad * (1 - acrossRoad);
    const plaza = clamp01((Math.hypot(x - BOARD_X, z - BOARD_Z) - 30) / 25);
    return Math.min(road, plaza);
  }

  function groundHeight(x, z) {
    const base = Math.sin(x * 0.045) * Math.cos(z * 0.037) * 2.6
      + Math.sin(x * 0.011 + z * 0.015) * 4.2;
    return base * hills * flatMask(x, z);
  }

  const groundGeo = new THREE.PlaneGeometry(640, 640, 128, 128);
  const pos = groundGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cA = new THREE.Color(theme.ground);
  const cB = new THREE.Color(theme.groundAlt ?? theme.ground);
  const cMix = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    // The plane is laid flat by rotating -90deg about X, so local +y becomes
    // world -z. Sample the height where the vertex will actually end up.
    const x = pos.getX(i);
    const z = -pos.getY(i);
    pos.setZ(i, groundHeight(x, z));
    const n = 0.5 + 0.5 * Math.sin(x * 0.07 + Math.cos(z * 0.05) * 2.2) * Math.sin(z * 0.043 + x * 0.02);
    cMix.copy(cA).lerp(cB, clamp01(n * 0.85 + rnd() * 0.3));
    colors.set([cMix.r, cMix.g, cMix.b], i * 3);
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(
    groundGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const world = new THREE.Group();
  scene.add(world);

  // --- helpers handed to the theme ------------------------------------------
  /** Many copies of one mesh in one draw call. */
  function scatter(geo, mat, items, { cast = true, receive = false } = {}) {
    if (!items.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, items.length);
    const o = new THREE.Object3D();
    const col = new THREE.Color();
    items.forEach((it, i) => {
      o.position.set(it.x, it.y ?? 0, it.z);
      o.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0);
      const s = it.s ?? 1;
      o.scale.set(it.sx ?? s, it.sy ?? s, it.sz ?? s);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      if (it.color) m.setColorAt(i, col.set(it.color));
    });
    m.castShadow = cast;
    m.receiveShadow = receive;
    world.add(m);
    return m;
  }

  /**
   * A random roadside spot: |x| in [xMin, xMax], z in [zMin, zMax], kept off
   * the road and out of the plaza in front of the board.
   */
  /**
   * Ground the water story has claimed. Exposed to themes as well as used by
   * `spot`, because the garden plants its avenue by hand and planted a tree
   * straight through the sprinklers.
   */
  function blocked(x, z) {
    if (!theme.water) return false;
    return WATER_CLEARINGS.some((c) => Math.hypot(x - c.x, z - c.z) < c.r);
  }

  function spot(xMin, xMax, zMin = -100, zMax = ROAD_END + 30) {
    for (let tries = 0; tries < 12; tries += 1) {
      const side = rnd() < 0.5 ? -1 : 1;
      const x = side * (xMin + rnd() * (xMax - xMin));
      const z = zMin + rnd() * (zMax - zMin);
      const inPlaza = Math.hypot(x - BOARD_X, z - BOARD_Z) < 24 && z > BOARD_Z - 6;
      const nearSign = Math.hypot(x - SIGN_POS.x, z - SIGN_POS.z) < 8;
      if (!inPlaza && !nearSign && !blocked(x, z)) return { x, z };
    }
    return { x: (rnd() < 0.5 ? -1 : 1) * xMax, z: zMin };
  }

  // --- the road ------------------------------------------------------------
  const R = theme.road;
  const roadLen = ROAD_END - (BOARD_Z + 2);
  const roadMid = (ROAD_END + BOARD_Z + 2) / 2;
  const roadMat = new THREE.MeshStandardMaterial({
    color: R.color, roughness: R.roughness ?? 0.92,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, roadLen), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.02, roadMid);
  road.receiveShadow = true;
  world.add(road);

  // A round apron in front of the board, where the road ends.
  const apron = new THREE.Mesh(new THREE.CircleGeometry(15, 40), roadMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(BOARD_X, 0.02, BOARD_Z + 8);
  apron.receiveShadow = true;
  world.add(apron);

  const paint = (color) => new THREE.MeshStandardMaterial({
    color, roughness: 0.8,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });

  if (R.sidewalk) {
    [-1, 1].forEach((side) => {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.16, roadLen), paint(R.sidewalk));
      walk.position.set(side * (ROAD_W / 2 + 0.9), 0.08, roadMid);
      walk.receiveShadow = true;
      world.add(walk);
    });
  }

  if (R.dashes) {
    const dashes = [];
    for (let z = BOARD_Z + 18; z < ROAD_END - 2; z += 6) {
      if (rnd() < (R.dashSkip ?? 0)) continue;
      dashes.push({ x: (rnd() - 0.5) * (R.dashWobble ?? 0), y: 0.035, z, ry: (rnd() - 0.5) * (R.dashWobble ?? 0) * 0.2 });
    }
    scatter(new THREE.BoxGeometry(0.22, 0.01, 3), paint(R.dashes), dashes, { cast: false });
  }

  if (R.edges) {
    const edges = [];
    for (let z = BOARD_Z + 16; z < ROAD_END - 1; z += 4) {
      [-1, 1].forEach((side) => {
        if (rnd() < (R.edgeSkip ?? 0)) return;
        edges.push({ x: side * (ROAD_W / 2 - 0.35), y: 0.034, z });
      });
    }
    scatter(new THREE.BoxGeometry(0.16, 0.01, 4.02), paint(R.edges), edges, { cast: false });
  }

  if (R.patches) {
    const p = R.patches;
    const items = [];
    for (let i = 0; i < p.count; i += 1) {
      const s = p.size[0] + rnd() * (p.size[1] - p.size[0]);
      const z = BOARD_Z + 14 + rnd() * (roadLen - 16);
      // Keep raised drifts out of the walker's face at the spawn point.
      if (p.raised && z > SPAWN_Z - 12) continue;
      items.push({
        x: (rnd() - 0.5) * (ROAD_W - 1),
        y: p.raised ? -0.05 : 0.04,
        z,
        sx: s * (1 + rnd()), sy: p.raised ? s * 0.16 : 1, sz: s,
        ry: rnd() * Math.PI,
      });
    }
    const geo = p.raised
      ? new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)
      : new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2);
    const mat = p.raised
      ? new THREE.MeshStandardMaterial({ color: p.color, roughness: 1 })
      : paint(p.color);
    scatter(geo, mat, items, { cast: false, receive: true });
  }

  if (R.lamps) {
    const L = R.lamps;
    const poleMat = new THREE.MeshStandardMaterial({ color: L.color, roughness: 0.7, metalness: 0.3 });
    const headMat = new THREE.MeshStandardMaterial({
      color: L.head ?? '#F3F0E0', emissive: L.glow ?? '#000000', emissiveIntensity: L.glow ? 1 : 0,
    });
    // Start well short of the board so no lamp crosses it in the close-up.
    for (let z = BOARD_Z + 36; z < ROAD_END - 4; z += L.every) {
      [-1, 1].forEach((side) => {
        if (rnd() < (L.missing ?? 0)) return;
        if (side < 0 && Math.abs(z - SIGN_POS.z) < 7) return;
        const g = new THREE.Group();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 7, 8), poleMat);
        pole.position.y = 3.5;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.12), poleMat);
        arm.position.set(-side * 0.85, 7, 0);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.36), headMat);
        head.position.set(-side * 1.6, 6.9, 0);
        [pole, arm, head].forEach((m) => { m.castShadow = true; g.add(m); });
        g.position.set(side * (ROAD_W / 2 + 1.4), 0, z);
        g.rotation.z = side * (rnd() - 0.3) * (L.tilt ?? 0);
        g.rotation.x = (rnd() - 0.5) * (L.tilt ?? 0) * 0.6;
        world.add(g);
      });
    }
  }

  // --- the welcome sign, at the start of the road ---------------------------
  const B = theme.board;

  function boardMesh(w, h, tex, glow = 0) {
    const frame = new THREE.MeshStandardMaterial({ color: B.frame, roughness: 0.9 });
    const back = new THREE.MeshStandardMaterial({ color: B.back, roughness: 1 });
    // A little self-light on the printed face keeps it legible whatever the
    // sun is doing in that year.
    const face = new THREE.MeshStandardMaterial({
      map: tex, roughness: 0.82,
      emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: glow,
    });
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, 0.45),
      [frame, frame, frame, frame, face, back]);
    mesh.castShadow = true;
    return mesh;
  }

  const legMat = new THREE.MeshStandardMaterial({ color: B.legs, roughness: 0.85, metalness: 0.2 });
  function addLegs(parent, width, topY, thickness) {
    [-width / 2 + 1.4, width / 2 - 1.4].forEach((dx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(thickness, topY, thickness), legMat);
      leg.position.set(dx, topY / 2, -0.15);
      leg.castShadow = true;
      parent.add(leg);
    });
  }

  if (signText) {
    const sign = new THREE.Group();
    const face = boardMesh(SIGN_W, SIGN_H, paintedSign(signText, 1024, 750, B.signBg, B.signInk, B.grime));
    face.position.y = 2.6 + SIGN_H / 2;
    sign.add(face);
    addLegs(sign, SIGN_W, 2.8, 0.3);
    sign.position.set(SIGN_POS.x, groundHeight(SIGN_POS.x, SIGN_POS.z), SIGN_POS.z);
    sign.rotation.y = 0.25;        // angled toward the walker
    sign.rotation.z = B.signLean ?? 0;
    world.add(sign);
  }

  // --- the billboard at the end of the road ---------------------------------
  const board = createBoardTexture(chart.node, chart.width, chart.height, { weather: B.weather });
  chart.onRedraw(() => board.paint());

  const chartBoard = boardMesh(CHART_W, CHART_H, board.texture, B.glow ?? 0.25);
  chartBoard.position.set(BOARD_X, BOARD_Y, BOARD_Z);
  world.add(chartBoard);
  const legs = new THREE.Group();
  legs.position.set(BOARD_X, 0, BOARD_Z);
  addLegs(legs, CHART_W, BOARD_Y - CHART_H / 2 + 0.4, 0.55);
  world.add(legs);

  if (headerText) {
    const plank = boardMesh(CHART_W, 2.4, paintedSign(headerText, 2048, 164, B.plankBg, B.plankInk, B.grime));
    plank.position.set(BOARD_X, BOARD_Y + CHART_H / 2 + 1.5, BOARD_Z - 0.04);
    world.add(plank);
  }

  const lamp = new THREE.PointLight(B.lamp, B.lampIntensity, 40, 2);
  lamp.position.set(BOARD_X, BOARD_Y + CHART_H / 2 + 2.6, BOARD_Z + 4.5);
  world.add(lamp);

  // --- the theme dresses the roadside ---------------------------------------
  const themeCtx = {
    THREE, scene, group: world, rnd, groundHeight, scatter, spot, blocked,
    BOARD_Z, ROAD_W, ROAD_END, SPAWN_Z, SIGN_POS,
  };
  const dressed = theme.build(themeCtx) || {};

  // The water story: the same tower, lawn, standpipe and price sign in every
  // year, in the same four places, in a worse state each time.
  const watered = buildWaterStory(themeCtx, theme.water) || {};

  // --- the sun, such as it is -----------------------------------------------
  // A disc hung behind everything. In 2051 it is a sun; by 2126 it is a dull
  // coin you can look straight at. Drawn rather than lit, so it reads even
  // when the haze has eaten the actual light.
  let sunDisc = null;
  if (theme.disc) {
    const D = theme.disc;
    sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(D.size, 48),
      // depthTest stays ON. With it off the disc painted straight over the
      // welcome sign and read as a lens flare instead of a sun.
      new THREE.MeshBasicMaterial({
        color: D.color, transparent: true, opacity: D.opacity,
        depthWrite: false, fog: false,
      }),
    );
    sunDisc.renderOrder = -1;
    sunDisc.userData.dir = new THREE.Vector3(...D.dir);
    scene.add(sunDisc);
    if (D.halo) {
      const halo = new THREE.Mesh(
        new THREE.CircleGeometry(D.size * 2.6, 48),
        new THREE.MeshBasicMaterial({
          color: D.halo, transparent: true, opacity: D.haloOpacity ?? 0.16,
          depthWrite: false, fog: false,
        }),
      );
      halo.renderOrder = -2;
      halo.position.copy(sunDisc.position);
      scene.add(halo);
      sunDisc.userData.halo = halo;
    }
  }

  // --- particles (pollen, smog, dust) ---------------------------------------
  const P = theme.particles;
  const pCount = P.count;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i += 1) {
    pPos[i * 3] = (rnd() - 0.5) * 260;
    pPos[i * 3 + 1] = rnd() * P.height;
    pPos[i * 3 + 2] = 80 + (rnd() - 0.5) * 300;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
    color: P.color, size: P.size, transparent: true, opacity: P.opacity, depthWrite: false,
  }));
  scene.add(particles);

  // --- controls ------------------------------------------------------------
  // Drag to look, WASD to walk. A press that does not drag is a click into the
  // world, and the billboard is the only thing that answers.
  const look = { yaw: 0, pitch: 0.04 };
  const keys = new Set();
  let dragging = false;
  let down = null;
  let moved = false;
  let overBoard = false;
  let running = false;

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function setCursor(actionable) {
    canvas.style.cursor = dragging ? 'grabbing' : (actionable ? 'pointer' : 'grab');
  }

  function leaveBoard() {
    if (overBoard) { overBoard = false; chart.leave(); }
  }

  /**
   * Raycast at the pointer and, when it lands on the board's printed face,
   * convert the hit's UV into a point in the SVG's own pixel space.
   */
  function probe(e, kind) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObject(chartBoard, false)[0];
    // Face group 4 is the box's +z side, the one with the chart printed on it.
    if (!hit || !hit.uv || hit.face?.materialIndex !== 4) {
      leaveBoard();
      setCursor(false);
      return false;
    }
    overBoard = true;
    // UV has its origin bottom-left; SVG has it top-left.
    const px = hit.uv.x * chart.width;
    const py = (1 - hit.uv.y) * chart.height;
    setCursor(chart.hit(px, py, kind));
    return true;
  }

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true; moved = false;
    down = { x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    setCursor();
  });

  canvas.addEventListener('pointerup', (e) => {
    dragging = false;
    if (!moved) {
      // Any click that lands on the board's face counts as using it.
      if (probe(e, 'click')) canvas.dispatchEvent(new CustomEvent('board-click'));
    } else setCursor(false);
    down = null;
  });

  canvas.addEventListener('pointermove', (e) => {
    if (dragging && down) {
      const dx = e.clientX - down.x;
      const dy = e.clientY - down.y;
      if (Math.hypot(dx, dy) > 4) moved = true;
      look.yaw -= dx * 0.0032;
      look.pitch = THREE.MathUtils.clamp(look.pitch - dy * 0.0028, -0.55, 0.5);
      down = { x: e.clientX, y: e.clientY };
      return;
    }
    probe(e, 'move');
  });

  canvas.addEventListener('pointerleave', leaveBoard);

  // Every level listens on window, so only the running one may act.
  window.addEventListener('keydown', (e) => {
    if (!running) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
    keys.add(e.key.toLowerCase());
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  // --- loop ----------------------------------------------------------------
  let prev = 0; let near = false;
  const forward = new THREE.Vector3();
  const rightV = new THREE.Vector3();
  const upV = new THREE.Vector3(0, 1, 0);

  // --- invisible walls ------------------------------------------------------
  // The walker may only go up and down the street (road plus pavements) and
  // into the round apron in front of the board. Anything outside is projected
  // back onto the nearer of the two shapes, so walls slide rather than stick.
  const STREET_HALF = ROAD_W / 2 + 1.6;
  const STREET_Z_MIN = BOARD_Z + 4;
  const STREET_Z_MAX = ROAD_END - 2;
  const APRON = { x: BOARD_X, z: BOARD_Z + 8, r: 14 };
  function keepOnStreet(p) {
    // The street corridor.
    const sx = THREE.MathUtils.clamp(p.x, -STREET_HALF, STREET_HALF);
    const sz = THREE.MathUtils.clamp(p.z, STREET_Z_MIN, STREET_Z_MAX);
    const dStreet = Math.hypot(p.x - sx, p.z - sz);
    if (dStreet === 0) return;
    // The apron.
    const dx = p.x - APRON.x;
    const dz = p.z - APRON.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= APRON.r) return;
    const ax = APRON.x + (dx / dist) * APRON.r;
    const az = APRON.z + (dz / dist) * APRON.r;
    if (dist - APRON.r < dStreet) { p.x = ax; p.z = az; } else { p.x = sx; p.z = sz; }
  }

  function frame(now) {
    if (!running) return;
    // Physics steps are capped so a slow frame cannot teleport the walker;
    // wall-clock time (capped only against tab-switch gaps) is kept for timers.
    const realDt = Math.min(0.25, (now - prev) / 1000 || 0.016);
    const dt = Math.min(0.05, realDt);
    prev = now;
    const t = now / 1000;

    camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
    camera.getWorldDirection(forward);
    forward.y = 0; forward.normalize();
    rightV.crossVectors(forward, upV).normalize();

    const speed = (keys.has('shift') ? 20 : 10) * dt;
    const before = camera.position.clone();
    if (keys.has('w') || keys.has('arrowup')) camera.position.addScaledVector(forward, speed);
    if (keys.has('s') || keys.has('arrowdown')) camera.position.addScaledVector(forward, -speed);
    if (keys.has('a') || keys.has('arrowleft')) camera.position.addScaledVector(rightV, -speed);
    if (keys.has('d') || keys.has('arrowright')) camera.position.addScaledVector(rightV, speed);
    keepOnStreet(camera.position);
    // Do not let the walker push through the board.
    if (camera.position.z < BOARD_Z + 4 && camera.position.z > BOARD_Z - 3
      && Math.abs(camera.position.x - BOARD_X) < CHART_W / 2 + 2) {
      camera.position.z = BOARD_Z + 4;
    }
    camera.position.y = groundHeight(camera.position.x, camera.position.z) + 1.75;
    // Measured after the walls, so pushing against one is not counted as walking.
    const moved = Math.hypot(camera.position.x - before.x, camera.position.z - before.z);
    if (onWalk && moved > 1e-4) onWalk(realDt, moved);

    // The hint, and the way onward, appear as the board comes within reach.
    const nowNear = camera.position.distanceTo(chartBoard.position) < 46;
    if (nowNear !== near) {
      near = nowNear;
      canvas.dispatchEvent(new CustomEvent('billboard-proximity', { detail: { near } }));
    }

    const pp = particles.geometry.attributes.position;
    for (let i = 0; i < pCount; i += 1) {
      let y = pp.getY(i) + dt * P.vy * (0.6 + (i % 7) * 0.12);
      if (y < 0) y = P.height; else if (y > P.height) y = 0;
      pp.setY(i, y);
      if (P.sway) pp.setX(i, pp.getX(i) + Math.sin(t * 0.8 + i) * P.sway * dt);
    }
    pp.needsUpdate = true;

    dressed.update?.(dt, t);
    watered.update?.(dt, t);

    if (sunDisc) {
      // Parked far away in the camera's own frame, so it behaves like a thing
      // on the horizon instead of a disc you can walk up to.
      sunDisc.position.copy(camera.position).add(sunDisc.userData.dir);
      sunDisc.lookAt(camera.position);
      if (sunDisc.userData.halo) {
        sunDisc.userData.halo.position.copy(sunDisc.position);
        sunDisc.userData.halo.quaternion.copy(sunDisc.quaternion);
      }
    }

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  function reset() {
    camera.position.set(1.2, 1.75, SPAWN_Z);
    look.yaw = 0; look.pitch = 0.04;
    near = false;
  }
  reset();

  return {
    start() {
      if (running) return;
      running = true; prev = performance.now();
      keys.clear();
      resize();
      board.paint();
      setCursor(false);
      requestAnimationFrame(frame);
    },
    stop() { running = false; keys.clear(); leaveBoard(); },
    resize,
    reset,
    /** Walk the reader to a spot where the board is legible and reachable. */
    goToBoard() {
      camera.position.set(BOARD_X, 1.75, BOARD_Z + 27);
      look.yaw = 0; look.pitch = 0.3;
    },
  };
}

/**
 * A painted sign. Text goes onto a canvas and is used as a texture, which
 * keeps the lettering crisp and lets it weather with the rest of the world.
 * `grime` runs 0 (fresh paint) to 1 (a hundred years of sun).
 */
function paintedSign(text, pxW, pxH, bg, fg, grime = 1) {
  const c = document.createElement('canvas');
  c.width = pxW; c.height = pxH;
  const ctx = c.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);

  for (let i = 0; i < 220 * grime; i += 1) {
    ctx.fillStyle = `rgba(${90 + Math.random() * 70},${60 + Math.random() * 40},${30 + Math.random() * 30},${Math.random() * 0.1})`;
    ctx.beginPath();
    ctx.arc(Math.random() * c.width, Math.random() * c.height, Math.random() * 70 + 6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = fg;
  ctx.lineWidth = Math.max(4, pxH / 90);
  ctx.strokeRect(18, 18, c.width - 36, c.height - 36);

  const lines = text.split('\n');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Fit to the narrower of the two constraints, measuring the real glyphs.
  const inner = c.width - 90;
  let size = (c.height * 0.76) / Math.max(1, lines.length * 1.25);
  ctx.font = `700 ${size}px "Courier New", monospace`;
  const widest = Math.max(...lines.map((ln) => ctx.measureText(ln).width || 1));
  if (widest > inner) size *= inner / widest;

  ctx.fillStyle = fg;
  ctx.font = `700 ${size}px "Courier New", monospace`;
  const lead = size * 1.25;
  const y0 = c.height / 2 - ((lines.length - 1) * lead) / 2;
  lines.forEach((ln, i) => ctx.fillText(ln, c.width / 2, y0 + i * lead));

  for (let i = 0; i < 70 * grime; i += 1) {
    ctx.strokeStyle = `rgba(0,0,0,${Math.random() * 0.1})`;
    ctx.lineWidth = Math.random() * 2.5;
    ctx.beginPath();
    const x = Math.random() * c.width; const y = Math.random() * c.height;
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 140, y + (Math.random() - 0.5) * 40);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
