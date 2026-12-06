// 3D dice table: three.js for drawing, Rapier for real rigid-body physics.
//
// Fairness: the engine's random roll decides the faces first. The physics
// throw is simulated for real, then each die is "relabelled" (its artwork
// rotated by a cube symmetry) so the face that physically lands up shows the
// face the engine rolled. Throw strength and angle never change an outcome.

import { COLORS, INK, PEN, PAPER } from './theme.js';

const THREE_URL = 'three';
const ROUNDED_URL = 'three/addons/geometries/RoundedBoxGeometry.js';
const RAPIER_URL = 'https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.12.0/rapier.es.js';

const W = 3.2; // table half width
const D = 4.2; // table half depth
const FAR = -D + 1.5; // far wall of the rolling area (tray sits beyond it)
const TRAY_Z = -D + 0.65;
const TRAY_SCALE = 0.72;
// Material order of a box: +x -x +y -y +z -z. Opposites: $-Y, D-C, I-E.
const FACE_ORDER = ['D', 'C', '$', 'Y', 'I', 'E'];
const AXES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

export async function create3D(table, imp) {
  const THREE = await imp(THREE_URL);
  const { RoundedBoxGeometry } = await imp(ROUNDED_URL);
  const RAPIER = (await imp(RAPIER_URL)).default;
  await RAPIER.init();
  try {
    await document.fonts.load('700 100px "Cabin Sketch"');
  } catch {}

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const canvas = renderer.domElement;
  canvas.className = 'v3';
  table.append(canvas);

  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 2.35));
  const sun = new THREE.DirectionalLight(0xffffff, 0.95);
  sun.position.set(-3, 10, 4);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  const camBase = new THREE.Vector3();

  function resize() {
    const w = table.clientWidth || 300;
    const h = table.clientHeight || 300;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const t = Math.tan((camera.fov * Math.PI) / 360);
    const d = Math.max((D + 0.5) / t, (W + 0.45) / (t * camera.aspect));
    camera.position.set(0, d, d * 0.22);
    camera.lookAt(0, 0, 0);
    camBase.copy(camera.position);
    camera.updateProjectionMatrix();
  }
  resize();
  new ResizeObserver(resize).observe(table);

  // ---- artwork ----
  function faceTexture(face) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = PAPER;
    x.fillRect(0, 0, 256, 256);
    x.strokeStyle = 'rgba(107,101,93,0.28)';
    x.lineWidth = 3;
    x.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const o = 150 + i * 16 + Math.random() * 5;
      x.beginPath();
      x.moveTo(o, 236 + Math.random() * 4);
      x.lineTo(o + 30, 200 + Math.random() * 6);
      x.stroke();
    }
    x.font = '700 172px "Cabin Sketch", "Arial Black", sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.lineWidth = 9;
    x.strokeStyle = INK;
    x.strokeText(face, 128, 138);
    x.fillStyle = COLORS[face];
    x.fillText(face, 128, 138);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  const materials = FACE_ORDER.map((f) => new THREE.MeshLambertMaterial({ map: faceTexture(f) }));

  // Smooth noise by position, so duplicated vertices move together (no cracks).
  const noise = (x, y, z, s) =>
    Math.sin(x * 5.1 + s) * Math.sin(y * 4.3 + s * 1.7) * Math.sin(z * 4.7 + s * 0.6) +
    0.5 * Math.sin(x * 9.3 + y * 7.1 + z * 8.2 + s * 2.3);

  function wobbled(base, push, amp, seed) {
    const g = base.clone();
    const p = g.attributes.position;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const k = push + amp * noise(p.getX(i), p.getY(i), p.getZ(i), seed);
      p.setXYZ(i, p.getX(i) + n.getX(i) * k, p.getY(i) + n.getY(i) * k, p.getZ(i) + n.getZ(i) * k);
    }
    p.needsUpdate = true;
    return g;
  }
  const baseGeo = new RoundedBoxGeometry(1, 1, 1, 5, 0.16);
  const dieGeo = wobbled(baseGeo, 0, 0.022, 1.3); // slightly lumpy, never a perfect cube
  const hulls = [0, 1, 2].map((i) => wobbled(baseGeo, 0.05, 0.03, 4 + i * 2.9)); // pencil outline, 3 "boil" frames

  function shadowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    x.beginPath();
    x.arc(64, 64, 58, 0, Math.PI * 2);
    x.clip();
    x.strokeStyle = 'rgba(90,84,76,0.55)';
    x.lineWidth = 3;
    for (let i = -128; i < 128; i += 9) {
      x.beginPath();
      x.moveTo(i, 128);
      x.lineTo(i + 128, 0);
      x.stroke();
    }
    return new THREE.CanvasTexture(c);
  }
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false });
  const shadowGeo = new THREE.PlaneGeometry(1.7, 1.7);

  function makeDie() {
    const pivot = new THREE.Group();
    const mesh = new THREE.Mesh(dieGeo, materials);
    const hullMat = new THREE.MeshBasicMaterial({ color: PEN, side: THREE.BackSide });
    const hull = new THREE.Mesh(hulls[0], hullMat);
    mesh.add(hull);
    pivot.add(mesh);
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    pivot.visible = shadow.visible = false;
    scene.add(pivot, shadow);
    return { pivot, mesh, hull, hullMat, shadow, face: '$', tween: null, sel: false, lift: 0 };
  }
  const pool = Array.from({ length: 6 }, makeDie);
  let roll = []; // dice of the current throw, by roll index (null once kept)
  let tray = [];
  const free = () => pool.filter((d) => !roll.includes(d) && !tray.includes(d));
  const hide = (d) => {
    d.pivot.visible = d.shadow.visible = false;
    d.tween = null;
    setSel(d, false);
  };
  function setSel(d, on) {
    d.sel = on;
    d.hullMat.color.set(on ? COLORS[d.face] : PEN);
    d.hull.scale.setScalar(on ? 1.09 : 1);
  }

  // ---- physics ----
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const rnd = (a, b) => a + Math.random() * (b - a);

  function simulate(n, from) {
    const dir = from === 'cpu' ? 1 : -1;
    const z0 = from === 'cpu' ? FAR + 0.6 : D - 0.6;
    let best = null;
    for (let attempt = 0; attempt < 10; attempt++) {
      const world = new RAPIER.World({ x: 0, y: -42, z: 0 });
      const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      const wall = (hx, hy, hz, x, y, z, bounce) =>
        world.createCollider(
          RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0.6).setRestitution(bounce),
          fixed,
        );
      wall(20, 0.5, 20, 0, -0.5, 0, 0.28); // felt-ish table: a little bounce, not much
      wall(0.5, 12, D + 2, W + 0.5, 12, 0, 0.45); // rails kick back harder
      wall(0.5, 12, D + 2, -W - 0.5, 12, 0, 0.45);
      wall(W + 2, 12, 0.5, 0, 12, D + 0.5, 0.45);
      wall(W + 2, 12, 0.5, 0, 12, FAR - 0.5, 0.45);
      const bodies = [];
      const spread = Math.min(1.05, (2 * W - 1.4) / Math.max(1, n - 1));
      for (let i = 0; i < n; i++) {
        q.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
        const speed = rnd(10, 14);
        const body = world.createRigidBody(
          RAPIER.RigidBodyDesc.dynamic()
            .setTranslation((i - (n - 1) / 2) * spread + rnd(-0.12, 0.12), 0.9 + rnd(0, 0.6) + (i % 2) * 0.5, z0 + rnd(-0.25, 0.25))
            .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
            .setLinvel(rnd(-1.8, 1.8), rnd(3, 5.5), dir * speed)
            // Tumble forward like a real throw (spin about the x axis), plus some wobble.
            .setAngvel({ x: dir * rnd(10, 22), y: rnd(-8, 8), z: rnd(-8, 8) })
            .setLinearDamping(0.12)
            .setAngularDamping(0.35)
            .setCcdEnabled(true),
        );
        world.createCollider(
          RAPIER.ColliderDesc.roundCuboid(0.4, 0.4, 0.4, 0.1).setRestitution(0.3).setFriction(0.5).setDensity(1.2),
          body,
        );
        bodies.push(body);
      }
      const frames = [];
      const impacts = [];
      const vy = new Array(n).fill(0);
      let calm = 0;
      for (let step = 0; step < 480 && calm < 12; step++) {
        world.step();
        const f = new Float32Array(n * 7);
        let moving = false;
        let hit = 0;
        bodies.forEach((bd, i) => {
          const t = bd.translation();
          const rq = bd.rotation();
          f.set([t.x, t.y, t.z, rq.x, rq.y, rq.z, rq.w], i * 7);
          const lv = bd.linvel();
          const av = bd.angvel();
          if (vy[i] < -5 && lv.y > -1) hit = Math.max(hit, -vy[i]); // a hard landing
          vy[i] = lv.y;
          if (Math.hypot(lv.x, lv.y, lv.z) > 0.05 || Math.hypot(av.x, av.y, av.z) > 0.05) moving = true;
        });
        if (hit) impacts.push([frames.length, Math.min(1, hit / 14)]);
        frames.push(f);
        calm = moving ? 0 : calm + 1;
      }
      world.free();
      const last = frames[frames.length - 1];
      const up = [];
      let flat = calm >= 12;
      for (let i = 0; i < n; i++) {
        q.set(last[i * 7 + 3], last[i * 7 + 4], last[i * 7 + 5], last[i * 7 + 6]);
        let bi = 0;
        let bd = -2;
        AXES.forEach((ax, k) => {
          const y = v.set(ax[0], ax[1], ax[2]).applyQuaternion(q).y;
          if (y > bd) {
            bd = y;
            bi = k;
          }
        });
        up.push(bi);
        if (bd < 0.985 || Math.abs(last[i * 7 + 1] - 0.5) > 0.07) flat = false;
      }
      best = { frames, up, impacts };
      if (flat) break;
    }
    return best;
  }

  // ---- playback ----
  let play = null;
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  function apply(frames, at) {
    const last = frames.length - 1;
    const i0 = Math.min(Math.floor(at), last);
    const i1 = Math.min(i0 + 1, last);
    const k = Math.min(1, Math.max(0, at - i0));
    const f0 = frames[i0];
    const f1 = frames[i1];
    roll.forEach((d, i) => {
      if (!d) return;
      const o = i * 7;
      d.pivot.position.set(f0[o] + (f1[o] - f0[o]) * k, f0[o + 1] + (f1[o + 1] - f0[o + 1]) * k, f0[o + 2] + (f1[o + 2] - f0[o + 2]) * k);
      qa.set(f0[o + 3], f0[o + 4], f0[o + 5], f0[o + 6]);
      qb.set(f1[o + 3], f1[o + 4], f1[o + 5], f1[o + 6]);
      d.pivot.quaternion.slerpQuaternions(qa, qb, k);
    });
  }
  // Small camera kick on hard landings.
  let shake = 0;

  let boil = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    if (play) {
      const at = ((now - play.t0) / 1000) * 60;
      apply(play.frames, at);
      while (play.impacts.length && play.impacts[0][0] <= at) shake = Math.max(shake, 0.05 + 0.1 * play.impacts.shift()[1]);
      if (at >= play.frames.length - 1) {
        const done = play.done;
        play = null;
        done();
      }
    }
    for (const d of pool) {
      if (d.tween) {
        const k = Math.min(1, (now - d.tween.t0) / d.tween.dur);
        const e = 1 - Math.pow(1 - k, 3);
        d.pivot.position.lerpVectors(d.tween.from, d.tween.to, e);
        d.pivot.position.y += Math.sin(e * Math.PI) * 0.8;
        d.pivot.scale.setScalar(d.tween.s0 + (d.tween.s1 - d.tween.s0) * e);
        if (k >= 1) d.tween = null;
      }
      if (d.pivot.visible) {
        const h = Math.max(0, d.pivot.position.y - 0.5);
        d.shadow.position.set(d.pivot.position.x + 0.14 + h * 0.12, 0.01, d.pivot.position.z + 0.16 + h * 0.12);
        d.shadow.scale.setScalar(d.pivot.scale.x * (1 + h * 0.08));
      }
    }
    // Pencil "boil" only while dice move; at rest the lines hold still.
    const moving = !!play || pool.some((d) => d.tween);
    const b = moving ? Math.floor(now / 190) % 3 : 0;
    // Selected dice float up a touch; let go and they settle back.
    for (const d of pool) {
      const target = d.sel ? 0.22 : 0;
      d.lift += (target - d.lift) * 0.25;
      if (d.pivot.visible) {
        v.set(0, d.lift, 0).applyQuaternion(qa.copy(d.pivot.quaternion).invert());
        d.mesh.position.copy(v);
      }
    }
    if (shake > 0.002) {
      camera.position.set(camBase.x + (Math.random() - 0.5) * shake, camBase.y + (Math.random() - 0.5) * shake * 0.5, camBase.z + (Math.random() - 0.5) * shake);
      shake *= 0.82;
    } else if (shake) {
      shake = 0;
      camera.position.copy(camBase);
    }
    if (b !== boil) {
      boil = b;
      for (const d of pool) d.hull.geometry = hulls[(b + pool.indexOf(d)) % 3];
    }
    renderer.render(scene, camera);
  }
  requestAnimationFrame(tick);

  // ---- picking ----
  let selectable = false;
  let onPick = null;
  const ray = new THREE.Raycaster();
  canvas.addEventListener('pointerup', (ev) => {
    if (!selectable || !onPick || play) return;
    const r = canvas.getBoundingClientRect();
    const p = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(p, camera);
    const live = roll.filter(Boolean);
    const hit = ray.intersectObjects(live.map((d) => d.mesh), false)[0];
    if (hit) onPick(roll.findIndex((d) => d && d.mesh === hit.object));
  });

  const trayPos = (i) => new THREE.Vector3((i - 2.5) * 0.98, 0.5 * TRAY_SCALE, TRAY_Z);

  return {
    kind: '3d',
    throw(faces, from, instant) {
      roll.forEach((d) => d && hide(d));
      roll = [];
      const sim = simulate(faces.length, from);
      const spare = free();
      roll = faces.map((face, i) => {
        const d = spare[i];
        d.face = face;
        d.pivot.scale.setScalar(1);
        // Rotate the artwork so the rolled face is the one that lands up.
        const want = AXES[FACE_ORDER.indexOf(face)];
        const got = AXES[sim.up[i]];
        d.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(...want), new THREE.Vector3(...got));
        d.pivot.visible = d.shadow.visible = true;
        return d;
      });
      if (instant) {
        apply(sim.frames, sim.frames.length - 1);
        return Promise.resolve();
      }
      apply(sim.frames, 0);
      return new Promise((done) => {
        play = { frames: sim.frames, impacts: [...sim.impacts], t0: performance.now(), done };
      });
    },
    setSelectable(on, cb) {
      selectable = on;
      onPick = cb;
    },
    setSelected(indices) {
      roll.forEach((d, i) => d && setSel(d, indices.includes(i)));
    },
    keep(indices) {
      for (const i of indices) {
        const d = roll[i];
        if (!d) continue;
        roll[i] = null;
        setSel(d, false);
        d.tween = { from: d.pivot.position.clone(), to: trayPos(tray.length), s0: 1, s1: TRAY_SCALE, t0: performance.now(), dur: 420 };
        tray.push(d);
      }
      return new Promise((r) => setTimeout(r, 460));
    },
    placeTray(faces) {
      const spare = free();
      faces.forEach((face, i) => {
        const d = spare[i];
        if (!d) return;
        d.face = face;
        d.pivot.quaternion.identity();
        d.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(...AXES[FACE_ORDER.indexOf(face)]), new THREE.Vector3(0, 1, 0));
        d.pivot.position.copy(trayPos(tray.length));
        d.pivot.scale.setScalar(TRAY_SCALE);
        d.pivot.visible = d.shadow.visible = true;
        tray.push(d);
      });
    },
    clearTray() {
      tray.forEach(hide);
      tray = [];
    },
    clearAll() {
      play = null;
      pool.forEach(hide);
      roll = [];
      tray = [];
    },
  };
}
