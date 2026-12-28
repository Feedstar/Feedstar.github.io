import { clamp } from './motion.mjs';

const { sin, cos, abs, max, min } = Math;

// A sheet is parameterised from the clip (v = 0) to the loose edge (v = 1).
// x bends along the length, while the two corners lift independently. The
// printed image, rules, edge highlight and the native title use this surface.
export function pageShape(index, seconds, swing, curl) {
  const t = seconds * 1.56 + index * 2.4;
  const wind = sin(t) * 0.62 + cos(t * 0.53 + index) * 0.38;
  const bend = clamp(curl * (1 + 0.09 * sin(index)), -1.25, 1.25);
  const side = 0.5 + 0.33 * sin(t * 0.83) + 0.15 * cos(index * 3.1);
  const left = 0.004 + 0.052 * (1 - side) + max(0, -bend) * 0.081;
  const right = 0.006 + 0.057 * side + max(0, bend) * 0.081;
  const belly = 0.008 + 0.011 * wind + 0.035 * abs(bend);
  const drag = 0.018 * wind + 0.104 * bend;
  const billow = 0.021 * sin(t * 1.22) + 0.007 * swing;
  const taper = 0.02 + 0.056 * abs(bend) + 0.016 * cos(t * 0.7);
  function x(u, v) {
    return u + v * v * (drag - (u - 0.5) * taper) + billow * sin(v * Math.PI);
  }
  function y(u, v) {
    const edge = 2 * u - 1;
    const lift = (edge < 0 ? left : right) * edge * edge * abs(edge);
    const ripple = 0.009 * sin(5.1 * u + t - v * 3.2);
    return (
      v +
      (1 - v) * 0.015 * edge * edge -
      v * v * (belly + lift * v + ripple + edge * bend * 0.012)
    );
  }
  return { x, y, wind, bend, left, right };
}

function gradient(ctx, x, y, stops) {
  const light = ctx.createLinearGradient(0, 0, x, y);
  for (const [t, color] of stops) light.addColorStop(t, color);
  return light;
}

export function paperSheet(link) {
  const cover = link.querySelector('.photo img');
  const info = link.querySelector('.entry-info');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'leaf';
  const ctx = canvas.getContext('2d');
  const index = Number(link.querySelector('.exhibit').dataset.ordinal);
  let width,
    height,
    inset,
    top,
    ratio,
    paper,
    last,
    pose,
    shown = false,
    visible = true;
  if (ctx) {
    link.prepend(canvas);
    cover.addEventListener('load', () => {
      if (pose) render(pose);
    });
  }

  function observe(active) {
    visible = active;
    if (visible && pose) render(pose);
  }

  function resize(w, h, compact) {
    width = w;
    height = h;
    top = compact ? 15 : 19;
    inset = compact ? 10 : 15;
    ratio = clamp(devicePixelRatio, 1, 1.65);
    last = null;
    paper = null;
  }

  function hide() {
    pose = last = null;
    if (!shown) return;
    shown = false;
    link.removeAttribute('data-paged');
    info.style.removeProperty('transform');
    canvas.width = canvas.height = 1;
  }

  function render(shape) {
    if (!visible || !ctx || !cover.complete || !cover.naturalWidth) return;
    const { x, y, wind, bend, left, right } = shape;
    const w = width,
      h = height;
    const cw = Math.ceil(1.4 * w * ratio);
    const ch = Math.ceil(1.04 * h * ratio);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    ctx.resetTransform();
    ctx.clearRect(0, 0, cw, ch);
    ctx.scale(cw / (1.4 * w), ch / (1.04 * h));
    ctx.translate(0.2 * w, 0);
    const point = (u, v) => ctx.lineTo(x(u, v) * w, y(u, v) * h);
    const edge = (u, from, to) => {
      for (let i = 0; i <= 18; i++) point(u, from + ((to - from) * i) / 18);
    };
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) point(i / 16, 0);
    edge(1, 0, 1);
    for (let i = 24; i >= 0; i--) point(i / 24, 1);
    edge(0, 1, 0);
    ctx.closePath();
    paper ??= getComputedStyle(link).getPropertyValue('--sheet').trim();
    // A thin return along the turning edge, including on light backgrounds.
    ctx.save();
    ctx.translate(0, 1.3);
    ctx.fillStyle = '#3025172e';
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = paper;
    ctx.fill();
    ctx.save();
    ctx.clip();
    // The photographic print follows the tangent of the upper sheet.
    // Trim it against the bowed edges. A single resampling keeps the
    // photograph sharp even while the bottom corners are twisting.
    const v0 = top / h,
      v1 = v0 + (w * 0.515) / h;
    const a = inset / w,
      b = 1 - a;
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) point(a + ((b - a) * i) / 12, v0);
    edge(b, v0, v1);
    for (let i = 12; i >= 0; i--) point(a + ((b - a) * i) / 12, v1);
    edge(a, v1, v0);
    ctx.clip();
    const mid = (v0 + v1) / 2;
    const sx0 = x(b, mid) - x(a, mid);
    const skew0 = (x(0.5, v1) - x(0.5, v0)) * w;
    const angle0 = (y(b, mid) - y(a, mid)) * h;
    ctx.translate(x(0.5, mid) * w, y(0.5, mid) * h);
    ctx.transform(1, angle0 / (sx0 * w), skew0 / ((v1 - v0) * h), 1, 0, 0);
    const dw = (sx0 + 0.034 + 0.04 * abs(bend)) * w;
    const dh = (dw * 2) / 3;
    ctx.drawImage(cover, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
    // Thin ruled lines follow the same curve as the free edge.
    ctx.beginPath();
    for (let py = v1 * h + 27; py < h; py += 19) {
      for (let i = 0; i <= 16; i++) {
        const u = i / 16,
          v = py / h;
        if (i) point(u, v);
        else ctx.moveTo(x(u, v) * w, y(u, v) * h);
      }
    }
    ctx.strokeStyle = '#6044211c';
    ctx.lineWidth = 0.72;
    ctx.stroke();

    // The soft highlights track torsion, with a darker return near the
    // tucked edge. Keep the part carrying the title close to paper white.
    const lit = 0.49 + wind * 0.14 - bend * 0.16;
    ctx.fillStyle = gradient(ctx, w * (1 + 0.16 * wind), h * 0.18, [
      [0, '#62401f2e'],
      [lit * 0.61, '#63423206'],
      [lit, '#fffef41c'],
      [lit + (1 - lit) * 0.75, '#70523d09'],
      [1, '#50371f26'],
    ]);
    ctx.fillRect(-w * 0.2, 0, 1.4 * w, h * 1.04);
    // The tip catches light gradually as it turns towards the viewer.
    for (const u of [0, 1]) {
      const cx = x(u, 1) * w,
        cy = y(u, 1) * h;
      const amount = u ? right : left;
      const radius = w * (0.12 + amount * 1.28);
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      glow.addColorStop(0, 'rgba(255,253,234,' + min(0.92, amount * 10) + ')');
      glow.addColorStop(
        0.54,
        'rgba(120,85,46,' + min(0.22, amount * 1.4) + ')',
      );
      glow.addColorStop(1, '#78552e00');
      ctx.fillStyle = glow;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    }
    ctx.restore();

    // Place the title on the local tangent. Leave space for the raised
    // corner even on three-line titles and preserve native zoom and print.
    const middle = v1 + 34 / h;
    const tilt = ((y(0.9, middle) - y(0.1, middle)) * h) / (0.8 * w);
    const skew =
      ((x(0.5, middle + 0.1) - x(0.5, middle - 0.1)) * w) / (0.2 * h);
    const sx = x(1, middle) - x(0, middle);
    const sy =
      (y(0.5, middle + 0.1) - y(0.5, middle - 0.1)) / 0.2 - 0.036 * abs(bend);
    const tx = (x(0.5, middle) - 0.5) * w,
      ty = (y(0.5, middle) - middle) * h - 4 * abs(bend);
    info.style.transform =
      'matrix(' +
      [sx, tilt, skew, sy, tx, ty].map((n) => n.toFixed(4)).join(',') +
      ')';
    if (!shown) {
      shown = true;
      link.setAttribute('data-paged', '');
    }
  }

  function draw(seconds, track, force) {
    if (!ctx) return;
    // Stagger the slow breeze across the visible leaves. While handling
    // the paper, always follow the gesture and the two spring modes.
    const bucket = Math.floor(seconds * 12 + index * 0.618);
    const flutter =
      track.hold || abs(track.curlSpeed) > 0.24 || abs(track.angular) > 2;
    if (!force && last === bucket && !flutter) return;
    last = bucket;
    pose = pageShape(index, seconds, track.swing, track.curl);
    render(pose);
  }
  return { index, draw, hide, resize, observe };
}
