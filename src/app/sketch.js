// Pencil sketch drawing: flat color under a wobbly pencil outline that goes over
// itself twice and doesn't quite close, like the dice. Seeded, so every drawing
// comes out the same each time.

export function pen(seed) {
  let t = seed >>> 0;
  const rnd = () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  const j = (a) => (rnd() * 2 - 1) * a;
  const f = (v) => v.toFixed(1);
  let out = '';

  // Smooth closed shape through control points (Catmull-Rom), sampled to a polygon.
  function smooth(ctrl, closed = true, per = 6) {
    const n = ctrl.length;
    const pts = [];
    const at = (i) => ctrl[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let k = 0; k < per; k++) {
        const s = k / per, s2 = s * s, s3 = s2 * s;
        pts.push([0, 1].map((d) => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * s + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * s2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * s3)));
      }
    }
    if (!closed) pts.push(ctrl[n - 1]);
    return pts;
  }
  const ell = (cx, cy, rx, ry, n = 28, rot = 0) =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const x = rx * Math.cos(a), y = ry * Math.sin(a);
      const c = Math.cos(rot), s = Math.sin(rot);
      return [cx + x * c - y * s, cy + x * s + y * c];
    });

  // A wobbly line through points: two light passes, like going over it twice.
  function trace(pts, color, w, closed, amp = 0.7) {
    for (let pass = 0; pass < 2; pass++) {
      const dx = j(0.5), dy = j(0.5);
      let p = pts.map(([x, y]) => [x + dx + j(amp), y + dy + j(amp)]);
      if (closed) p = p.concat(p.slice(0, 2 + Math.floor(rnd() * 2))); // overshoot past the start
      let d = `M${f(p[0][0])} ${f(p[0][1])}`;
      for (let i = 1; i < p.length - 1; i++) {
        const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2;
        d += ` Q${f(p[i][0])} ${f(p[i][1])} ${f(mx)} ${f(my)}`;
      }
      const l = p[p.length - 1];
      d += ` L${f(l[0])} ${f(l[1])}`;
      out += `<path d="${d}" fill="none" stroke="${color}" stroke-width="${(pass ? w * 0.55 : w).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"${pass ? ' opacity=".7"' : ''}/>`;
    }
  }

  // Zigzag scribble fill clipped to a polygon, at an angle.
  function scribble(poly, color, gap = 3.4, w = 1.5, ang = -0.9) {
    const c = Math.cos(ang), s = Math.sin(ang);
    const rot = poly.map(([x, y]) => [x * c + y * s, -x * s + y * c]);
    const ys = rot.map((p) => p[1]);
    const segs = [];
    for (let y = Math.min(...ys) + gap * 0.5; y < Math.max(...ys); y += gap * (0.8 + rnd() * 0.4)) {
      const xs = [];
      for (let i = 0; i < rot.length; i++) {
        const [a, b] = [rot[i], rot[(i + 1) % rot.length]];
        if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k + 1] - xs[k] > 0.8) segs.push([xs[k] + 0.6, xs[k + 1] - 0.6, y]);
    }
    const back = ([x, y]) => [x * c - y * s, x * s + y * c];
    let d = '';
    segs.forEach(([x0, x1, y], i) => {
      const flip = i % 2;
      const a = back([flip ? x1 : x0, y + j(0.4)]), b = back([flip ? x0 : x1, y + j(0.4)]);
      d += `${i ? 'L' : 'M'}${f(a[0])} ${f(a[1])} L${f(b[0])} ${f(b[1])} `;
    });
    if (d) out += `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" opacity=".9"/>`;
  }

  return {
    rnd, smooth, ell,
    // shape(points, { fill, tint, op, line, w, amp, hatch, gap })
    shape(pts, o = {}) {
      // Flat color by default; scribble only when asked (hatch: true).
      const tint = o.tint !== undefined ? o.tint : o.fill && !o.hatch ? o.fill : o.fill ? '#FFFDF7' : null;
      if (tint) out += `<path d="M${pts.map((p) => p.map(f).join(' ')).join(' L')} Z" fill="${tint}"${o.op ? ` opacity="${o.op}"` : ''}/>`;
      if (o.fill && o.hatch) scribble(pts, o.fill, o.gap, o.sw, o.ang);
      if (o.line !== false) trace(pts, o.line || '#2A2723', o.w || 2.4, true, o.amp);
    },
    line(pts, color = '#2A2723', w = 2.4, amp = 0.5) { trace(pts.length > 2 ? smooth(pts, false, 5) : pts, color, w, false, amp); },
    dot(x, y, r = 2, color = '#2A2723') { out += `<ellipse cx="${f(x + j(0.3))}" cy="${f(y + j(0.3))}" rx="${f(r)}" ry="${f(r * (0.85 + rnd() * 0.25))}" fill="${color}"/>`; },
    raw(s) { out += s; },
    done: () => out,
  };
}

export const darken = (hex, k = 0.35) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [16, 8, 0].map((s) => Math.round(((n >> s) & 255) * (1 - k)));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
};
