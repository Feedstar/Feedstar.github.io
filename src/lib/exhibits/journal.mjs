import {
  move,
  group,
  turnX,
  turnY,
  turnZ,
  scale,
  rgb,
  tau,
  sin,
  cos,
} from '../vignettes/geometry.mjs';

// Print directly onto the bendable sheet. Two pens use the same vertical
// scale and represent the actual A/B samples in this particular note.
function print({ image, index, trace, label }, world) {
  const w = 768,
    h = 512;
  const sheet =
    typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(w, h)
      : Object.assign(document.createElement('canvas'), {
          width: w,
          height: h,
        });
  const ink = sheet.getContext('2d', { alpha: false });
  const blue = world === 1,
    book = world === 2;
  const paper = blue
    ? '#164b98'
    : book
      ? '#f5e7c9'
      : ['#f5f0de', '#e4f2ec', '#f7f3e9'][index % 3];
  const dark = blue ? '#e4f5ff' : book ? '#4c2e23' : '#143638';
  const accent = blue ? '#f5b466' : book ? '#b03316' : '#067973';
  ink.fillStyle = paper;
  ink.fillRect(0, 0, w, h);
  ink.strokeStyle = dark;
  ink.lineWidth = 1;
  ink.globalAlpha = blue ? 0.23 : 0.09;
  ink.beginPath();
  for (let x = 16; x < w; x += 16) {
    ink.moveTo(x, 0);
    ink.lineTo(x, h);
  }
  for (let y = 16; y < h; y += 16) {
    ink.moveTo(0, y);
    ink.lineTo(w, y);
  }
  ink.stroke();
  ink.globalAlpha = 1;
  const inset = blue ? 49 : book ? 32 : 23;
  const photoHeight = book ? 345 : 354;
  const photoWidth = w - 2 * inset;
  // Three-to-two masters may be density-corrected HTML images on WebKit
  // or decoded ImageBitmaps in a worker. Crop in destination coordinates.
  ink.save();
  ink.beginPath();
  ink.rect(inset, 53, photoWidth, photoHeight);
  ink.clip();
  const drawn = (photoWidth * 2) / 3;
  ink.drawImage(
    image,
    inset,
    53 + (photoHeight - drawn) * 0.5,
    photoWidth,
    drawn,
  );
  ink.restore();
  ink.strokeStyle = dark;
  ink.globalAlpha = 0.55;
  ink.strokeRect(inset - 4, 49, photoWidth + 8, photoHeight + 8);
  ink.globalAlpha = 1;
  ink.fillStyle = dark;
  ink.font = '700 19px Arial,sans-serif';
  ink.fillText('FEEDSTAR', inset, 33);
  ink.textAlign = 'right';
  ink.fillStyle = accent;
  ink.fillText('Nº ' + String(index).padStart(2, '0'), w - inset, 33);
  ink.textAlign = 'left';
  ink.fillStyle = dark;
  ink.font = 'bold 27px Arial,sans-serif';
  ink.fillText(label || 'Field Notes', inset, 463, 310);
  ink.fillStyle = accent;
  ink.fillRect(inset, 478, 84, 4);
  ink.lineWidth = 3;
  ink.lineCap = 'round';
  const left = book ? 422 : 394;
  for (const [i, row] of (trace || '').split('/').entries()) {
    ink.strokeStyle = i
      ? blue
        ? '#ffb975'
        : '#c05a2a'
      : blue
        ? '#bdf5ff'
        : '#09776f';
    ink.beginPath();
    for (let k = 0; k < row.length; k++) {
      const x = left + (k * (w - inset - left)) / (row.length - 1);
      const y = 482 - parseInt(row[k], 36) * 1.65;
      if (k) ink.lineTo(x, y);
      else ink.moveTo(x, y);
    }
    ink.stroke();
  }
  if (book) {
    ink.fillStyle = '#8d5327';
    ink.fillRect(382, 0, 4, h);
    ink.fillStyle = paper;
    for (const x of [377, 388]) ink.fillRect(x, 0, 2, h);
  }
  return sheet;
}

const gold = rgb(0xf0ac4a, 0.76),
  copper = rgb(0xb06830, 0.53),
  metal = rgb(0xbccfdc, 0.72),
  navy = rgb(0x132a46, 0.35);
function pinned({ mesh, shade }) {
  const pin = mesh((g) => {
    g.cylinder(0, 0.016, 0, 0.061, 0.03, navy, 20);
    g.cylinder(0, 0.078, 0, 0.033, 0.093, copper, 20);
    g.cylinder(0, 0.14, 0, 0.067, 0.049, gold, 24);
    g.cylinder(0, 0.168, 0, 0.049, 0.01, rgb(0xffd681, 0.67), 24);
  });
  const page = mesh((g) =>
    g.grid(
      24,
      18,
      (u, v) => [2.31 * (u - 0.5), 0.089 - v * 1.586, 0, u, v],
      [1, 1, 1, 4.1],
    ),
  );
  return ({ time, phase, x, y, power, slide }, paper) => {
    const t = time + phase;
    const drift = sin(t * 1.4) + 0.4 * cos(1.75 * t);
    const roll = 0.05 * sin(phase + 0.5) + 0.027 * drift + (x + slide) * 0.027;
    const base = group(
      move(0, 0.711, 0),
      turnY(0.07 * sin(phase) - 0.16 * x - slide * 0.31),
      turnX(-0.047 - y * 0.069),
    );
    shade(0.019, -0.27, 1.33, 0.681, paper ? 0.158 : 0.63);
    shade(0.06, -0.788 + 0.021 * drift, 1.25, 0.146, paper ? 0.19 : 0.76);
    page(
      group(
        base,
        turnZ(roll),
        scale(1 - 0.025 * power - 0.042 * Math.abs(slide)),
      ),
    );
    pin(group(base, turnX(1.75), turnZ(0.08)));
  };
}
function scroll({ mesh, shade }) {
  const shaft = mesh((g) => {
    g.cylinder(0, 0, 0, 0.089, 1.65, navy, 20);
    g.cylinder(0, 0, 0, 0.092, 1.47, rgb(0x265aff, 0.42), 20);
    for (const i of [-1, 1]) {
      g.cylinder(0, 0.765 * i, 0, 0.109, 0.078, metal, 20);
      g.cylinder(0, 0.824 * i, 0, 0.075, 0.051, copper, 20);
      g.cylinder(0, 0.856 * i, 0, 0.05, 0.022, navy, 18);
      g.block(0, 0.759 * i, 0.105, 0.023, 0.034, 0.01, navy);
    }
    for (let j = 0; j < 3; j++)
      g.inside(turnY((j * tau) / 3), () =>
        g.block(0, 0, 0.091, 0.009, 1.4, 0.004, metal),
      );
  });
  const sheet = mesh((g) =>
    g.grid(
      36,
      10,
      (u, v) => [(u - 0.5) * 2.466, (0.5 - v) * 1.44, 0, u, v],
      [1, 1, 1, 4.3],
    ),
  );
  return ({ time, phase, x, y, power, slide }, paper) => {
    const t = time + phase;
    const root = group(
      turnY(0.097 * sin(t * 0.78) - 0.193 * x - slide * 0.34),
      turnX(0.08 * cos(0.65 * t) + y * 0.14),
      turnZ(0.027 * sin(t * 0.93) + 0.028 * slide),
      scale(0.963 - 0.01 * power - 0.044 * Math.abs(slide)),
    );
    shade(0, -0.802, 1.46, 0.16, paper ? 0.26 : 0.72);
    sheet(root);
    for (const side of [-1, 1])
      shaft(
        group(
          root,
          move(1.218 * side, 0, 0.024),
          turnY(sin(1.35 * t) * 1.22 + slide),
        ),
      );
  };
}
function volume({ mesh, shade }) {
  const stars = mesh((g) => {
    for (let i = 0; i < 39; i++) {
      const angle = i * 2.4;
      const x = 1.406 * Math.sign(cos(angle)) * Math.abs(cos(angle)) ** 0.51;
      const y = 0.895 * Math.sign(sin(angle)) * Math.abs(sin(angle)) ** 0.49;
      const r = (i % 5 === 0 ? 0.043 : 0.017) * (0.78 + 0.23 * sin(i * 1.61));
      for (const [w, h] of [
        [r, 0.27 * r],
        [0.24 * r, r],
      ]) {
        g.polygon(
          [
            [x - w, y, 0],
            [x, y - h, 0],
            [x + w, y, 0],
            [x, y + h, 0],
          ],
          [1, 0.78, 0.43, 7.2],
        );
      }
    }
  });
  const cover = mesh((g) => {
    g.block(0, 0, -0.126, 2.55, 1.64, 0.086, rgb(0x79311d), 0.032);
    g.block(0, 0, -0.089, 2.484, 1.586, 0.021, gold);
    for (const side of [-1, 1]) {
      g.block(side * 0.63, 0, -0.034, 1.19, 1.522, 0.128, rgb(0xd5a366));
      for (let i = 0; i < 4; i++) {
        g.block(
          side * 0.631,
          0,
          -0.063 + i * 0.026,
          1.205,
          1.54,
          0.016,
          rgb(i % 2 ? 0xf2ca91 : 0xffeac1),
        );
      }
    }
    g.block(0.78, -0.761, 0.009, 0.103, 0.275, 0.013, rgb(0xac2e16));
    g.block(0.78, -0.865, 0.018, 0.098, 0.013, 0.009, gold);
    g.cylinder(0, 0, -0.116, 0.086, 1.65, rgb(0x843e20), 16);
    for (const side of [-1, 1])
      g.cylinder(0, side * 0.81, -0.116, 0.091, 0.042, gold, 16);
  });
  const spread = mesh((g) =>
    g.grid(
      36,
      6,
      (u, v) => [2.42 * (u - 0.5), 1.516 * (0.5 - v), 0.067, u, v],
      [1, 1, 1, 4.5],
    ),
  );
  const leaf = mesh((g) =>
    g.grid(
      22,
      8,
      (u, v) => [u, 1.511 * (0.5 - v), 0.113, u, v],
      [1, 0.99, 0.95, 4.73],
    ),
  );
  return ({ time, phase, x, y, power, slide, age }, paper) => {
    const t = time + phase;
    shade(0, -0.805, 1.33, 0.136, paper ? 0.21 : 0.63);
    const beat = (age * 0.17 + phase * 0.45) % 1;
    const flip = clamp((beat - 0.7) / 0.25);
    const arc = 1 - Math.abs(1 - 2 * flip);
    // The travelling leaf springs away from the spine. Pull to riffle it.
    const angle =
      0.082 +
      0.047 * sin(2.36 * t) +
      2.85 *
        clamp(
          arc * arc * (3 - 2 * arc) * (1 - clamp(power)) +
            0.18 * power +
            Math.abs(slide) * 0.79,
        );
    // Tip the book slightly toward the viewer while the leaf is upright.
    // Reserve room for the far corner, without flattening the paper.
    const rising = sin(angle);
    const settle = 1 - 0.92 * rising;
    const book = group(
      move(0, (0.02 + 0.037 * sin(t * 1.35)) * settle, -0.12 - 0.13 * rising),
      turnY(sin(t * 0.91) * 0.096 - 0.184 * x),
      turnX((-0.306 + 0.046 * cos(t * 0.68) + y * 0.147) * settle),
      turnZ((0.065 * sin(t * 0.74) + 0.03 * x) * settle),
      scale(0.956 - 0.087 * rising - 0.023 * power),
    );
    stars(
      group(
        move(0.042 * sin(t * 0.67) + 0.042 * x, 0.052 * cos(t * 0.83), -0.51),
        turnY(0.123 * sin(t * 0.6)),
      ),
    );
    cover(book);
    spread(book);
    leaf(book, angle);
  };
}
const clamp = (x) => Math.max(0, Math.min(1, x));
export function make(stage) {
  const draw = [pinned, scroll, volume][stage.world](stage);
  return (data) => {
    const printMap = stage.texture(print(data, stage.world));
    return {
      draw(frame, paper) {
        printMap.use();
        draw(frame, paper);
      },
      close: printMap.close,
    };
  };
}
