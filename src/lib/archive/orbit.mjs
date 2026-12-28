import { clamp } from './motion.mjs';

const { cos, sin, abs, min, max, PI } = Math;
const tau = 2 * PI;
export const startAngle = 0.75;
export const startTilt = -0.035;
export function shell(size) {
  // Stagger the latitudes, then distribute in longitude at the golden angle.
  return Array.from({ length: size }, (_, i) => {
    const y = ((i + 0.5) / size) * 2 - 1;
    return {
      lat: Math.asin(y),
      lon: (i - Math.floor(size / 2)) * 2.399963229728653,
    };
  });
}
export function project(lon, lat, yaw, tilt) {
  const ring = cos(lat);
  const depth = ring * cos(lon + yaw);
  const x = ring * sin(lon + yaw);
  const y = sin(lat) * cos(tilt) - depth * sin(tilt);
  const z = sin(lat) * sin(tilt) + depth * cos(tilt);
  const perspective = 3.45 / (3.45 - z);
  return {
    x: (x * 0.985 + y * 0.173) * perspective,
    y: (y * 0.985 - x * 0.173) * perspective,
    z,
    perspective,
  };
}
export function orbitView(w, h) {
  const narrow = w < 610;
  const spread = clamp(w * 0.365, 0, 583);
  return {
    w,
    h,
    narrow,
    cx: w / 2,
    cy: h * 0.473,
    rx: spread,
    ry: h * (narrow ? 0.396 : 0.36),
  };
}
export function positions(sites, view, spin, tilt, time) {
  const { w, h, cx, cy, rx, ry, narrow } = view;
  const size = sites.length;
  const spacing = clamp(Math.sqrt((w * h) / (size * 69000)), 0.71, 1.04);
  const unit =
    min(h * 0.327, w * (narrow ? 0.235 : 0.207), 210) * (narrow ? 1 : spacing);
  const objects = sites.map(({ lon, lat, labelHeight, labelWidth }, i) => {
    const p = project(lon, lat, spin, tilt);
    const depth = size === 1 ? 1 : p.z;
    const diameter =
      unit * (size === 1 ? 1.22 : p.perspective) * (size < 4 ? 1.24 : 1);
    const x0 = cx + (size === 1 ? 0 : rx * p.x);
    const y0 =
      cy +
      (size === 1 ? 0 : ry * p.y) +
      (narrow ? 4 : 7) * sin(time * 0.59 + 2.84 * i);
    const halfW = max(labelWidth * 0.5, diameter * 0.34) + (narrow ? 4 : 10);
    const halfH = diameter * 0.32 + labelHeight * 0.5 + (narrow ? 3 : 8);
    const bx = min(halfW + 3, w * 0.495),
      by = min(halfH + 2, h * 0.49);
    const x = clamp(x0, bx, w - bx);
    const y = clamp(y0 + labelHeight / 2, by, h - by);
    return {
      diameter,
      x0,
      y0,
      z: depth,
      halfW,
      halfH,
      bx,
      by,
      offset: labelHeight / 2,
      x,
      y,
      anchorX: x,
      anchorY: y,
      alpha: 1,
      caption: 1,
    };
  });
  // Tether each star to its projected position. Bounded, continuous
  // separation keeps a pair free to pass in depth, even on a narrow sky.
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < size; i++) {
      const a = objects[i];
      for (let j = i + 1; j < size; j++) {
        const b = objects[j];
        const hw = a.halfW + b.halfW,
          hh = a.halfH + b.halfH;
        const u = (b.x - a.x) / hw,
          v = (b.y - a.y) / hh;
        const d = Math.pow(u ** 4 + v ** 4 + 0.012, 0.25);
        if (d >= 1.045) continue;
        const push = (0.78 * (1.045 - d)) / d;
        const share = 0.5 + 0.18 * (b.z - a.z);
        const dx = hw * u * push,
          dy = hh * v * push;
        a.x -= dx * share;
        a.y -= dy * share;
        b.x += dx * (1 - share);
        b.y += dy * (1 - share);
      }
    }
    for (const a of objects) {
      const { bx, by, anchorX: x, anchorY: y, halfW, halfH } = a;
      const range = 0.84 - 0.28 * a.z;
      a.x = clamp(
        x + clamp((a.x - x) * 0.94, -halfW * range, halfW * range),
        bx,
        w - bx,
      );
      a.y = clamp(
        y + clamp((a.y - y) * 0.94, -halfH * range, halfH * range),
        by,
        h - by,
      );
    }
  }
  for (const obj of objects) obj.y -= obj.offset;
  return objects;
}

export function occlusions(objects) {
  // At a real occultation the distant title yields first. Its document
  // remains addressable by keyboard, by the next buttons, and in the list.
  for (const a of objects) {
    for (const b of objects) {
      if (a === b || a.z >= b.z) continue;
      const x = abs(a.x - b.x),
        y = abs(a.y - b.y);
      const titleA = a.y + a.diameter * 0.32 + a.offset,
        titleB = b.y + b.diameter * 0.32 + b.offset;
      const labelGap = max(
        x - (a.halfW + b.halfW) * 0.96,
        abs(titleA - titleB) - a.offset - b.offset,
      );
      const frontGap = max(
        x - a.halfW - b.diameter * 0.29,
        abs(titleA - b.y) - a.offset - b.diameter * 0.29,
      );
      const backGap = max(
        x - b.halfW - a.diameter * 0.29,
        abs(titleB - a.y) - b.offset - a.diameter * 0.29,
      );
      const center = Math.hypot(x, y) / (a.diameter + b.diameter);
      a.caption = min(
        a.caption,
        clamp((min(labelGap, frontGap) + 1) / 9, 0, 1),
      );
      a.alpha = min(
        a.alpha,
        clamp((center - 0.09) / 0.15, 0, 1),
        0.15 + 0.85 * clamp((backGap + 20) / 25, 0, 1),
      );
    }
  }
  return objects;
}

// Etched, dotted great circles and a luminous equator share the exact
// transform used by the links. The back of each ring gets a lighter stroke.
export function engrave(canvas, view, spin, tilt, ink, points) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { w, h, cx, cy, rx, ry } = view;
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = ctx.fillStyle = ink;
  function line(path, opacity, width, dash = []) {
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    for (const front of [false, true]) {
      ctx.globalAlpha = opacity * (front ? 1 : 0.42);
      ctx.beginPath();
      let active = false;
      for (let j = 0; j <= 172; j++) {
        const p = path((j * tau) / 172);
        if (p.z > 0 !== front) {
          active = false;
          continue;
        }
        const x = cx + p.x * rx,
          y = cy + p.y * ry;
        if (active) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        active = true;
      }
      ctx.stroke();
    }
  }
  for (let i = -2; i <= 2; i++)
    line(
      (a) => project(a, i * 0.54, spin, tilt),
      i === 0 ? 0.44 : 0.22,
      i === 0 ? 0.95 : 0.78,
      i === 0 ? [] : [1, 5],
    );
  for (let i = 0; i < 5; i++)
    line(
      (a) => project((i * PI) / 5, a, spin, tilt),
      0.18,
      0.7,
      i % 2 ? [2, 6] : [],
    );
  line((a) => project(a, 0, spin, tilt + 0.86), 0.19, 0.8);
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.24;
  ctx.lineWidth = 0.72;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 1.047, ry * 1.047, 0, 0, tau);
  ctx.stroke();
  ctx.globalAlpha = 0.46;
  ctx.beginPath();
  for (let j = 0; j < 180; j++) {
    const a = (tau * j) / 180,
      u = cos(a),
      v = sin(a);
    const weight = j % 15 ? (j % 5 ? 2 : 4) : 9;
    ctx.moveTo(cx + rx * 1.047 * u, cy + ry * 1.047 * v);
    ctx.lineTo(cx + (rx * 1.047 + weight) * u, cy + (ry * 1.047 + weight) * v);
  }
  ctx.stroke();
  for (let j = 0; j < 208; j++) {
    const p = project(2.39996 * j, 0.8 * sin(j * 1.517), spin, tilt);
    const x = cx + p.x * rx,
      y = cy + p.y * ry;
    const r = (j % 8 ? 0.67 : 1.48) * p.perspective;
    ctx.globalAlpha = 0.41 + p.z * 0.27;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fill();
  }
  ctx.globalAlpha = 0.38;
  for (const p of points) {
    if (Math.hypot(p.x - p.x0, p.y - p.y0) < p.diameter * 0.35) continue;
    ctx.beginPath();
    ctx.moveTo(p.x0, p.y0);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.fillRect(p.x0 - 1.5, p.y0 - 1.5, 3, 3);
  }
}
