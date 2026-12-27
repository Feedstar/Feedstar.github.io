// Column-major rigid transforms for the three small archive dioramas.
// The local vertical is Y, positive Z points towards the reader.
export const tau = Math.PI * 2,
  { sin, cos, sqrt } = Math;
export const cross = ([a, b, c], [d, e, f]) => [
  b * f - c * e,
  c * d - a * f,
  a * e - b * d,
];
export const unit = (a) => {
  const n = Math.hypot(...a) || 1;
  return a.map((x) => x / n);
};
export const sub = (a, b) => a.map((x, i) => x - b[i]);
export const mul = (a, b) => {
  const out = new Float32Array(16);
  for (let i = 0; i < 16; i += 4)
    for (let j = 0; j < 4; j++)
      out[i + j] =
        a[j] * b[i] +
        a[j + 4] * b[i + 1] +
        a[j + 8] * b[i + 2] +
        a[j + 12] * b[i + 3];
  return out;
};
export const group = (...frames) => frames.reduce(mul);
export const move = (x = 0, y = 0, z = 0) => [
  1,
  0,
  0,
  0,
  0,
  1,
  0,
  0,
  0,
  0,
  1,
  0,
  x,
  y,
  z,
  1,
];
export const turnX = (a) => [
  1,
  0,
  0,
  0,
  0,
  cos(a),
  sin(a),
  0,
  0,
  -sin(a),
  cos(a),
  0,
  0,
  0,
  0,
  1,
];
export const turnY = (a) => [
  cos(a),
  0,
  -sin(a),
  0,
  0,
  1,
  0,
  0,
  sin(a),
  0,
  cos(a),
  0,
  0,
  0,
  0,
  1,
];
export const turnZ = (a) => [
  cos(a),
  sin(a),
  0,
  0,
  -sin(a),
  cos(a),
  0,
  0,
  0,
  0,
  1,
  0,
  0,
  0,
  0,
  1,
];
export const transform = (m, [x, y, z], w = 1) => [
  m[0] * x + m[4] * y + m[8] * z + m[12] * w,
  m[1] * x + m[5] * y + m[9] * z + m[13] * w,
  m[2] * x + m[6] * y + m[10] * z + m[14] * w,
];
export const scale = (k) => [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1];
export const between = (a, b) => {
  const y = unit(sub(b, a)),
    z = unit(cross(Math.abs(y[0]) < 0.88 ? [1, 0, 0] : [0, 0, 1], y)),
    x = cross(y, z);
  return [...x, 0, ...y, 0, ...z, 0, ...a.map((v, i) => (v + b[i]) * 0.5), 1];
};
export const rgb = (value, finish = 0.22) => [
  (value >>> 16) / 255,
  ((value >>> 8) & 255) / 255,
  (value & 255) / 255,
  finish,
];
export const each = (count, draw) => {
  for (let i = 0; i < count; i++) draw(i, (i * tau) / count);
};
export class Mesh {
  frame = move();
  data = [];
  inside(frame, fn) {
    const old = this.frame;
    this.frame = mul(old, frame);
    fn(this);
    this.frame = old;
  }
  polygon(pts, paint, normals, uv) {
    const fn = normals
      ? null
      : unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
    const corners = pts.map((p, i) => [
      ...transform(this.frame, p),
      ...transform(this.frame, normals?.[i] || fn, 0),
      ...paint,
      ...(uv?.[i] || [0, 0]),
    ]);
    for (let i = 2; i < pts.length; i++)
      this.data.push(...corners[0], ...corners[i - 1], ...corners[i]);
  }
  // Bevelled blocks catch narrow strips of light along the twelve edges.
  block(x, y, z, w, h, d, c, r = 0.012) {
    const half = [w / 2, h / 2, d / 2];
    r = Math.min(r, ...half.map((q) => q * 0.8));
    const p = (s, j) =>
      [x, y, z].map((v, i) => v + s[i] * (half[i] - (i === j ? 0 : r)));
    const signs = [-1, 1];
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3,
        k = (a + 2) % 3;
      const vec = (i, j, l) => {
        const s = [];
        s[a] = i;
        s[b] = j;
        s[k] = l;
        return s;
      };
      for (const i of signs) {
        const face = [
          vec(i, -1, -1),
          vec(i, 1, -1),
          vec(i, 1, 1),
          vec(i, -1, 1),
        ];
        if (i < 0) face.reverse();
        this.polygon(
          face.map((s) => p(s, a)),
          c,
        );
        if (!r) continue;
        for (const j of signs) {
          const m = vec(i, j, -1),
            n = vec(i, j, 1);
          const edge = [p(m, a), p(m, b), p(n, b), p(n, a)];
          if (i * j < 0) edge.reverse();
          this.polygon(edge, c);
          if (a === 0)
            for (const l of signs) {
              const q = vec(i, j, l),
                corner = [p(q, a), p(q, b), p(q, k)];
              if (i * j * l < 0) corner.reverse();
              this.polygon(corner, c);
            }
        }
      }
    }
  }
  cylinder(x, y, z, r, h, c, n = 40, hole = 0, edge = 0.008) {
    edge = Math.min(edge, h * 0.37, (r - hole) * 0.39);
    const y0 = y - h / 2,
      y1 = y + h / 2;
    const path = [
      [hole, y0],
      [r - edge, y0],
      [r, y0 + edge],
      [r, y1 - edge],
      [r - edge, y1],
      [hole, y1],
    ];
    if (hole) path.push([hole, y0]);
    for (let j = 1; j < path.length; j++) {
      const [r0, a] = path[j - 1],
        [r1, b] = path[j];
      if (a === b && r0 === r1) continue;
      const vertex = (r, u, angle) => [
        x + r * cos(angle),
        u,
        z + r * sin(angle),
      ];
      const normal = (angle) =>
        unit([(b - a) * cos(angle), r0 - r1, (b - a) * sin(angle)]);
      each(n, (i, t) => {
        const u = t + tau / n;
        const pts = [
          vertex(r0, a, t),
          vertex(r1, b, t),
          vertex(r1, b, u),
          vertex(r0, a, u),
        ];
        const norms = [normal(t), normal(t), normal(u), normal(u)];
        if (!r0) {
          pts.pop();
          norms.pop();
        } else if (!r1) {
          pts.splice(1, 1);
          norms.splice(1, 1);
        }
        this.polygon(pts, c, n > 10 ? norms : null);
      });
    }
  }
  rod(a, b, r, c, n = 18) {
    this.inside(between(a, b), () =>
      this.cylinder(0, 0, 0, r, Math.hypot(...sub(a, b)), c, n, 0, 0),
    );
  }
  grid(cols, rows, fn, c) {
    const row = (j) =>
      Array.from({ length: cols + 1 }, (_, i) => fn(i / cols, j / rows));
    let lo = row(0);
    for (let j = 1; j <= rows; j++) {
      const hi = row(j);
      for (let i = 0; i < cols; i++) {
        const pts = [lo[i], lo[i + 1], hi[i + 1], hi[i]];
        this.polygon(
          pts.map((p) => p.slice(0, 3)),
          c,
          null,
          pts.map((p) => p.slice(3, 5)),
        );
      }
      lo = hi;
    }
  }
}
