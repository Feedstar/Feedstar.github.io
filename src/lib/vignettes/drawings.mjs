import { tau, cos, sin, each } from './geometry.mjs';

// Build print artwork once on the local canvas, with real paths for the
// mechanism, dimensions and plot. It then moves on the 3D paper mesh.
export function drawing(mode, plate) {
  const blue = mode === 1,
    atlas = mode === 2;
  const w = blue ? 1810 : 704,
    h = 956;
  const canvas =
    typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(w, h)
      : document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  const ink = blue ? '#ecfaff' : atlas ? '#4a3227' : '#112935';
  const accent = blue
    ? '#ffd094'
    : atlas
      ? '#933f22'
      : plate === 1
        ? '#cc501e'
        : '#00796f';
  const paper = blue
    ? '#174ab2'
    : atlas
      ? '#ffedc6'
      : plate === 1
        ? '#fff4d9'
        : plate === 2
          ? '#dcf1e9'
          : '#fffdfa';
  const thin = blue ? '#b6deff' : '#637980';
  const fill = (x, y, b, d, c) => {
    g.fillStyle = c;
    g.fillRect(x, y, b, d);
  };
  const line = (x, y, a, b, c = ink, r = 2) => {
    g.lineWidth = r;
    g.strokeStyle = c;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(a, b);
    g.stroke();
  };
  const circle = (x, y, r, c = ink, b = 2, f) => {
    g.beginPath();
    g.arc(x, y, r, 0, tau);
    if (f) {
      g.fillStyle = f;
      g.fill();
    }
    g.strokeStyle = c;
    g.lineWidth = b;
    g.stroke();
  };
  const type = (s, x, y, n, c = ink, bold = 650) => {
    g.fillStyle = c;
    g.font = bold + ' ' + n + 'px "Segoe UI",sans-serif';
    g.fillText(s, x, y);
  };
  const ring = (x, y, r, count, c = ink) => {
    circle(x, y, r, c, 3, paper);
    circle(x, y, r * 0.914, c, 1.5);
    circle(x, y, r * 0.635, c, 2);
    circle(x, y, r * 0.549, c, 2);
    circle(x, y, r * 0.318, c, 3);
    line(x - r - 9, y, x + r + 9, y, c, 1);
    line(x, y - r - 9, x, y + r + 9, c, 1);
    each(count, (_, a) =>
      circle(
        x + r * 0.781 * cos(a),
        y + r * 0.781 * sin(a),
        r * 0.076,
        c,
        2,
        blue ? '#10367b' : ink,
      ),
    );
  };
  function link(x, y, a, b, r) {
    const ang = Math.atan2(b - y, a - x);
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    const n = Math.hypot(b - y, a - x);
    fill(0, -r, n, r * 2, paper);
    for (let s of [-1, 1]) {
      line(0, r * s, n, r * s, ink, 4);
      line(0, 0.735 * r * s, n, 0.735 * r * s, ink, 2);
      line(n * 0.33, 0.212 * r * s, n * 0.68, 0.212 * r * s, accent, 4);
    }
    line(0, 0, n, 0, thin, 1.6);
    g.restore();
  }
  const joints = [
    [0, 0],
    [0, -124],
    [196, -345],
    [397, -215],
    [444, -282],
  ];
  function robot(x, y, z) {
    g.save();
    g.translate(x, y);
    g.scale(z, z);
    g.setLineDash([9, 7]);
    line(-95, -349, 412, -349, thin);
    line(196, -458, 196, 27, thin);
    line(386, -399, 386, 23, thin);
    circle(0, -124, 295, thin, 1.7);
    circle(196, -345, 200, thin, 1.3);
    g.setLineDash([]);
    for (let i = 0; i < 4; i++)
      link(...joints[i], ...joints[i + 1], 50 - i * 9);
    for (let i = 1; i < 5; i++) ring(...joints[i], 71 - i * 11, 8);
    fill(-96, -26, 192, 26, ink);
    fill(-76, -51, 152, 23, accent);
    for (let j = 0; j < 9; j++) line(-74 + j * 17, 4, -87 + j * 17, 20, ink, 2);
    line(-113, 0, 513, 0, ink, 3);
    line(-135, 0, -135, -345, ink);
    for (let y of [0, -345]) line(-148, y, -114, y, ink);
    line(-145, -337, -127, -355, ink);
    line(-145, 8, -127, -10, ink);
    type('L₁', 49, -293, 24, accent);
    type('L₂', 329, -338, 24, accent);
    type('q', 21, -211, 27, ink);
    type('X', 501, -19, 18);
    type('Z', -163, -363, 18);
    g.restore();
  }
  function sphere(x, y, r) {
    g.save();
    g.translate(x, y);
    g.rotate(-0.315);
    for (let i = 1; i <= 6; i++) {
      g.beginPath();
      g.ellipse(0, 0, (r * i) / 6, r, 0, 0, tau);
      g.lineWidth = i === 6 ? 4 : 1.6;
      g.strokeStyle = ink;
      g.stroke();
      const dy = ((i - 3) * r) / 3,
        rx = Math.sqrt(r * r - dy * dy);
      g.beginPath();
      g.ellipse(0, dy, rx, rx * 0.161, 0, 0, tau);
      g.stroke();
    }
    g.beginPath();
    g.ellipse(0, 0, r * 1.281, r * 0.28, 0.44, 0, tau);
    g.strokeStyle = accent;
    g.lineWidth = 6;
    g.stroke();
    line(0, -1.23 * r, 0, 1.23 * r, ink, 3);
    circle(0, -1.23 * r, 9, accent, 2, accent);
    circle(-1.024 * r, -0.315 * r, 17, ink, 2, accent);
    g.restore();
  }
  function plot(x, y, width, height) {
    for (let i = 0; i <= 8; i++)
      line(x + (width * i) / 8, y, x + (width * i) / 8, y + height, thin, 1);
    for (let i = 0; i <= 5; i++)
      line(x, y + (height * i) / 5, x + width, y + (height * i) / 5, thin, 1);
    for (let j = 0; j < 2; j++) {
      g.strokeStyle = j ? accent : ink;
      g.lineWidth = 4;
      g.beginPath();
      for (let i = 0; i <= width; i++) {
        const t = i / width;
        g.lineTo(
          x + i,
          y +
            height *
              (0.5 -
                0.45 * Math.cos(t * 25 + j * 2.7) * Math.exp(-t * (0.5 + j))),
        );
      }
      g.stroke();
    }
  }
  fill(0, 0, w, h, paper);
  if (!atlas) {
    g.globalAlpha = blue ? 0.42 : 0.22;
    for (let i = 0; i < w; i += 22)
      line(i, 0, i, h, blue ? '#87caff' : '#91a2a9', i % 110 ? 1 : 2.2);
    for (let i = 0; i < h; i += 22)
      line(0, i, w, i, blue ? '#87caff' : '#91a2a9', i % 110 ? 1 : 2.2);
    g.globalAlpha = 1;
  }
  g.strokeStyle = ink;
  g.lineWidth = 2.5;
  g.strokeRect(29, 29, w - 58, h - 58);
  line(31, 94, w - 31, 94, ink, 2);
  type('FEEDSTAR', 56, 76, 31);
  type('FIG. 0' + (plate + 1), w - 185, 74, 26, accent);
  if (blue) {
    robot(398, 747, 1.315);
    ring(1361, 452, 214, 12);
    ring(1614, 704, 83, 8);
    plot(947, 629, 219, 125);
    line(851, 191, 1564, 191, ink, 3);
    for (let i = 0; i < 51; i++)
      line(876 + 13 * i, 191, 876 + 13 * i, 191 + (i % 5 ? 8 : 24), ink, 1.6);
    type('AXIS 04', 938, 286, 33, accent);
    type('MOTION  /  CONTROL', 749, 857, 46);
    type('A — A', 239, 245, 29, accent);
    type('1 : 4', 1479, 861, 39);
    for (let i = 0; i < 10; i++) {
      circle(67 + i * 186, 914, 9, ink, 1, paper);
    }
  } else {
    type(
      atlas
        ? ['Rotation', 'Coordinates', 'Orbit'][plate]
        : ['Manipulator', 'Actuator', 'Response'][plate],
      58,
      185,
      62,
    );
    if (plate === 0 && !atlas) robot(171, 627, 0.859);
    else if (atlas && plate !== 1) sphere(w / 2, 451, 167);
    else if (plate === 1) {
      ring(337, 448, 197, 10, ink);
      each(37, (i, a) => {
        g.save();
        g.translate(337, 448);
        g.rotate(a);
        fill(191, -7, 21, 14, ink);
        g.restore();
      });
      type('Ø', 563, 617, 47, accent);
    } else plot(75, 249, 550, 360);
    line(62, 695, w - 62, 695);
    fill(65, 723, 148, 14, accent);
    for (let i = 0; i < 7; i++) {
      fill(65, 760 + 18 * i, i === 6 ? 169 : 301 + 22 * (i % 3), 5, thin);
      fill(440, 735 + 21 * i, i === 6 ? 73 : 154 + 16 * (i % 2), 5, ink);
    }
    line(414, 723, 414, 872, ink, 2);
    type('0' + (plate + 1), w - 95, h - 46, 24, accent);
  }
  return canvas;
}
