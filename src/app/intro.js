// Opening intro: five dice drop in, bounce, and tumble sideways into a row that
// spells DICEY in the middle of the screen, then glide up into the home logo.
// Motion is computed per frame: a square die rolling on the floor lifts its
// centre by s·(|cos φ|+|sin φ|), so it tumbles corner over corner like a real one.

import { COLORS } from './theme.js';

const LETTERS = ['D', 'I', 'C', 'E', 'Y'];
const W = 58; // die size, matches the home logo
const GAP = 10;
const DEG = Math.PI / 180;

const lift = (phi) => Math.abs(Math.cos(phi)) + Math.abs(Math.sin(phi));
const easeOutQuad = (u) => 1 - (1 - u) * (1 - u);
const easeInOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);

export function startIntro(veil, targets) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box = veil.getBoundingClientRect();
  const s = W / 2;
  const rowW = W * 5 + GAP * 4;
  const left = (box.width - rowW) / 2;
  const cy = box.height * 0.46;
  const floor = cy + s;
  const rots = targets.map((t) => parseFloat(t.style.getPropertyValue('--r')) || 0);

  const layer = document.createElement('div');
  layer.style.cssText = 'position:absolute;inset:0;overflow:hidden';
  veil.append(layer);

  const rnd = (a, b) => a + Math.random() * (b - a);
  const dice = LETTERS.map((ch, i) => {
    const sh = document.createElement('div');
    sh.className = 'ish';
    sh.style.width = `${W * 0.9}px`;
    sh.style.opacity = '0';
    const el = document.createElement('i');
    el.className = 'idie';
    el.textContent = ch;
    el.style.cssText = `--c:${COLORS[ch]};width:${W}px;height:${W}px;font-size:42px;transform:translateY(-200px)`;
    layer.append(sh, el);

    // Every die travels the same path shape and the left one goes first, so a
    // later die always trails its neighbour and they never overlap.
    const R = 1.5 * W; // tumbles along the floor
    const a3 = 0.45 * W; // second, small hop
    const a2 = 0.85 * W; // first bounce
    const a1 = 1.3 * W; // the drop
    const tf = 430;
    const t1 = 320;
    const t2 = 170;
    const tr = (2 * R) / (a3 / t2); // roll eases out from the hop's speed
    const delay = i * 140;
    return {
      el, sh, R, a1, a2, a3, tf, t1, t2, tr, delay,
      tx: left + i * (W + GAP) + s,
      aEnd: rots[i],
      y0: -W * rnd(1.4, 2.4),
      h1: W * rnd(0.75, 0.95),
      h2: W * rnd(0.16, 0.24),
      spin: rnd(1.2, 2),
      end: delay + tf + t1 + t2 + tr + 240,
    };
  });
  const total = Math.max(...dice.map((d) => d.end));

  // dir = -1: thrown from the right, every die rolls left into its slot.
  const dir = -1;
  const angle = (d, dist) =>
    dist <= d.R ? d.aEnd - dir * (dist / W) * 90 : d.aEnd - dir * (d.R / W) * 90 - dir * ((dist - d.R) / W) * 90 * d.spin;

  function pose(d, t) {
    let dist, y, sy = 1;
    const ground = (th) => floor - s * lift((th - d.aEnd) * DEG);
    let u = t - d.delay;
    if (u < 0) return null;
    if (u < d.tf) {
      const p = u / d.tf;
      dist = d.R + d.a3 + d.a2 + d.a1 * (1 - p);
      const th = angle(d, dist);
      y = d.y0 + (ground(th) - d.y0) * p * p;
      return { x: d.tx - dir * dist, y, th, sy };
    }
    u -= d.tf;
    if (u < d.t1) {
      const p = u / d.t1;
      dist = d.R + d.a3 + d.a2 * (1 - p);
      const th = angle(d, dist);
      return { x: d.tx - dir * dist, y: ground(th) - 4 * d.h1 * p * (1 - p), th, sy };
    }
    u -= d.t1;
    if (u < d.t2) {
      const p = u / d.t2;
      dist = d.R + d.a3 * (1 - p);
      const th = angle(d, dist);
      return { x: d.tx - dir * dist, y: ground(th) - 4 * d.h2 * p * (1 - p), th, sy };
    }
    u -= d.t2;
    if (u < d.tr) {
      dist = d.R * (1 - easeOutQuad(u / d.tr));
      const th = angle(d, dist);
      return { x: d.tx - dir * dist, y: ground(th), th, sy };
    }
    u -= d.tr;
    const p = Math.min(1, u / 240);
    sy = 1 - 0.07 * Math.sin(Math.PI * p) * (1 - p); // little settle as it comes to rest
    return { x: d.tx, y: cy + (1 - sy) * s, th: d.aEnd, sy };
  }

  function paint(d, q) {
    if (!q) return;
    d.el.style.transform = `translate(${q.x - s}px,${q.y - s}px) rotate(${q.th}deg) scale(${2 - q.sy},${q.sy})`;
    const h = Math.max(0, floor - s - q.y);
    const f = 1 - Math.min(1, h / (W * 3));
    d.sh.style.transform = `translate(${q.x - W * 0.45}px,${floor - 4}px) scaleX(${0.5 + 0.5 * f})`;
    d.sh.style.opacity = String(f);
  }

  let t0 = 0;
  let skipped = false;
  let done;
  const landed = new Promise((res) => (done = res));

  function frame(now) {
    if (!t0) t0 = now;
    const t = skipped ? total : now - t0;
    for (const d of dice) paint(d, pose(d, t));
    if (t >= total) done();
    else requestAnimationFrame(frame);
  }

  const fontReady = Promise.race([document.fonts?.load("700 42px 'Cabin Sketch'") ?? Promise.resolve(), new Promise((r) => setTimeout(r, 1200))]);
  if (reduced) {
    skipped = true;
    fontReady.then(() => requestAnimationFrame(frame));
  } else fontReady.then(() => requestAnimationFrame(frame));

  veil.addEventListener('click', () => (skipped = true));

  // Glide the landed row onto the home logo while the paper fades away.
  async function finish() {
    await landed;
    const home = targets.map((t) => t.getBoundingClientRect());
    const logo = targets[0]?.parentElement;
    if (logo) logo.style.visibility = 'hidden';
    veil.classList.add('out');
    const dur = reduced ? 0 : 560;
    const from = dice.map((d) => ({ x: d.tx, y: cy }));
    const to = home.map((r) => ({ x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top }));
    await new Promise((res) => {
      const start = performance.now();
      const step = (now) => {
        const p = dur ? Math.min(1, (now - start) / dur) : 1;
        const e = easeInOut(p);
        dice.forEach((d, i) => {
          const x = from[i].x + (to[i].x - from[i].x) * e;
          const y = from[i].y + (to[i].y - from[i].y) * e;
          d.el.style.transform = `translate(${x - s}px,${y - s}px) rotate(${d.aEnd}deg)`;
          d.sh.style.opacity = String(1 - e);
        });
        if (p < 1) requestAnimationFrame(step);
        else res();
      };
      requestAnimationFrame(step);
    });
    if (logo) logo.style.visibility = '';
    veil.hidden = true;
    veil.classList.remove('out');
    layer.remove();
  }

  return { landed, finish };
}
