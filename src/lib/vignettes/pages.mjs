import { createDiorama } from './scene.mjs';
import {
  move as at,
  turnX as rx,
  turnY as ry,
  turnZ as rz,
  scale,
  group as chain,
  mul,
  rgb,
  tau,
  sin,
  cos,
  each,
} from './geometry.mjs';
import { drawing } from './drawings.mjs';
const gold = rgb(0xe9a846, 0.71),
  black = rgb(0x152639, 0.36),
  brass = rgb(0xf0ba64, 0.84),
  wine = rgb(0x7a2718, 0.17);
const mint = rgb(0x137569),
  leather = rgb(0x294554, 0.34),
  leaf = rgb(0xf9dfac, 0.18);
function wall({ mesh, texture }) {
  const pin = mesh((g) => {
    g.cylinder(0, 0, 0, 0.079, 0.028, black);
    g.cylinder(0, 0.041, 0, 0.046, 0.065, gold);
    g.cylinder(0, 0.087, 0, 0.074, 0.044, brass);
    g.cylinder(0, 0.116, 0, 0.051, 0.024, gold);
  });
  const images = [1, 2, 0].map((id, i) =>
    mesh(
      (g) =>
        g.grid(
          20,
          29,
          (u, v) => [(u - 0.5) * 1.838, 0.103 - v * 2.492, 0, u, v],
          [1, 1, 1, 4.1],
        ),
      texture(drawing(0, id)),
    ),
  );
  return (t, x, y, boost) => {
    const wall = chain(
      at(0, 0, -0.25),
      rx(-0.039 - y * 0.062),
      ry(0.066 + 0.185 * x),
    );
    for (const [i, [px, py, z, a]] of [
      [-1.482, 1.033, -0.152, 0.147],
      [1.46, 1.108, -0.136, -0.133],
      [-0.099, 1.339, 0.111, -0.061],
    ].entries()) {
      const page = chain(
        wall,
        at(px, py, z),
        rz(a + 0.035 * boost * sin(t + i) + 0.018 * sin(t * 0.82 + i)),
      );
      images[i](page, (tau * i) / 3, boost);
      pin(mul(page, rx(tau / 4)));
    }
    return chain(wall, at(0, 0, -0.231), rx(tau / 4));
  };
}
function blueprints({ mesh, texture }) {
  const holder = mesh((g) => {
    const enamel = rgb(0x283fc0, 0.31),
      metal = rgb(0xd5e4e9, 0.8);
    g.cylinder(0, 0, 0, 0.146, 2.63, black, 48);
    g.cylinder(0, 0, 0, 0.151, 2.39, enamel, 48);
    for (const i of [-1, 1]) {
      g.cylinder(0, 1.265 * i, 0, 0.174, 0.091, metal, 42);
      g.cylinder(0, 1.326 * i, 0, 0.125, 0.047, gold, 36);
      g.cylinder(0, 1.38 * i, 0, 0.071, 0.059, black, 6);
    }
  });
  const roll = mesh(
    (g) =>
      g.grid(
        88,
        15,
        (u, v) => [(u - 0.5) * 4.77, (0.5 - v) * 2.292, 0, u, v],
        [1, 1, 1, 4.3],
      ),
    texture(drawing(1, 0)),
  );
  return (t, x, y, boost) => {
    const view = chain(
      at(0.059, 0.061, -0.77),
      rx(0.227 - y * 0.097),
      ry(-0.226 + 0.202 * x),
      rz(0.089 + 0.034 * sin(0.47 * t)),
      scale(0.778),
    );
    roll(view, 0, boost);
    for (const i of [0, 1]) {
      const a = i * 8.8 - t * 0.9 + 0.56;
      const w = (0.34 + boost * 0.14) * sin(a) + 0.176 * cos(a * 1.5 + 0.37);
      const yy = w * 0.6 + 0.25 * cos(i * 4.1 + t * 0.67) + 0.17 * (i - 0.5);
      const xx =
        (i - 0.5) * 4.77 + 0.092 * sin(a * 2 - 0.3) - 0.07 * (2 * i - 1);
      holder(
        chain(
          view,
          at(xx + (2 * i - 1) * 0.066, yy, w + 1.23),
          rx(-0.091 * cos(a)),
          ry(0.62 * sin(t)),
        ),
      );
    }
  };
}
function library({ mesh, texture }) {
  const ribbon = rgb(0xb5381a, 0.166);
  const book = mesh((g) => {
    for (const i of [-1, 1]) {
      g.inside(rz(i * 0.068), () => {
        g.block(i * 0.698, -0.135, 0, 1.415, 0.066, 2.021, leather, 0.018);
        g.block(i * 0.683, -0.097, 0, 1.382, 0.012, 1.979, brass, 0.005);
        for (let n = 0; n < 4; n++)
          g.block(
            0.663 * i,
            -0.081 + 0.023 * n,
            0,
            1.326,
            0.021,
            1.903,
            n % 2 ? leaf : rgb(0xe8c593),
            0.006,
          );
        for (const s of [-1, 1])
          g.block(i * 1.337, -0.126, 0.954 * s, 0.149, 0.084, 0.125, gold);
      });
    }
    g.rod([0, -0.105, -1.01], [0, -0.105, 1.01], 0.091, wine);
    g.block(0.935, 0.025, 0.828, 0.117, 0.012, 0.719, ribbon, 0);
    g.inside(chain(at(0.935, -0.066, 1.244), rx(0.88)), () =>
      g.block(0, 0, 0, 0.117, 0.023, 0.242, ribbon, 0.006),
    );
  });
  const textures = [0, 1, 2].map((i) => texture(drawing(2, i)));
  const sheets = textures.map((tex) =>
    mesh(
      (g) =>
        g.grid(
          39,
          18,
          (u, v) => [u, 0, (v - 0.5) * 1.904, u, v],
          [1, 1, 1, 4.52],
        ),
      tex,
    ),
  );
  const closed = [wine, mint, leather].map((color) =>
    mesh((g) => {
      g.block(0, 0, 0, 1.34, 1.829, 0.315, leaf);
      for (const i of [-1, 1]) {
        g.block(0, 0, 0.184 * i, 1.409, 1.884, 0.057, color, 0.019);
        g.block(0.023, 0.807 * i, 0.216, 1.084, 0.023, 0.012, brass);
      }
      g.block(-0.673, 0, 0, 0.117, 1.888, 0.426, color, 0.04);
      for (const i of [-1, -0.84, 0.84, 1])
        g.block(-0.673, 0.826 * i, 0, 0.124, 0.064, 0.433, brass);
      g.inside(rx(tau / 4), () => {
        g.cylinder(0, 0.216, 0, 0.343, 0.021, brass, 44, 0.312);
        g.cylinder(0, 0.216, 0, 0.189, 0.023, gold, 6, 0.121);
      });
    }),
  );
  return (time, x, y, boost) => {
    const t = 0.213 * time + 0.163;
    const v = t % 1,
      progress = Math.min(1, Math.max(0, (v - 0.188) / 0.812));
    const eased = progress * progress * (3 - 2 * progress),
      id = Math.floor(t) % 3;
    const view = chain(
      at(0, -0.123 + 0.047 * sin(time * 0.81), 0.075),
      rx(0.773 - y * 0.096),
      ry(-0.268 + x * 0.19 + 0.091 * cos(0.77 * time)),
      scale(1.07),
    );
    book(view);
    sheets[id](view, 1);
    sheets[(id + 2) % 3](view, 0);
    sheets[(id + 1) % 3](mul(view, at(0, 0.006, 0)), eased);
    each(6, (i, a) => {
      const side = i % 2 ? 1 : -1,
        level = Math.floor(i / 2);
      const w = time * 0.45 + 2 * i;
      const xx =
        side *
        ((level === 1 ? 2.54 : level === 0 ? 1.957 : 2.15) +
          0.107 * sin(w) +
          0.113 * boost);
      const yy =
        [0.919, 0.023, -0.635][level] + 0.164 * cos(w) + 0.183 * sin(a);
      closed[i % 3](
        chain(
          at(xx, yy, -0.55 + 0.523 * sin(w * 0.71)),
          rz(side * -0.446 + 0.19 * cos(w)),
          rx(-0.167 + cos(w * 0.629) * 0.391),
          ry(-side * 0.74 + sin(w) * 0.78),
          scale([0.282, 0.23, 0.164][level]),
        ),
      );
    });
  };
}
export const create = (gl, world, paper) =>
  createDiorama(gl, [wall, blueprints, library][world], world, paper);
