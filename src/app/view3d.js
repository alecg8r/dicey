// 3D dice table: three.js for drawing, Rapier for real rigid-body physics.
//
// Fairness: the engine's random roll decides the faces first. The physics
// throw is simulated for real, then each die is "relabelled" (its artwork
// rotated by a cube symmetry) so the face that physically lands up shows the
// face the engine rolled. Throw strength and angle never change an outcome.

import { COLORS, INK, PEN, PAPER } from './theme.js';
import { drawLetter } from './letters.js';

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
    drawLetter(x, face, 0, 0, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.userData = { c, x };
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
  function shadowTex(kind) {
    if (kind === 'hatch') return shadowTexture();
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    if (kind === 'ink') {
      x.fillStyle = 'rgba(8,14,10,0.62)';
      x.beginPath();
      x.arc(64, 64, 50, 0, Math.PI * 2);
      x.fill();
    } else {
      const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
      g.addColorStop(0, 'rgba(6,12,8,0.85)');
      g.addColorStop(0.5, 'rgba(6,12,8,0.5)');
      g.addColorStop(1, 'rgba(10,16,12,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 128, 128);
    }
    return new THREE.CanvasTexture(c);
  }
  const SHADOWS = {};
  for (const k of ['hatch', 'soft', 'ink', 'long']) SHADOWS[k] = shadowTex(k);
  const SH_OFF = { hatch: [0.14, 0.16, 1], soft: [0.06, 0.1, 1.05], ink: [0.2, 0.24, 0.92], long: [0.42, 0.36, 1.2] };
  let shadowMode = 'hatch', selMode = 'outline';
  const shadowMat = new THREE.MeshBasicMaterial({ map: SHADOWS.hatch, transparent: true, depthWrite: false });
  const ringGeo = new THREE.RingGeometry(0.62, 0.78, 40);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0.95, depthWrite: false });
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
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    pivot.visible = shadow.visible = false;
    scene.add(pivot, shadow, ring);
    return { pivot, mesh, hull, hullMat, shadow, ring, face: '$', tween: null, sel: false, lift: 0 };
  }
  const pool = Array.from({ length: 6 }, makeDie);
  let roll = []; // dice of the current throw, by roll index (null once kept)
  let tray = [];
  // Player-chosen looks: where kept dice go, how a bust plays, how big moments feel.
  let keptMode = 'row', bustMode = 'stamp', feelK = 1, groupId = 0;
  const free = () => pool.filter((d) => !roll.includes(d) && !tray.includes(d));
  const hide = (d) => {
    d.pivot.visible = d.shadow.visible = false;
    d.ring.visible = false;
    d.tween = null;
    d.lock = false;
    setSel(d, false);
  };
  // Locked dice (kept for good) wear a thick green rim so they read at a glance.
  const GREEN = 0x2bd46a;
  function setSel(d, on) {
    d.sel = on;
    if (!on && d.lock) {
      d.hullMat.color.set(GREEN);
      d.hull.scale.setScalar(1.17);
      return;
    }
    const col = selMode === 'green' ? GREEN : selMode === 'white' ? 0xffffff : selMode === 'gold' ? 0xffd400 : selMode === 'glow' ? 0x9be3a5 : COLORS[d.face];
    d.hullMat.color.set(on && selMode !== 'ring' ? col : PEN);
    d.hull.scale.setScalar(on ? (selMode === 'gold' || selMode === 'white' || selMode === 'green' ? 1.15 : selMode === 'glow' ? 1.13 : selMode === 'ring' ? 1 : 1.09) : 1);
  }
  // A die lying square on the table with its letter up and reading the right way.
  const FACE_YAW = { $: Math.PI, D: Math.PI * 1.5, I: Math.PI, C: Math.PI * 0.5, E: Math.PI, Y: Math.PI };
  const UP = new THREE.Vector3(0, 1, 0);
  function upright(face) {
    const want = new THREE.Vector3(...AXES[FACE_ORDER.indexOf(face)]);
    return new THREE.Quaternion().setFromAxisAngle(UP, FACE_YAW[face] ?? 0).multiply(new THREE.Quaternion().setFromUnitVectors(want, UP));
  }
  function setLock(d, on) {
    d.lock = on;
    setSel(d, false);
  }

  // ---- physics ----
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const rnd = (a, b) => a + Math.random() * (b - a);
  // Ease that lands and bounces twice, like a die dropped on felt.
  const bounce = (k) => {
    if (k < 0.55) return (k / 0.55) ** 2;
    if (k < 0.82) return 1 - 0.12 * Math.sin(((k - 0.55) / 0.27) * Math.PI);
    return 1 - 0.035 * Math.sin(((k - 0.82) / 0.18) * Math.PI);
  };

  // start: optional [{p, q}] per die (dice thrown from the hand); power 0..1 sets throw strength.
  function simulate(n, from, start = null, power = 0.6) {
    const dir = from === 'cpu' ? 1 : -1;
    const z0 = from === 'cpu' ? FAR + 0.6 : D - 0.6;
    const pw = 0.62 + 0.38 * power;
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
        const s = start?.[i];
        if (s) q.copy(s.q);
        else q.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
        const speed = rnd(10, 14) * pw;
        const body = world.createRigidBody(
          RAPIER.RigidBodyDesc.dynamic()
            .setTranslation(
              s ? s.p.x : (i - (n - 1) / 2) * spread + rnd(-0.12, 0.12),
              s ? s.p.y : 0.9 + rnd(0, 0.6) + (i % 2) * 0.5,
              s ? s.p.z : z0 + rnd(-0.25, 0.25),
            )
            .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
            .setLinvel(rnd(-1.8, 1.8) - (s ? s.p.x * 0.35 : 0), rnd(3, 5.5) * (s ? 0.6 : 1), dir * speed)
            // Tumble forward like a real throw (spin about the x axis), plus some wobble.
            .setAngvel({ x: dir * rnd(10, 22) * pw, y: rnd(-8, 8), z: rnd(-8, 8) })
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
      const events = []; // [frame, strength 0..1, 'floor' | 'die' | 'wall']
      const pv = new Array(n).fill(null);
      const lastEv = new Array(n).fill(-9);
      let calm = 0;
      for (let step = 0; step < 480 && calm < 12; step++) {
        world.step();
        const f = new Float32Array(n * 7);
        let moving = false;
        bodies.forEach((bd, i) => {
          const t = bd.translation();
          const rq = bd.rotation();
          f.set([t.x, t.y, t.z, rq.x, rq.y, rq.z, rq.w], i * 7);
          const lv = bd.linvel();
          const av = bd.angvel();
          // A sudden change in velocity is a contact: a landing, a rail or another die.
          const o = pv[i];
          if (o) {
            const dv = Math.hypot(lv.x - o[0], lv.y - o[1] + 0.7, lv.z - o[2]);
            if (dv > 2 && step - lastEv[i] > 3) {
              const kind = t.y < 0.8 && o[1] < -0.8 ? 'floor' : Math.abs(t.x) > W - 0.9 || t.z > D - 0.9 || t.z < FAR + 0.9 ? 'wall' : 'die';
              events.push([frames.length, Math.min(1, dv / 13), kind]);
              lastEv[i] = step;
            }
          }
          pv[i] = [lv.x, lv.y, lv.z];
          if (Math.hypot(lv.x, lv.y, lv.z) > 0.05 || Math.hypot(av.x, av.y, av.z) > 0.05) moving = true;
        });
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
      best = { frames, up, events };
      if (flat) break;
    }
    return best;
  }

  // ---- the hand: dice held before a throw ----
  // Slots sit near the thrower's edge, two rows apart in height so the
  // physics never starts with dice inside each other.
  let hand = null;
  let lean = 0;
  function handSlots(n, from) {
    const dir = from === 'cpu' ? 1 : -1;
    const zc = from === 'cpu' ? FAR + 1.0 : D - 1.05;
    const per = n > 3 ? Math.ceil(n / 2) : n;
    return Array.from({ length: n }, (_, i) => {
      const row = i < per ? 0 : 1;
      const k = row ? i - per : i;
      const m = row ? n - per : per;
      return new THREE.Vector3((k - (m - 1) / 2) * 1.1 + row * 0.35, 1.35 + row * 1.15, zc + row * dir * 0.45);
    });
  }
  const axis = () => v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().clone();
  const spin = new THREE.Quaternion();
  const off = new THREE.Vector3();
  function holdTick(now, dt) {
    const h = hand;
    // Power builds over about a second, fast at first.
    const raw = Math.max(0, Math.min(1, (now - h.t0 - 120) / 1000));
    h.p = h.auto ?? 1 - Math.pow(1 - raw, 2);
    const amp = 0.035 + 0.2 * h.p;
    h.dice.forEach((d, i) => {
      const a = h.arrive[i];
      const k = Math.max(0, Math.min(1, (now - a.t0) / 240));
      const e = 1 - Math.pow(1 - k, 3);
      d.pivot.position.lerpVectors(a.from, h.slots[i], e);
      d.pivot.position.y += Math.sin(e * Math.PI) * a.arc;
      d.pivot.scale.setScalar(a.s0 + (1 - a.s0) * e);
      // Rattle: quick, uneven jolts like dice knocking around in a closed hand.
      const t = now * 0.001;
      off.set(
        Math.sin(t * 31 + i * 1.7) + 0.6 * Math.sin(t * 53 + i),
        0.6 * Math.sin(t * 41 + i * 2.3),
        Math.sin(t * 37 + i * 0.9) + 0.5 * Math.sin(t * 61 + i * 3.1),
      ).multiplyScalar(amp * 0.5 * e);
      off.x += Math.sin(t * 9) * 0.12 * h.p; // the whole hand sways
      d.pivot.position.add(off);
      spin.setFromAxisAngle(h.axes[i], (0.004 + 0.022 * h.p) * dt);
      d.pivot.quaternion.premultiply(spin);
    });
    if (now >= h.nextClick) {
      fx.rattle?.(h.p, h.from);
      h.nextClick = now + (150 - 105 * h.p) * rnd(0.6, 1.3);
    }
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
  let fx = {};
  let dull = 0;
  let dullTo = 0;
  let shiverAt = -1e9;

  let boil = 0;
  let prev = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    // Clamped frame time: a slow frame (first shader compile, a busy phone)
    // slows the throw down for a moment instead of skipping it.
    const dt = prev ? Math.min(now - prev, 34) : 16.7;
    prev = now;
    if (play) {
      play.at += dt * 0.06;
      const at = play.at;
      apply(play.frames, at);
      while (play.events.length && play.events[0][0] <= at) {
        const [, k, kind] = play.events.shift();
        if (kind === 'floor' && k > 0.3) shake = Math.max(shake, (0.02 + 0.09 * k) * feelK);
        fx.hit?.(k, kind, play.from);
      }
      if (at >= play.frames.length - 1) {
        const done = play.done;
        play = null;
        done();
      }
    }
    for (const d of pool) {
      if (d.tween) {
        const tw = d.tween;
        const k = Math.max(0, Math.min(1, (now - tw.t0) / tw.dur));
        const e = tw.drop ? bounce(k) : 1 - Math.pow(1 - k, 3);
        d.pivot.position.lerpVectors(tw.from, tw.to, e);
        d.pivot.position.y += Math.sin(Math.min(1, e) * Math.PI) * (tw.arc ?? 0.8);
        d.pivot.scale.setScalar(tw.s0 + (tw.s1 - tw.s0) * Math.min(1, e));
        if (tw.q1) d.pivot.quaternion.slerpQuaternions(tw.q0, tw.q1, Math.min(1, e));
        if (k >= 1) {
          d.tween = null;
          tw.end?.();
        }
      }
      if (d.pivot.visible) {
        const h = Math.max(0, d.pivot.position.y - 0.5);
        const [ox, oz, ss] = SH_OFF[shadowMode];
        const lh = h + d.lift;
        d.shadow.position.set(d.pivot.position.x + ox + lh * 0.12, 0.01, d.pivot.position.z + oz + lh * 0.12);
        d.shadow.scale.setScalar(d.pivot.scale.x * ss * (1 + lh * 0.12));
        d.ring.visible = d.sel && selMode === 'ring';
        if (d.ring.visible) {
          d.ring.position.set(d.pivot.position.x, 0.02, d.pivot.position.z);
          d.ring.scale.setScalar(d.pivot.scale.x * (1 + 0.06 * Math.sin(now / 140)));
        }
      }
    }
    if (hand) holdTick(now, dt);
    // Bust: the dice shiver, then fade to grey.
    const sv = now - shiverAt;
    const shiver = sv < 420 ? 0.09 * (1 - sv / 420) : 0;
    if (dull !== dullTo) {
      dull += Math.sign(dullTo - dull) * Math.min(Math.abs(dullTo - dull), dt / 380);
      const c = 1 - 0.38 * dull;
      for (const m of materials) m.color.setRGB(c, c * 0.985, c * 0.96);
    }
    // Pencil "boil" only while dice move; at rest the lines hold still.
    const moving = !!play || !!hand || pool.some((d) => d.tween);
    const b = moving ? Math.floor(now / 190) % 3 : 0;
    // Selected dice float up a touch; let go and they settle back.
    for (const d of pool) {
      const target = d.sel ? (selMode === 'glow' ? 0.42 : selMode === 'ring' ? 0.12 : 0.22) : 0;
      d.lift += (target - d.lift) * 0.25;
      if (d.pivot.visible) {
        const j = shiver && roll.includes(d) ? Math.sin(sv * 0.11 + pool.indexOf(d) * 2) * shiver : 0;
        v.set(j, d.lift, j * 0.5).applyQuaternion(qa.copy(d.pivot.quaternion).invert());
        d.mesh.position.copy(v);
      }
    }
    // The camera leans in a touch while dice are held, and kicks on hard landings.
    lean += ((hand ? 0.05 * hand.p : 0) - lean) * 0.12;
    camera.position.copy(camBase).multiplyScalar(1 - lean);
    if (shake > 0.002) {
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake * 0.5;
      camera.position.z += (Math.random() - 0.5) * shake;
      shake *= 0.82;
    } else shake = 0;
    if (b !== boil) {
      boil = b;
      for (const d of pool) d.hull.geometry = hulls[(b + pool.indexOf(d)) % 3];
    }
    renderer.render(scene, camera);
  }
  // Warm-up: compile shaders, upload textures and run the physics once now,
  // while the intro plays, so the very first roll animates like every other.
  for (const d of pool) {
    d.pivot.visible = d.shadow.visible = true;
    d.pivot.scale.setScalar(1e-4);
    d.shadow.scale.setScalar(1e-4);
  }
  materials.forEach((m) => renderer.initTexture(m.map));
  renderer.initTexture(shadowMat.map);
  renderer.compile(scene, camera);
  renderer.render(scene, camera);
  for (const d of pool) {
    d.pivot.visible = d.shadow.visible = false;
    d.pivot.scale.setScalar(1);
  }
  simulate(6, 'player');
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

  // Where each kept die sits, for the chosen layout.
  //   row:  one even row along the far edge.
  //   sets: each keep is its own little cluster, so you can read how the turn was built.
  //   mini: small dice tucked into the far left corner, leaving the table clear.
  function traySlots() {
    const n = tray.length;
    if (keptMode === 'column') return tray.map((d, i) => ({ p: new THREE.Vector3(-W + 0.42, 0.5 * 0.6, -D + 0.6 + i * 0.66), s: 0.6 }));
    if (keptMode === 'mini') return tray.map((d, i) => ({ p: new THREE.Vector3(-W + 0.45 + i * 0.58, 0.5 * 0.5, -D + 0.5), s: 0.5 }));
    if (keptMode === 'sets') {
      const step = 0.8, gap = 0.42;
      let x = 0;
      const xs = tray.map((d, i) => (i && d.group !== tray[i - 1].group ? (x += step + gap) : i ? (x += step) : x));
      const k = Math.min(1, (2 * W - 0.6) / Math.max(1, x + step));
      return tray.map((d, i) => {
        const r = Math.sin(pool.indexOf(d) * 7.3 + d.group * 3.1);
        return { p: new THREE.Vector3((xs[i] - x / 2) * k, 0.5 * TRAY_SCALE * k, TRAY_Z + r * 0.09), s: TRAY_SCALE * k };
      });
    }
    return tray.map((d, i) => ({ p: new THREE.Vector3((i - (n > 5 ? n : 5) / 2 + 0.5) * 1.02, 0.5 * TRAY_SCALE, TRAY_Z), s: TRAY_SCALE }));
  }
  // Slide every kept die to its slot; the new ones arc over from the table.
  function layoutTray(fresh = [], now = performance.now()) {
    traySlots().forEach(({ p, s }, i) => {
      const d = tray[i];
      const isNew = fresh.includes(d);
      if (!isNew && d.pivot.position.distanceTo(p) < 0.01 && Math.abs(d.pivot.scale.x - s) < 0.01) return;
      d.tween = { from: d.pivot.position.clone(), to: p, s0: d.pivot.scale.x, s1: s, t0: now + (isNew ? fresh.indexOf(d) * 45 : 0), dur: isNew ? 420 : 300, arc: isNew ? 0.8 * feelK : 0 };
    });
  }

  return {
    kind: '3d',
    // Dice skin: one square image per face, in FACE_ORDER's letters.
    skin(imgs) {
      FACE_ORDER.forEach((f, i) => {
        const t = materials[i].map;
        const { c, x } = t.userData;
        const img = imgs?.[f];
        x.clearRect(0, 0, 256, 256);
        if (img) x.drawImage(img, 0, 0, 256, 256);
        else {
          x.fillStyle = PAPER;
          x.fillRect(0, 0, 256, 256);
          drawLetter(x, f, 0, 0, 256);
        }
        t.needsUpdate = true;
      });
    },
    setFx(f) {
      fx = f;
    },
    setLooks(o) {
      const relayout = o.kept && o.kept !== keptMode;
      if (o.kept) keptMode = o.kept;
      if (o.bust) bustMode = o.bust;
      if (o.feel) feelK = o.feel;
      if (o.shadow && SHADOWS[o.shadow]) {
        shadowMode = o.shadow;
        shadowMat.map = SHADOWS[o.shadow];
        shadowMat.needsUpdate = true;
      }
      if (o.sel) {
        selMode = o.sel;
        pool.forEach((d) => d.sel && setSel(d, true));
      }
      if (relayout && tray.length) layoutTray();
    },
    // Pick up n dice (the ones left on the table first, then fresh ones) and hold them.
    grab(n, from, auto) {
      const now = performance.now();
      const dice = roll.filter(Boolean).slice(0, n);
      roll.forEach((d) => d && !dice.includes(d) && hide(d));
      roll = [];
      const spare = pool.filter((d) => !dice.includes(d) && !tray.includes(d));
      const slots = handSlots(n, from);
      const arrive = dice.map((d) => ({ from: d.pivot.position.clone(), s0: d.pivot.scale.x, arc: 0.5, t0: now }));
      while (dice.length < n) {
        const d = spare.shift();
        const i = dice.length;
        setSel(d, false);
        d.tween = null;
        d.pivot.visible = d.shadow.visible = true;
        d.pivot.quaternion.setFromAxisAngle(axis(), rnd(0, 6));
        const fromEdge = slots[i].clone();
        fromEdge.z += from === 'cpu' ? -1.6 : 1.6;
        d.pivot.position.copy(fromEdge);
        arrive.push({ from: fromEdge, s0: 0.2, arc: 0, t0: now + i * 35 });
        dice.push(d);
      }
      dice.forEach((d) => {
        setSel(d, false);
        d.tween = null;
      });
      hand = { dice, slots, from, arrive, axes: dice.map(axis), t0: now, p: 0, auto, nextClick: now + 60 };
    },
    get power() {
      return hand ? hand.p : 0;
    },
    throw(faces, from, instant, power) {
      const held = hand && hand.dice.length === faces.length && hand.from === from ? hand : null;
      hand = null;
      power = Math.max(0.15, power ?? held?.p ?? 0.6);
      roll.forEach((d) => d && !held?.dice.includes(d) && hide(d));
      roll = [];
      const start = held && held.slots.map((p, i) => ({ p, q: held.dice[i].pivot.quaternion.clone() }));
      const sim = simulate(faces.length, from, start, power);
      const spare = held ? held.dice : free();
      roll = faces.map((face, i) => {
        const d = spare[i];
        d.face = face;
        d.tween = null;
        d.pivot.scale.setScalar(1);
        // Rotate the artwork so the rolled face is the one that lands up.
        const want = AXES[FACE_ORDER.indexOf(face)];
        const got = AXES[sim.up[i]];
        d.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(...want), new THREE.Vector3(...got));
        d.pivot.visible = d.shadow.visible = true;
        return d;
      });
      if (instant) {
        // Coming back to a game mid-turn: the dice drop softly into place.
        apply(sim.frames, sim.frames.length - 1);
        const now = performance.now();
        return new Promise((done) => {
          roll.forEach((d, i) => {
            const to = d.pivot.position.clone();
            d.pivot.position.y += 2.4;
            d.tween = { from: d.pivot.position.clone(), to, s0: 1, s1: 1, t0: now + i * 55, dur: 520, arc: 0, drop: true };
            if (i === roll.length - 1) d.tween.end = done;
          });
        });
      }
      apply(sim.frames, 0);
      return new Promise((done) => {
        play = { frames: sim.frames, events: [...sim.events], at: 0, from, done };
      });
    },
    // Bust: shiver, then everything on the table goes grey.
    //   stamp: shiver, then grey.   sweep: the house rakes the dice off the side.
    //   sink:  the dice sink into the felt and are gone.
    bust() {
      const now = performance.now();
      const live = roll.filter(Boolean);
      if (bustMode === 'sweep') {
        const side = Math.random() < 0.5 ? -1 : 1;
        live.sort((a, b) => side * (b.pivot.position.x - a.pivot.position.x)).forEach((d, i) => {
          const to = d.pivot.position.clone();
          to.x += side * (2 * W + 1.5);
          to.z += rnd(-0.4, 0.4);
          d.tween = { from: d.pivot.position.clone(), to, s0: d.pivot.scale.x, s1: 0.9, t0: now + 140 + i * 55, dur: 380, arc: 0.25 * feelK };
        });
        setTimeout(() => (dullTo = 1), 120);
      } else if (bustMode === 'scatter') {
        shiverAt = now;
        live.forEach((d, i) => {
          const from = d.pivot.position.clone();
          const dir = new THREE.Vector3(from.x || rnd(-1, 1), 0, from.z || rnd(-1, 1)).normalize();
          const to = from.clone().addScaledVector(dir, 2 * W + 1);
          d.tween = { from, to, s0: d.pivot.scale.x, s1: 0.8, t0: now + 300 + i * 25, dur: 420, arc: 0.7 * feelK };
        });
        setTimeout(() => (dullTo = 1), 200);
      } else if (bustMode === 'sink') {
        shiverAt = now;
        live.forEach((d, i) => {
          const to = d.pivot.position.clone();
          to.y = -0.55;
          d.tween = { from: d.pivot.position.clone(), to, s0: d.pivot.scale.x, s1: 0.12, t0: now + 320 + i * 70, dur: 560, arc: 0.12 * feelK };
        });
        setTimeout(() => (dullTo = 1), 200);
      } else {
        shiverAt = now;
        setTimeout(() => (dullTo = 1), 160);
      }
    },
    // A hand that pays nothing: the dice just go grey, no shiver. dim(false) brings them back.
    dim(on = true) {
      dullTo = on ? 1 : 0;
    },
    kick(k = 0.12) {
      shake = Math.max(shake, k * feelK);
    },
    // Hot dice: the kept dice hop one by one.
    hop(i, dur = 300) {
      const d = tray[i];
      if (!d) return;
      d.tween = { from: d.pivot.position.clone(), to: d.pivot.position.clone(), s0: d.pivot.scale.x, s1: d.pivot.scale.x, t0: performance.now(), dur, arc: 0.9 * feelK };
    },
    // Hot dice, "rain": the kept dice fly up and drop back onto the table.
    rainTray() {
      const now = performance.now();
      tray.forEach((d, i) => {
        const to = new THREE.Vector3(rnd(-W + 0.8, W - 0.8), 0.5, rnd(-D + 1.6, D - 1.2));
        const from = d.pivot.position.clone();
        d.tween = { from, to, s0: d.pivot.scale.x, s1: 1, t0: now + i * 60, dur: 640, arc: 2.2 * feelK };
      });
      return new Promise((r) => setTimeout(r, 640 + tray.length * 60));
    },
    get trayCount() {
      return tray.length;
    },
    // Hot dice: the kept dice go back on the table, ready to be picked up.
    recallTray() {
      for (const d of tray) roll.push(d);
      tray = [];
    },
    setSelectable(on, cb) {
      selectable = on;
      onPick = cb;
    },
    setSelected(indices) {
      roll.forEach((d, i) => d && setSel(d, indices.includes(i)));
    },
    keep(indices) {
      const fresh = [];
      groupId++;
      for (const i of indices) {
        const d = roll[i];
        if (!d) continue;
        roll[i] = null;
        setLock(d, true);
        d.group = groupId;
        tray.push(d);
        fresh.push(d);
      }
      layoutTray(fresh);
      // Locked dice turn square to the table with their letter up and readable.
      for (const d of fresh) {
        if (!d.tween) continue;
        d.tween.q0 = d.pivot.quaternion.clone();
        d.tween.q1 = upright(d.face).multiply(d.mesh.quaternion.clone().invert());
      }
      return new Promise((r) => setTimeout(r, 460 + fresh.length * 45));
    },
    placeTray(faces) {
      const spare = free();
      faces.forEach((face, i) => {
        const d = spare[i];
        if (!d) return;
        d.face = face;
        d.pivot.quaternion.identity();
        d.mesh.quaternion.copy(upright(face));
        d.group = groupId + 1;
        d.pivot.visible = d.shadow.visible = true;
        setLock(d, true);
        tray.push(d);
      });
      groupId++;
      traySlots().forEach(({ p, s }, i) => {
        tray[i].pivot.position.copy(p);
        tray[i].pivot.scale.setScalar(s);
      });
    },
    clearTray() {
      tray.forEach(hide);
      tray = [];
    },
    clearAll() {
      play = null;
      hand = null;
      dull = dullTo = 0;
      for (const m of materials) m.color.setRGB(1, 1, 1);
      pool.forEach(hide);
      roll = [];
      tray = [];
    },
  };
}
