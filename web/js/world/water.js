/**
 * The water story, built into the world rather than written on a label.
 *
 * The same four things stand in the same four places in every year, so the
 * reader is not comparing three different towns - they are watching one town
 * change:
 *
 *   the tower      full and bobbing in 2051, a quarter full in 2076, fallen in 2126
 *   the lawn       sprinklers running, then a cracked basin, then dust devils
 *   the standpipe  nothing in 2051, a ration queue and a drip in 2076, dry in 2126
 *   the price sign the number on it goes $0.92, $14.60, NOT FOR SALE
 *
 * Everything here is INVENTED. It is the fiction the charts are hung inside,
 * and it is built out of blocks and cones so it never reads as a measurement.
 * The data lives on the billboards and nowhere else.
 *
 * A theme opts in with a `water` block and this returns `{ update(dt, t) }`
 * for the parts that move.
 */

/** Fixed positions, shared by all three years. The change is the point. */
// Close to the road on purpose. Pushed out to the tree line these were all
// technically in the world and none of them were ever seen.
const TOWER = { x: 22, z: 84 };
const LAWN = { x: -16, z: 95 };
const PIPE = { x: -11, z: 62 };
// Kept well up the road from the billboard. At z=44 it sat directly in the
// sightline of the billboard's own legs as you walked in, and a steel pillar
// cut straight through the last line of the notice.
const SIGN = { x: 13, z: 60 };

/**
 * The ground each piece needs to itself. `spot()` in level.js refuses to place
 * anything inside these, so no theme can plant a forest on top of the water
 * tower - which is exactly what the garden did the first time.
 */
export const WATER_CLEARINGS = [
  { ...TOWER, r: 10 },
  { ...LAWN, r: 14 },
  { ...PIPE, r: 7 },
  { ...SIGN, r: 7 },
];

export function buildWaterStory(ctx, W) {
  if (!W) return {};
  const { THREE, group, rnd, groundHeight } = ctx;
  const moving = [];

  const metal = new THREE.MeshStandardMaterial({ color: W.metal, roughness: 0.72, metalness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: W.dark, roughness: 0.95 });
  const wet = new THREE.MeshStandardMaterial({
    color: W.water, roughness: 0.25, metalness: 0.1,
    transparent: true, opacity: 0.85,
  });

  // ------------------------------------------------------------ the tower
  {
    const tower = new THREE.Group();
    const H = 13;
    const ty = groundHeight(TOWER.x, TOWER.z);

    const tank = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 6, 14), metal);
    tank.position.y = H;
    tank.castShadow = true;
    tower.add(tank);
    tower.add(new THREE.Mesh(new THREE.ConeGeometry(4.5, 2.2, 14), metal))
      .children.at(-1).position.y = H + 4;

    // The fill band. Scaled from the bottom of the tank, so an empty tower is
    // an empty tower and not a short one.
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(4.25, 4.25, 6, 14), wet);
    fill.position.y = H - 3;
    fill.geometry.translate(0, 3, 0);
    fill.scale.y = Math.max(0.001, W.level);
    tower.add(fill);

    [[-3, -3], [3, -3], [-3, 3], [3, 3]].forEach(([dx, dz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, H - 3, 6), metal);
      leg.position.set(dx, (H - 3) / 2, dz);
      leg.castShadow = true;
      tower.add(leg);
    });

    tower.position.set(TOWER.x, ty, TOWER.z);
    if (W.towerFallen) {
      // Not destroyed, just given up on: tipped off its legs and resting.
      tower.rotation.z = 0.62;
      tower.rotation.x = 0.1;
      tower.position.y = ty - 3.4;
    }
    group.add(tower);

    if (!W.towerFallen && W.level > 0.05) {
      // A full tank is never quite still. A nearly empty one sloshes more.
      const base = fill.scale.y;
      moving.push((dt, t) => {
        fill.scale.y = base * (1 + Math.sin(t * (0.6 + (1 - base))) * 0.012 * (1 + (1 - base) * 4));
      });
    }
  }

  // -------------------------------------------------- the lawn, or what is left
  {
    const ly = groundHeight(LAWN.x, LAWN.z);

    if (W.mode === 'spray') {
      // Three heads, each throwing an arc of droplets that recycles.
      const heads = [];
      [[-7, -6], [0, 0], [7, 6]].forEach(([dx, dz]) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.1, 6), metal);
        post.position.set(LAWN.x + dx, ly + 0.55, LAWN.z + dz);
        group.add(post);
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 6), metal);
        head.position.set(LAWN.x + dx, ly + 1.2, LAWN.z + dz);
        head.rotation.z = Math.PI;
        group.add(head);
        heads.push({ head, x: LAWN.x + dx, y: ly + 1.3, z: LAWN.z + dz, phase: rnd() * 6 });
      });

      const PER = 90;
      const N = heads.length * PER;
      const pos = new Float32Array(N * 3);
      const life = new Float32Array(N);
      const ang = new Float32Array(N);
      const spd = new Float32Array(N);
      for (let i = 0; i < N; i += 1) {
        life[i] = rnd();
        ang[i] = rnd() * Math.PI * 2;
        spd[i] = 5 + rnd() * 3;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({
        color: W.water, size: 0.17, transparent: true, opacity: 0.8, depthWrite: false,
      }));
      group.add(pts);

      moving.push((dt, t) => {
        const a = geo.attributes.position;
        for (let i = 0; i < N; i += 1) {
          const h = heads[(i / PER) | 0];
          life[i] += dt * 1.5;
          if (life[i] > 1) { life[i] -= 1; ang[i] = h.phase + t * 1.6 + (rnd() - 0.5) * 0.5; }
          const k = life[i];
          const r = spd[i] * k;
          // A thrown droplet, not a fountain: up, over, and down.
          a.setXYZ(i,
            h.x + Math.cos(ang[i]) * r,
            h.y + (3.4 * k - 4.2 * k * k),
            h.z + Math.sin(ang[i]) * r);
        }
        a.needsUpdate = true;
        heads.forEach((h) => { h.head.rotation.y = t * 1.6 + h.phase; });
      });
    } else {
      // The same footprint, drained. Plates of cracked mud where the grass was.
      const plates = [];
      for (let i = 0; i < 90; i += 1) {
        const x = LAWN.x + (rnd() - 0.5) * 22;
        const z = LAWN.z + (rnd() - 0.5) * 20;
        plates.push({
          x, y: groundHeight(x, z) + 0.04, z,
          s: 0.8 + rnd() * 1.6, sy: 0.12, ry: rnd() * 3,
        });
      }
      ctx.scatter(new THREE.CylinderGeometry(1, 1, 0.3, 6), dark, plates, { cast: false, receive: true });
    }

    if (W.mode === 'dry') {
      // Two dust devils turning slowly over the dead lawn.
      const N = 260;
      const pos = new Float32Array(N * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const devils = [{ x: LAWN.x - 4, z: LAWN.z + 4 }, { x: LAWN.x + 9, z: LAWN.z - 9 }];
      const seedA = new Float32Array(N);
      const seedH = new Float32Array(N);
      for (let i = 0; i < N; i += 1) { seedA[i] = rnd() * 6.28; seedH[i] = rnd(); }
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({
        color: W.dust, size: 0.3, transparent: true, opacity: 0.45, depthWrite: false,
      }));
      group.add(pts);
      moving.push((dt, t) => {
        const a = geo.attributes.position;
        for (let i = 0; i < N; i += 1) {
          const d = devils[i % devils.length];
          seedH[i] += dt * 0.16;
          if (seedH[i] > 1) seedH[i] -= 1;
          const h = seedH[i];
          const r = 0.5 + h * 3.4;
          const th = seedA[i] + t * (2.4 - h * 1.1);
          a.setXYZ(i, d.x + Math.cos(th) * r, groundHeight(d.x, d.z) + h * 9, d.z + Math.sin(th) * r);
        }
        a.needsUpdate = true;
      });
    }
  }

  // ------------------------------------------- the standpipe and the queue
  {
    const py = groundHeight(PIPE.x, PIPE.z);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 2.6, 7), metal);
    pipe.position.set(PIPE.x, py + 1.3, PIPE.z);
    pipe.castShadow = true;
    group.add(pipe);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.9, 6), metal);
    spout.rotation.z = Math.PI / 2;
    spout.position.set(PIPE.x + 0.45, py + 2.3, PIPE.z);
    group.add(spout);

    const canMat = new THREE.MeshStandardMaterial({ color: W.can, roughness: 0.85 });
    const cans = [];
    const n = W.cans ?? 0;
    for (let i = 0; i < n; i += 1) {
      const x = PIPE.x + 0.9 + (i % 2) * 0.95;
      const z = PIPE.z - 0.8 - Math.floor(i / 2) * 1.05;
      const tipped = W.mode === 'dry' && i % 3 !== 0;
      cans.push({
        x, y: groundHeight(x, z) + (tipped ? 0.26 : 0.42), z,
        s: 1, sy: 1, ry: rnd() * 3, rz: tipped ? 1.57 : 0,
      });
    }
    if (cans.length) {
      ctx.scatter(new THREE.BoxGeometry(0.62, 0.84, 0.46), canMat, cans);
    }

    if (W.mode === 'ration') {
      // One drop at a time into the first can. The queue is the point: the
      // tap works, it just does not work fast.
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 6), wet);
      group.add(drop);
      const y0 = py + 2.2;
      const yEnd = py + 0.85;
      moving.push((dt, t) => {
        const k = (t * 0.75) % 1;
        drop.position.set(PIPE.x + 0.9, y0 - (y0 - yEnd) * k * k, PIPE.z);
        drop.visible = k < 0.96;
      });

      // Four people waiting, shuffling a half step every few seconds.
      const people = [];
      const skin = new THREE.MeshStandardMaterial({ color: W.person, roughness: 1 });
      for (let i = 0; i < 4; i += 1) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.0, 3, 6), skin);
        body.position.y = 0.95;
        body.castShadow = true;
        g.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), skin);
        head.position.y = 1.8;
        g.add(head);
        const z = PIPE.z - 2.6 - i * 1.5;
        g.position.set(PIPE.x + 1.7, groundHeight(PIPE.x + 1.7, z), z);
        group.add(g);
        people.push({ g, z0: z, phase: i * 0.6 });
      }
      moving.push((dt, t) => {
        people.forEach((p) => {
          const s = Math.sin(t * 0.5 + p.phase);
          p.g.position.z = p.z0 + s * 0.26;
          p.g.rotation.y = Math.sin(t * 0.3 + p.phase) * 0.18;
        });
      });
    }
  }

  // ------------------------------------------------------- the price sign
  {
    const sy = groundHeight(SIGN.x, SIGN.z);
    const TILT = -0.55;                 // the face is angled toward the road
    const FACE_W = 6.2;
    const FACE_H = 4.0;
    const LEG_H = 3.0;

    // The face's own axes in world space. The legs and the backing board are
    // placed along these rather than along world x/z: offsetting the backing
    // board in world z put it beside the sign instead of behind it, and the
    // legs ended up standing in front of the text.
    const ax = { x: Math.cos(TILT), z: -Math.sin(TILT) };   // along the face
    const nz = { x: Math.sin(TILT), z: Math.cos(TILT) };    // out of the face

    const tex = signTexture(THREE, W.notice, W.signBg, W.signInk, W.signAlert);
    // The face sits ON TOP of the legs, not over them. It used to be centred
    // low enough that both legs crossed the bottom third of the board, which
    // is exactly where the last line of the notice is printed.
    const faceY = sy + LEG_H + FACE_H / 2;

    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(FACE_W, FACE_H),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }),
    );
    face.position.set(SIGN.x, faceY, SIGN.z);
    face.rotation.y = TILT;
    group.add(face);

    // A solid backing a hair behind the face, so the notice is not see-through
    // from the road and has a visible edge.
    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(FACE_W + 0.24, FACE_H + 0.24), dark,
    );
    back.position.set(SIGN.x - nz.x * 0.07, faceY, SIGN.z - nz.z * 0.07);
    back.rotation.y = TILT;
    group.add(back);

    [-2.3, 2.3].forEach((dx) => {
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.13, LEG_H, 6), metal,
      );
      leg.position.set(
        SIGN.x + dx * ax.x - nz.x * 0.16,
        sy + LEG_H / 2,
        SIGN.z + dx * ax.z - nz.z * 0.16,
      );
      leg.castShadow = true;
      group.add(leg);
    });

    if (W.signAlert) {
      // A red lamp on the ration notice, because a notice nobody looks at
      // twice is not a notice.
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xff4422 }),
      );
      bulb.position.set(SIGN.x, faceY + FACE_H / 2 + 0.5, SIGN.z);
      group.add(bulb);
      const glow = new THREE.PointLight(0xff4422, 0, 16, 2);
      glow.position.copy(bulb.position);
      group.add(glow);
      moving.push((dt, t) => {
        const on = Math.sin(t * 2.6) > 0;
        bulb.visible = on;
        glow.intensity = on ? 6 : 0;
      });
    }
  }

  if (!moving.length) return {};
  return {
    update(dt, t) { moving.forEach((fn) => fn(dt, t)); },
  };
}

/** A painted roadside notice: a few centred lines on a flat board. */
function signTexture(THREE, lines, bg, ink, alert) {
  const c = document.createElement('canvas');
  c.width = 820; c.height = 536;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = ink;
  g.lineWidth = 8;
  g.strokeRect(16, 16, c.width - 32, c.height - 32);

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const n = lines.length;
  const lead = (c.height - 92) / n;
  lines.forEach((ln, i) => {
    const big = i === 1;
    g.fillStyle = big && alert ? '#FF6A4A' : ink;
    let size = big ? 96 : 52;
    g.font = `700 ${size}px "Courier New", monospace`;
    while (g.measureText(ln).width > c.width - 90 && size > 18) {
      size -= 4;
      g.font = `700 ${size}px "Courier New", monospace`;
    }
    g.fillText(ln, c.width / 2, 54 + lead * (i + 0.5));
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
