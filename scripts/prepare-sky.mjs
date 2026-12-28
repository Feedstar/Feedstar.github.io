// Render seven imaginary celestial bodies offline. Keep fine dust, refraction,
// shadow and turbulence out of the render loop on the reader's device.
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { bodies } from '../src/lib/archive/sky.mjs';
const folder = new URL('../public/art/sky/', import.meta.url);
await mkdir(folder, { recursive: true });
const { PI, cos, sin, atan2, abs, hypot, sqrt, pow, exp, floor, max, min } =
  Math;
const tau = PI * 2;
const limit = (x) => min(1, max(0, x));
const square = (x) => x * x;
const bell = (x, width) => exp(-square(x / width));
const mix = (a, b, t) => a + (b - a) * t;
const s = (t) => t * t * (3 - 2 * t);
let seed = 2467;
const rnd = () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const normal = () => sqrt(-2 * Math.log(rnd() + 1e-9)) * cos(rnd() * tau);
const table = Float32Array.from({ length: 65536 }, rnd);
const sample = (x, y) => table[(x & 255) + 256 * (y & 255)];
function noise(u, v) {
  const a = floor(u),
    b = floor(v),
    f = s(u - a),
    g = s(v - b);
  return mix(
    mix(sample(a, b), sample(a + 1, b), f),
    mix(sample(a, b + 1), sample(a + 1, b + 1), f),
    g,
  );
}
function fbm(x, y, n = 6) {
  let sum = 0,
    value = 0.54;
  for (let j = 0; j < n; j++) {
    sum += value * noise(x, y);
    [x, y] = [x * 1.69 + y * 1.29 + 9.6, y * 1.69 - x * 1.29 + 21.8];
    value *= 0.5;
  }
  return sum;
}

const white = [1, 1, 1],
  gold = [1, 0.57, 0.245],
  ice = [0.33, 0.76, 1],
  lilac = [0.65, 0.49, 1];
function field(w, h = w) {
  const size = min(w, h) / 2;
  const pixels = new Float32Array(w * h * 4);
  function light(k, color, strength) {
    for (let j = 0; j < 3; j++) pixels[k + j] += strength * color[j];
  }
  function layers(paint) {
    for (let i = 0; i < w * h; i++) {
      const x = ((i % w) + 0.5 - w * 0.5) / size,
        y = (floor(i / w) + 0.5 - h * 0.5) / size;
      paint(i * 4, x, y, hypot(x, y), atan2(y, x));
    }
  }
  function point(x, y, c, v, r = 0.8) {
    x = x * size + w / 2;
    y = y * size + h / 2;
    const range = r * 2;
    for (let j = max(floor(y - range), 0); j < min(h, y + range); j++)
      for (let i = max(floor(x - range), 0); i < min(w, x + range); i++)
        light(
          (j * w + i) * 4,
          c,
          v * exp(-(square(i + 0.5 - x) + square(j + 0.5 - y)) / square(r)),
        );
  }
  function star(cx, cy, power, c, orientation = 0) {
    layers((k, x, y) => {
      x -= cx;
      y -= cy;
      const r = hypot(x, y) / power;
      const a = atan2(y, x) + orientation;
      light(
        k,
        c,
        2 * bell(r, 0.077) + 0.51 * bell(r, 0.23) + 0.18 * bell(r, 0.5),
      );
      light(k, white, 7 * bell(r, 0.028) + 0.32 * bell(r, 0.091));
      for (let j = 0; j < 2; j++) {
        const d = r * abs(sin(2 * a + j * PI * 0.5));
        const peak = bell(d, 0.0035 + r * 0.002) * 1.5 + bell(d, 0.015) * 0.52;
        light(k, c, peak * bell(r, j ? 0.19 : 0.56));
      }
    });
  }
  function dust(n, radius, colors) {
    for (let i = 0; i < n; i++) {
      const a = tau * rnd(),
        r = radius * (0.13 + 0.91 * rnd());
      const g = rnd() ** 6;
      point(
        r * cos(a),
        r * sin(a),
        colors[i % colors.length],
        (0.26 + g * 2.2) * limit((0.995 - r) * 4),
        0.41 + rnd() * 0.68 + g * 0.55,
      );
    }
  }
  async function encode(name, width, quality = 92, alpha = true) {
    const buf = Buffer.alloc(w * h * 4);
    for (let k = 0; k < pixels.length; k += 4) {
      const rgb = [0, 1, 2].map((i) => limit(1 - exp(-pixels[k + i] * 1.31)));
      const a = alpha ? max(pixels[k + 3], ...rgb) : 1;
      for (let j = 0; j < 3; j++)
        buf[k + j] = Math.round((rgb[j] * 255) / (a || 1));
      buf[k + 3] = Math.round(a * 255);
    }
    const data = await sharp(buf, { raw: { width: w, height: h, channels: 4 } })
      .resize(width)
      .raw()
      .toBuffer();
    // Preserve closely spaced alpha levels around faint, transparent dust.
    if (alpha)
      for (let i = 3; i < data.length; i += 4) {
        const n = 46;
        data[i] = Math.round(
          255 * (Math.round(Math.sqrt(data[i] / 255) * n) / n) ** 2,
        );
      }
    const encoded = await sharp(data, {
      raw: { width, height: Math.round((h * width) / w), channels: 4 },
    })
      .webp({ quality, alphaQuality: 100, effort: 5 })
      .toBuffer();
    await writeFile(new URL(name + '.webp', folder), encoded);
    if (alpha) {
      // The search results and compact lists show only a small corner mark.
      const badge = await sharp(buf, {
        raw: { width: w, height: h, channels: 4 },
      })
        .resize(80)
        .webp({ quality: 80, alphaQuality: 86, effort: 5 })
        .toBuffer();
      await writeFile(new URL(name + '-80.webp', folder), badge);
    }
    console.log(name, Math.round(encoded.length / 1024) + ' KiB');
  }
  return { pixels, layers, light, point, star, dust, encode };
}

function sphere(f, ox, oy, R, style) {
  const solar = style === 'sol',
    ring = style === 'rings';
  const color = solar ? gold : ring ? [1, 0.76, 0.515] : [0.21, 0.66, 1];
  f.layers((k, x, y) => {
    const u = (x - ox) / R,
      v = (y - oy) / R,
      d = hypot(u, v),
      a = atan2(v, u);
    if (d > 1.95) return;
    if (d > 1) {
      const gap = d - 1;
      let power = 0.34 * exp(-gap * 18) + 0.12 * bell(gap, 0.42);
      if (solar) {
        const h = fbm(5 * cos(a) + gap, 5 * sin(a) - gap);
        const b = fbm(56 * cos(a) + 8 * h, 56 * sin(a) + 7 * h);
        power =
          bell(gap, 0.075) * 1.3 +
          0.62 * exp(-gap * 3) * h +
          bell(gap, 0.29) * (0.3 + max(0, h - 0.36) * 3.5) * b +
          bell(gap - 0.028, 0.078) * square(b) * 1.8;
      } else power *= limit(0.55 - 0.61 * u - 0.44 * v);
      f.light(k, color, power);
      return;
    }
    f.pixels[k + 3] = 1;
    const z = sqrt(1 - d * d);
    const sun = limit(-0.7 * u - 0.59 * v + 0.34 * z);
    const rim = pow(1 - z, 3);
    const glint = bell(hypot(u + 0.5, v + 0.37), 0.085);
    if (solar) {
      const b = fbm(4 * u + z, 4 * v + z);
      const t = fbm(17 * u + b * 4, 17 * v - b * 5);
      const plasma = fbm(46 * u + b * 7 + t * 4, 46 * v - z - t * 5, 5);
      const p = limit(
        (b - 0.35) * 1.55 + 0.56 * t + 0.94 * (plasma - 0.48) + 0.05 * normal(),
      );
      f.light(k, [1, 0.215, 0.039], 1.4 + 1.3 * p);
      f.light(k, [1, 0.766, 0.201], p * p * 2.67);
      f.light(k, [1, 0.84, 0.53], 3.25 * rim + 0.29 * bell(z, 0.25));
    } else if (ring) {
      const t = -0.35 * u + 0.94 * v + 0.058 * z + 0.036 * fbm(9 * u, 10 * v);
      const bands =
        noise(6 * t, 4) +
        0.36 * noise(45 * t, 3) +
        0.15 * noise(138 * t, 4) +
        0.028 * normal();
      const shadow = v - 0.38 * u - z * 0.29;
      const rays = shadow > 0 && shadow < 0.225 ? 0.48 : 1;
      const shine = (0.085 + pow(sun, 0.68) * 1.68) * rays;
      f.light(k, [0.77, 0.49, 0.31], shine * (0.5 + bands * 0.54));
      f.light(
        k,
        [0.63, 0.85, 1],
        shine * pow(limit(bands - 0.12), 2) + 0.085 * (1 - sun),
      );
      f.light(k, [1, 0.88, 0.71], rim * (sun + 0.27) + glint * 0.086);
    } else {
      const terrain = fbm(u * 4.6 + z * 0.7, v * 4.6 - u * 0.4 + 6, 8);
      const cyclone = fbm(u * 6 + terrain * 0.7, v * 8 + terrain * 0.8 - z);
      const cloud = limit(
        (fbm(u * 12 + cyclone * 2, v * 14 - cyclone * 4 + z, 7) - 0.59) * 4.7,
      );
      const day = pow(sun, 0.59) * 1.6;
      f.light(k, [0.042, 0.31, 0.73], day * (0.54 + terrain * 0.7) + 0.088);
      f.light(k, [0.05, 0.88, 0.78], day * limit((terrain - 0.579) * 9));
      f.light(k, [0.74, 0.92, 1], day * (cloud + 0.47 * glint));
      f.light(k, [0.27, 0.78, 1], (0.21 + sun * 2.1) * pow(1 - z, 2.1));
      if (sun < 0.08 && terrain > 0.6 && rnd() > 0.977)
        f.light(k, gold, rnd() * 0.7);
    }
  });
}

function saturn(f) {
  sphere(f, 0, 0, 0.43, 'rings');
  f.layers((k, x, y) => {
    const u = 0.927 * x + 0.375 * y,
      v = (-0.375 * x + 0.927 * y) / 0.297;
    const r = hypot(u, v);
    if (r < 0.515 || r > 0.952 || (v < 0 && hypot(x, y) < 0.43)) return;
    const b = noise(72 * r, 5) * 0.67 + noise(163 * r, 2) * 0.65 + rnd() * 0.19;
    const shadow = u > 0.29 && abs(v - u * 0.21) < 0.32 ? 0.26 : 1;
    const gaps = (r > 0.71 && r < 0.735) || (r > 0.81 && r < 0.823);
    let p =
      (r > 0.586 && r < 0.88 ? 0.35 + b : b * 0.42) *
      (gaps ? 0.092 : 1) *
      shadow;
    if (r > 0.9) p *= 0.39;
    if (r < 0.58) p *= 0.32;
    f.light(k, [1, 0.84, 0.68], p);
    f.light(
      k,
      [0.56, 0.75, 1],
      0.4 * bell(r - 0.853, 0.017) + 0.21 * bell(r - 0.69, 0.008),
    );
  });
  f.star(-0.684, -0.147, 0.32, [1, 0.91, 0.76], -0.37);
  f.dust(1200, 0.91, [gold, ice, white]);
}
function sun(f) {
  sphere(f, 0, 0, 0.476, 'sol');
  for (let j = 0; j < 19; j++) {
    const a = tau * rnd(),
      d = 0.039 + 0.144 * rnd();
    for (let n = 0; n < 500; n++) {
      const b = PI * rnd(),
        p = a + d * cos(b),
        r = 0.46 + sin(b) * d * (1 + normal() * 0.087);
      f.point(r * cos(p), r * sin(p), [1, 0.31, 0.061], 0.23, 0.71);
    }
  }
  f.star(0.368, 0.293, 0.34, [1, 0.76, 0.41]);
  f.dust(1550, 0.935, [gold, [1, 0.31, 0.12]]);
}
function ocean(f) {
  sphere(f, -0.026, 0.01, 0.518, 'ocean');
  f.layers((k, x, y, r) => {
    if (r < 0.55) return;
    const d = hypot(0.88 * x - 0.475 * y, (0.475 * x + 0.88 * y) / 0.629);
    f.light(k, ice, 0.39 * bell(d - 0.854, 0.0038));
  });
  sphere(f, 0.642, -0.35, 0.094, 'rings');
  f.star(-0.42, -0.313, 0.52, ice, 0.1);
  f.dust(725, 0.96, [ice, white]);
}
function galaxy(f) {
  f.layers((k, x, y) => {
    const u = x * 0.88 - y * 0.475,
      v = (x * 0.475 + y * 0.88) / 0.62;
    const a = atan2(v, u),
      r = hypot(u, v);
    const swirl = a + 3.83 * Math.log(r + 0.18) + 0.73 * fbm(x * 3, y * 4);
    const dust = fbm(x * 16, y * 16, 6);
    const val =
      bell(r, 0.61) * (0.11 + bell(sin(swirl), 0.48)) * (0.17 + dust * 0.88);
    f.light(k, lilac, val);
    f.light(k, [1, 0.66, 0.34], bell(r, 0.178) * 1.7);
  });
  for (let i = 0; i < 83500; i++) {
    const r = rnd() ** 0.77;
    const a =
      -3.83 * Math.log(r + 0.18) +
      (i % 2) * PI -
      0.37 +
      normal() * 0.246 +
      0.085 * sin(18 * r) +
      (i % 3 === 0 ? 0.66 : 0);
    const h = 0.012 + 0.056 * r;
    const u = cos(a) * r + normal() * h,
      v = 0.62 * r * sin(a) + normal() * h;
    const col =
      i % 4 === 0 ? [1, 0.405, 0.66] : r < 0.28 ? gold : i % 2 ? ice : lilac;
    const bright = rnd() ** 12;
    f.point(
      0.88 * u + 0.475 * v,
      -0.475 * u + 0.88 * v,
      col,
      (0.26 + bright * 1.9) * limit((0.98 - r) * 3),
      0.63 + 1.1 * bright,
    );
  }
  f.star(0, 0, 0.52, [1, 0.88, 0.79], 0.14);
  f.dust(1410, 0.91, [ice, lilac, gold]);
}
function binary(f) {
  f.layers((k, x, y) => {
    const u = x * 0.77 - y * 0.638,
      v = x * 0.638 + y * 0.77;
    const r = hypot(u, v * 2.15);
    const a = atan2(v * 2.15, u);
    for (const t of [0.697, 0.715, 0.83])
      f.light(
        k,
        t === 0.83 ? gold : ice,
        bell(r - t, 0.004) * (0.4 + 0.35 * sin(a * 3 + t * 12)),
      );
  });
  for (let i = 0; i < 21000; i++) {
    const a = rnd() * PI + (i % 2) * PI;
    const r = (0.43 + (a % PI) * 0.116) * (1 + 0.072 * normal());
    const u = r * cos(a),
      v = 0.47 * r * sin(a);
    f.point(
      0.77 * u + 0.638 * v,
      -0.638 * u + 0.77 * v,
      i % 2 ? gold : ice,
      rnd() * 0.47,
      0.74,
    );
  }
  sphere(f, -0.258, 0.156, 0.264, 'ocean');
  sphere(f, 0.282, -0.204, 0.182, 'sol');
  f.star(-0.315, 0.089, 0.67, ice);
  f.star(0.242, -0.249, 0.54, gold);
  f.dust(1250, 0.895, [ice, gold]);
}
function lens(f) {
  f.layers((k, x, y) => {
    const u = x * 0.955 - y * 0.2965,
      v = x * 0.2965 + y * 0.955;
    const hole = 0.318,
      r = hypot(x, y),
      d = r - hole;
    if (d < 0) {
      f.pixels[k + 3] = 1;
      f.light(k, [0.059, 0.037, 0.11], 0.26);
    } else {
      const lens = v < 0 ? 1 : 0.51;
      const arc = abs(v) - sqrt(max(0, 0.203 - square(u))) * lens;
      const turbulence =
        0.91 + 0.52 * noise(3 * atan2(u, v), d * 147) + 0.095 * normal();
      f.light(
        k,
        [1, 0.36, 0.103],
        turbulence * (v < 0 ? 1.26 : 0.64) * bell(arc, 0.064) * bell(u, 0.61),
      );
      f.light(k, gold, turbulence * bell(d, 0.052));
      f.light(k, [1, 0.85, 0.6], bell(d, 0.009) * 2.41 + 0.119 * bell(d, 0.29));
    }
    const t = abs(v - 0.106 * bell(u, 0.36)) + 0.006 * noise(u * 13, 3);
    const intensity = 0.5 + fbm(u * 6, t * 104, 4);
    const fwd = bell(u, 0.646) * (0.94 - u * 0.83);
    f.light(
      k,
      [1, 0.276, 0.066],
      intensity * fwd * (2.41 * bell(t, 0.065) + 0.327 * bell(t, 0.185)),
    );
    f.light(k, [1, 0.794, 0.44], intensity * fwd * 3.86 * bell(t, 0.028));
  });
  f.star(-0.387, 0.144, 0.55, gold, 0.27);
  f.dust(1804, 0.951, [gold, [1, 0.42, 0.2]]);
}
function nova(f) {
  f.layers((k, x, y, r, a) => {
    const n = fbm(x * 4, y * 4);
    const radius =
      0.486 + 0.21 * (fbm(3 * x + n * 1.73, 3 * y - n * 0.82, 5) - 0.44);
    const gas = fbm(16 * x + n * 4, 16 * y - n * 2, 7);
    f.light(k, [0.48, 0.46, 1], bell(r, 0.66) * gas * 0.64);
    f.light(
      k,
      [0.39, 0.92, 1],
      bell(r - radius, 0.046 + gas * 0.05) * gas ** 2 * 2.4,
    );
    f.light(
      k,
      [0.89, 0.35, 0.66],
      bell(r - radius + 0.09, 0.098) * gas ** 2 * 1.54,
    );
    f.light(
      k,
      [0.42, 0.64, 1],
      bell(sin(3 * a) * r, 0.008) * bell(r, 0.64) * 1.4,
    );
  });
  for (let i = 0; i < 12000; i++) {
    const a = rnd() * tau,
      b = 0.46 + normal() * 0.113;
    f.point(b * cos(a), b * sin(a), i % 2 ? lilac : ice, rnd() * 0.64, 0.68);
  }
  f.star(0, 0, 1.05, [0.76, 0.87, 1], -0.524);
  f.star(0, 0, 0.71, [1, 0.72, 0.98]);
  f.dust(1850, 0.936, [lilac, ice, white]);
}
const paint = {
  rings: saturn,
  sol: sun,
  ocean,
  spiral: galaxy,
  nova,
  binary,
  lens,
};
for (const type of bodies) {
  const f = field(896);
  paint[type](f);
  f.layers((k, x, y, r) => {
    const decay = s(limit((0.998 - r) / 0.23));
    for (let i = 0; i < 3; i++) f.pixels[k + i] *= decay;
  });
  await f.encode(type, 320, 81);
}
const sky = field(1920, 960);
sky.layers((k, x, y) => {
  const u = x * 0.9 - y * 0.435,
    v = x * 0.435 + y * 0.9;
  const n = fbm(x * 1.31, y * 1.42);
  const m = fbm(u * 3 + n, v * 4 + n * 1.57);
  const b = fbm(u * 9 + m * 3, v * 8 - n * 3, 7);
  const gas =
    bell(v - 0.19 + 0.53 * (n - 0.46), 0.52) * pow(m, 2.61) * (0.15 + b);
  sky.light(k, [0.087, 0.307, 0.41], gas);
  sky.light(k, [0.3, 0.167, 0.426], gas * bell(u + 0.64, 0.58));
});
for (let j = 0; j < 24900; j++) {
  const x = rnd() * 4 - 2,
    y = rnd() * 2 - 1,
    t = rnd() ** 16;
  sky.point(
    x,
    y,
    [white, ice, gold, lilac][j % 4],
    (0.125 + t * 0.76) * rnd(),
    0.3 + 0.86 * rnd() ** 4,
  );
}
for (let j = 0; j < 84; j++) {
  const x = rnd() * 4 - 2,
    y = rnd() * 2 - 1,
    r = rnd() + 0.45;
  sky.point(x, y, ice, 0.12, r * 4);
  sky.point(x, y, white, 0.91, r);
}
await sky.encode('dust', 1920, 83, false);
