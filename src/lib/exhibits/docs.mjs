// The directory uses a star for each document. Keep the original photograph
// legible in searches and in the reading room, with a travelling star on its rim.
import {
  move,
  group,
  turnX,
  turnY,
  turnZ,
  scale,
  rgb,
  each,
  tau,
  cos,
  sin,
} from '../vignettes/geometry.mjs';

export function make({ mesh, world, texture, shade }) {
  const tint = [
    [0.53, 1, 0.92, 1.7],
    [0.56, 0.74, 1, 1.7],
    [1, 0.76, 0.42, 1.7],
  ][world];
  const frame = mesh((g) => {
    g.block(0, 0, -0.035, 2.267, 1.52, 0.04, rgb(0xaca497, 0.82));
    g.grid(
      1,
      1,
      (u, v) => [(u - 0.5) * 2.24, (0.5 - v) * 1.486, 0, u, v],
      [1, 1, 1, 3.1],
    );
  });
  const orbit = mesh((g) => {
    const point = (t) => [1.382 * cos(t), 0.903 * sin(t), -0.08];
    each(88, (_, t) => g.rod(point(t), point(t + tau / 88), 0.003, tint, 4));
  });
  const star = mesh((g) => {
    each(8, (i, t) => {
      const r = i % 2 ? 0.074 : 0.162;
      const p = (x, b) => [x * cos(b), x * sin(b), 0.04];
      g.polygon(
        [p(0.029, t - tau / 16), p(r, t), p(0.029, t + tau / 16), [0, 0, 0.04]],
        tint,
      );
    });
  });
  return ({ image }) => {
    const photo = texture(image);
    return {
      draw({ time, x, y, slide, power, phase }, paper) {
        const t = time * 0.38 + phase;
        const base = group(
          move(0, 0.036 * sin(t)),
          turnY(0.105 * sin(t) + x * 0.28 + slide * 0.52),
          turnX(0.082 * cos(t) + 0.14 * y),
          scale(0.93 + 0.052 * power),
        );
        shade(0, -0.836, 1.28, 0.098, paper ? 0.21 : 0.48);
        photo.use();
        frame(base, 0.5, 0);
        const path = group(base, turnZ(-0.182 + 0.053 * cos(t)));
        orbit(path);
        for (let i = 0; i < 3; i++) {
          const a = t + i * 2.65;
          star(
            group(
              path,
              move(1.382 * cos(a), 0.903 * sin(a), 0.055),
              turnZ(0.21 * sin(t + i)),
              scale(i === 0 ? 1 : 0.45),
            ),
          );
        }
      },
      close: photo.close,
    };
  };
}
