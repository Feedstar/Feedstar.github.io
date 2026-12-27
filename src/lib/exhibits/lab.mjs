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
  sin,
  cos,
} from '../vignettes/geometry.mjs';
import { exhibit } from './replay.mjs';

const dark = rgb(0x172634, 0.46),
  alloy = rgb(0xc0d3de, 0.79),
  brass = rgb(0xffb553, 0.74),
  teal = rgb(0x309d98, 0.47),
  indigo = rgb(0x295ace, 0.46);
const cyan = [0.24, 0.98, 0.9, 1.8],
  blue = [0.22, 0.72, 1, 1.8],
  warm = [1, 0.51, 0.1, 1.8];
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

function lathe({ mesh }) {
  const foot = mesh((g) => {
    g.cylinder(0, -0.054, 0, 0.947, 0.087, dark, 42);
    g.block(0, 0.073, -0.421, 2.3, 0.077, 0.114, dark);
    g.block(0, 0.106, -0.391, 2.29, 0.016, 0.054, teal);
    g.cylinder(0, 0.002, 0, 0.984, 0.047, alloy, 48);
    g.cylinder(0, 0.033, 0, 0.966, 0.019, cyan, 46);
  });
  const rotor = mesh((g) => {
    g.cylinder(0, 0, 0, 0.966, 0.069, teal, 48);
    g.cylinder(0, 0.035, 0, 0.981, 0.025, alloy, 48);
    g.cylinder(0, 0.051, 0, 0.898, 0.018, dark, 44);
    g.cylinder(0, 0.06, 0, 0.81, 0.009, teal, 42, 0.792);
    each(32, (i, t) =>
      g.inside(turnY(t), () => {
        g.block(
          0,
          0,
          0.963,
          i % 4 ? 0.032 : 0.08,
          0.036,
          0.014,
          i % 4 ? dark : brass,
        );
        if (i % 4 === 0) g.cylinder(0, 0.064, 0.868, 0.021, 0.019, brass, 7);
      }),
    );
  });
  return (t, x, open) => {
    const mount = group(move(0, -0.679, 0), turnX(0.098));
    foot(mount);
    rotor(
      group(mount, move(0, 0.073, 0), turnY(-0.61 * t + x * 0.69 + open * 1.3)),
    );
  };
}
function conveyor({ mesh }) {
  const track = mesh((g) => {
    for (const i of [-1, 1]) {
      g.block(0, 0, i * 0.346, 2.75, 0.079, 0.064, indigo);
      g.block(0, 0.036, i * 0.39, 2.756, 0.025, 0.016, alloy);
      for (let j = 0; j < 4; j++)
        g.block(
          i * (1.246 - j * 0.063),
          -0.001,
          0.384,
          0.035,
          0.033,
          0.013,
          blue,
        );
    }
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        g.block(i * 1.26, -0.081, j * 0.27, 0.11, 0.14, 0.113, dark);
    g.block(0, -0.061, 0.352, 0.59, 0.04, 0.023, dark);
    g.block(0, -0.054, 0.375, 0.442, 0.018, 0.015, blue);
  });
  const roll = mesh((g) => {
    g.cylinder(0, 0, 0, 0.076, 0.701, alloy, 12);
    g.cylinder(0, 0.39, 0, 0.043, 0.076, dark, 12);
    g.block(0, 0.432, 0, 0.05, 0.01, 0.013, brass);
  });
  const bridge = mesh((g) => {
    for (const s of [-1, 1]) {
      g.block(s * 1.254, 0.059, -0.43, 0.073, 1.59, 0.084, dark);
      g.block(s * 1.244, 0.076, -0.376, 0.019, 1.49, 0.026, alloy);
      g.block(s * 1.254, -0.579, -0.431, 0.122, 0.239, 0.134, indigo);
      g.block(s * 1.254, 0.807, -0.41, 0.14, 0.134, 0.161, indigo);
      g.block(s * 1.255, 0.81, -0.318, 0.079, 0.033, 0.03, blue);
    }
    g.rod([-1.24, 0.828, -0.41], [1.24, 0.828, -0.41], 0.028, alloy);
    g.rod([-1.24, 0.786, -0.41], [1.24, 0.786, -0.41], 0.014, dark);
  });
  const scanner = mesh((g) => {
    g.block(0, 0.01, -0.25, 0.141, 0.061, 0.544, alloy);
    g.block(0, 0, 0, 0.23, 0.081, 0.122, dark);
    g.block(0, -0.033, 0.065, 0.188, 0.038, 0.031, blue);
    g.block(0, 0.036, 0.048, 0.146, 0.069, 0.072, alloy);
  });
  return (t, x, open, beam) => {
    const base = group(move(0, -0.757, 0), turnX(0.198));
    track(base);
    for (let i = -7; i <= 7; i++)
      roll(
        group(base, move(i * 0.182, 0.022, 0), turnX(tau / 4), turnY(t * 3.8)),
      );
    bridge();
    scanner(move(2.2 * (beam - 0.5), 0.823, 0.042));
  };
}
function gimbal({ mesh }) {
  const plinth = mesh((g) => {
    g.cylinder(0, -0.031, 0, 0.62, 0.064, dark, 32);
    g.cylinder(0, 0.008, 0, 0.577, 0.031, brass, 32);
    g.cylinder(0, 0.056, 0, 0.511, 0.064, dark, 32);
    g.cylinder(0, 0.106, 0, 0.474, 0.032, brass, 32);
    g.cylinder(0, 0.139, 0, 0.445, 0.029, dark, 32);
    g.cylinder(0, 0.181, 0, 0.298, 0.085, brass, 32);
    g.cylinder(0, 0.217, 0, 0.462, 0.032, dark, 32);
    g.cylinder(0, 0.241, 0, 0.545, 0.025, brass, 32);
    g.cylinder(0, 0.264, 0, 0.496, 0.036, dark, 32);
  });
  const circle = mesh((g) => {
    const point = (t) => [1.304 * cos(t), 0.827 * sin(t), 0];
    each(52, (i, t) => {
      g.rod(point(t), point(t + tau / 52), 0.014, brass, 7);
      if (i % 13 === 0) g.cylinder(...point(t), 0.053, 0.079, brass, 12);
    });
  });
  const bead = mesh((g) => g.cylinder(0, 0, 0, 0.055, 0.087, warm, 9));
  return (t, x, open) => {
    plinth(group(move(0, -0.781, 0), turnX(0.102)));
    const orbit = group(
      move(0, 0.018, -0.35),
      turnZ(0.22 * sin(0.94 * t + x)),
      turnY(0.213 * cos(t * 0.71) * open),
    );
    circle(orbit);
    const a = t * 0.92;
    bead(group(orbit, move(1.304 * cos(a), 0.827 * sin(a), 0), turnX(a)));
  };
}

// The photograph sits on a retractable plate. Fold the brass lens into
// the base in the orrery, feed the other two plates through their guide slots.
function plate({ world, mesh }) {
  const enamel = [teal, indigo, brass][world];
  const signal = [cyan, blue, warm][world];
  const panel = mesh((g) => {
    if (world === 2) {
      const rim = (t) => [1.178 * cos(t), 0.716 * sin(t), 0];
      const face = [];
      each(56, (i, t) => {
        const a = rim(t);
        face.push(a);
        g.rod(a, rim(t + tau / 56), 0.021, brass, 6);
        if (i % 7 === 0) g.cylinder(...a, 0.037, 0.052, alloy, 10);
      });
      g.polygon(
        face,
        [1, 1, 1, 3.1],
        null,
        face.map(([x, y]) => [0.5 + x / 2.39, 0.5 - y / 1.59]),
      );
      return;
    }
    g.block(0, 0, -0.044, 2.27, 1.397, 0.082, dark, 0.027);
    g.grid(
      1,
      1,
      (u, v) => [(u - 0.5) * 2.23, (0.5 - v) * 1.348, 0.004, u, v],
      [1, 1, 1, 3.1],
    );
    for (const j of [-1, 1]) {
      g.block(0, 0.685 * j, 0.012, 2.248, 0.021, 0.032, alloy);
      for (const side of [-1, 1]) {
        g.block(1.127 * side, 0.439 * j, 0.016, 0.058, 0.371, 0.038, enamel);
        g.block(1.128 * side, 0.492 * j, 0.037, 0.016, 0.08, 0.009, signal);
        g.block(1.049 * side, 0.65 * j, 0.016, 0.178, 0.043, 0.033, enamel);
      }
      g.cylinder(1.132 * j, 0, 0, 0.024, 1.338, enamel, 12);
      g.cylinder(1.132 * j, 0, 0, 0.032, 0.33, alloy, 12);
    }
  });
  return (t, open, x, y, turn, beam) => {
    if (world === 2) {
      panel(
        group(
          move(0, 0.046 - 0.671 * open, -0.19 * open),
          turnX(open * 1.483 + (1 - open) * (0.118 * cos(t) + y * 0.084)),
          turnY((1 - open) * (0.242 * sin(t * 0.76) - x * 0.169) + turn * 0.05),
          turnZ(0.063 * sin(t * 0.63)),
          scale(1 - 0.57 * open),
        ),
      );
    } else if (open < 0.995) {
      const root = group(
        move(0, 0.038 - 1.391 * open, -0.075 - 0.3 * open),
        turnY((1 - open) * (0.094 * sin(0.92 * t) - x * 0.138) + turn * 0.049),
        turnX((1 - open) * (0.075 * cos(0.77 * t) + 0.098 * y)),
      );
      panel(root, beam, world === 1 ? 1 : 0, -0.57);
    }
  };
}

export function make(stage) {
  const { world, shade } = stage;
  const plinth = [lathe, conveyor, gimbal][world](stage);
  const shutter = plate(stage);
  return ({ image, id, index }) => {
    const photo = stage.texture(image);
    let clip,
      readyAt,
      previous,
      closed = false;
    let open = 0,
      cursor = 0;
    const abort = new AbortController();
    // Only visible experiments request a small local pose track. The plate
    // remains fully usable on its own if that request is interrupted.
    fetch('/art/exhibits/' + id + '.json', { signal: abort.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && !closed) clip = exhibit(stage, data);
      })
      .catch(() => {});
    function draw({ time, age, phase, x, y, slide, power }, paper) {
      const t = time + phase;
      const beam = 0.5 + 0.453 * sin(t * 1.47);
      const lean = x * 0.23 + slide * 0.8;
      let target = 0;
      if (clip) {
        readyAt ??= age;
        const elapsed = age - readyAt;
        const cycle =
          (elapsed + ((index - 1) % 3) * 3.24 + 0.52 * sin(phase)) %
          (12 + 0.93 * cos(phase));
        target = Math.max(
          clamp(power * 1.6),
          ease((cycle - 1.1) * 1.5) * ease((8.4 - cycle) * 1.5),
        );
      }
      const dt = clamp(Math.min(0.068, age - (previous ?? age)));
      previous = age;
      open += (target - open) * (1 - Math.exp(-dt * 10.5));
      if (open < 0.14) cursor = 0;
      const amount = ease(open);
      shade(0.01, -0.81, 1.432, 0.187, paper ? 0.24 : 0.86);
      photo.use();
      plinth(t, x, amount, beam);
      shutter(t, amount, x, y, slide, beam);
      if (clip && amount > 0.18) {
        const lift = ease((amount - 0.18) / 0.82);
        if (lift > 0.48) cursor = clamp(cursor + dt * 0.194);
        const progress = clamp(cursor + slide * 0.58);
        const base = group(
          move(0, -0.526 + 0.638 * lift, 0.049),
          turnX(y * 0.154),
          turnY(0.162 * sin(0.95 * t) + lean),
          scale(0.018 + 0.968 * lift),
        );
        clip.paint(base, progress);
      }
    }
    return {
      draw,
      close() {
        closed = true;
        abort.abort();
        photo.close();
        clip?.close();
      },
    };
  };
}
