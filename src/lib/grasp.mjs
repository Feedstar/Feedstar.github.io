import rows from '../data/grip.json' with { type: 'json' };
export { rows };
export function draw(row, attr) {
  let [t, u, v, w, left, right, x, y, z] = row;
  const s = 712,
    a = 0.9063,
    b = 0.4226,
    d = 0.32,
    k = Math.sqrt(1 - d * d);
  let p = 0,
    q = 0.24;
  const project = (x, y, z) => [
    166 + s * (a * x + b * y),
    551 + s * (d * b * x - d * a * y - k * z),
  ];
  const joint = (angle, len) => {
    p += len * Math.sin(angle);
    q += len * Math.cos(angle);
    return project(p, 0, q);
  };
  const A = joint(0, 0),
    B = joint(u / 1e5, 0.4),
    C = joint((u + v) / 1e5, 0.36),
    D = joint((u + v + w) / 1e5, 0.11);
  const trans = ([x, y], dx = 0, dy = 0) =>
    'translate(' + (x + dx).toFixed(2) + ' ' + (y + dy).toFixed(2) + ')';
  const pair = ([x, y], dx = 0, dy = 0) =>
    (x + dx).toFixed(2) + ' ' + (y + dy).toFixed(2);
  const bar = (id, from, to, len, off) => {
    let angle = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;
    attr(
      id,
      'transform',
      trans(from, ...off) +
        'rotate(' +
        angle.toFixed(3) +
        ')scale(' +
        (Math.hypot(from[0] - to[0], from[1] - to[1]) / len).toFixed(3) +
        ' 1)',
    );
  };
  bar('beam1', A, B, 268, [-11, 7]);
  bar('beam2', B, C, 242, [-6, 1]);
  attr('j2', 'transform', trans(B, -16, 10) + 'scale(.88)');
  attr(
    'hose',
    'd',
    'M' +
      pair(A, -17, 14) +
      ' C' +
      pair(A, -160, -44) +
      ' ' +
      pair(B, -110, -60) +
      ' ' +
      pair(B, -8, -42) +
      ' M' +
      pair(B, 6, -25) +
      ' C' +
      pair(B, 27, -121) +
      ' ' +
      pair(C, 3, -120) +
      ' ' +
      pair(C, 20, -10),
  );
  const swing = ((((u + v + w) / 1e5 - Math.PI) * 180) / Math.PI) * 0.91;
  attr('claw', 'transform', trans(C) + 'rotate(' + swing.toFixed(2) + ')');
  const height = project(x / 1e4, y / 1e4, z / 1e4);
  attr('sample', 'transform', trans(height));
  const pad = (id, space, sign) => {
    const gap = (0.09 - space / 1e5) * s * sign;
    attr(
      id,
      'transform',
      trans(D, gap * b + sign * 6, -gap * a * d - 3) +
        'rotate(' +
        swing.toFixed(2) +
        ')',
    );
  };
  pad('farPad', left, 1);
  pad('pad', right, -1);
  const hy = height[1].toFixed(2);
  attr('pointer', 'transform', 'translate(0 ' + hy + ')');
  attr('heightLine', 'd', 'M' + pair(height, 34, 0) + 'H683');
  attr('zval', 'text', Math.round(z / 10));
}
export function sample(rows, t) {
  const i = rows.findIndex((r) => r[0] >= t);
  if (i < 0) return rows.at(-1);
  if (i === 0) return rows[0];
  const a = rows[i - 1],
    b = rows[i],
    f = (t - a[0]) / (b[0] - a[0]);
  return a.map((v, j) => v + (b[j] - v) * f);
}
