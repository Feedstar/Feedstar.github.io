import { createDiorama } from './scene.mjs';
import {
  move as at,
  turnX as rx,
  turnY as ry,
  turnZ as rz,
  scale,
  mul,
  group as combine,
  tau,
  cos,
  sin,
  rgb,
  each,
} from './geometry.mjs';
const white = rgb(0xe5eeed, 0.23),
  black = rgb(0x222c3b, 0.46),
  carbon = rgb(0x192331, 0.16),
  gray = rgb(0x5d6c82, 0.76),
  steel = rgb(0xb3c0c9, 0.78),
  chrome = rgb(0xd8e6ed, 0.89);
const brass = rgb(0xecaa48, 0.78),
  gold = rgb(0xf9c966, 0.57),
  copper = rgb(0xc27037, 0.8);
const jade = rgb(0x139a91, 0.24),
  aqua = rgb(0x63efe4, 2),
  navy = rgb(0x364ed3, 0.29),
  orange = rgb(0xfc713d, 0.21);
const half = tau / 4;
const ease = (x) => {
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
};
function radial(g, count, r, fn) {
  each(count, (i, a) => g.inside(mul(ry(a), at(r, 0, 0)), () => fn(i)));
}
function bolt(g, x, y, z, r = 0.036) {
  g.cylinder(x, y, z, r, r * 0.54, steel, 12, 0, 0);
  g.cylinder(x, y + r * 0.29, z, r * 0.55, 0.002, carbon, 6, 0, 0);
}
function motor(g, x, y, r) {
  g.inside(combine(at(x, y, 0), rx(half)), () => {
    g.cylinder(0, 0, 0, r, 0.36, black);
    for (const i of [-1, 1]) {
      g.cylinder(0, i * 0.19, 0, r * 0.92, 0.068, white);
      g.cylinder(0, i * 0.232, 0, r * 0.76, 0.032, jade);
      g.cylinder(0, i * 0.248, 0, r * 0.556, 0.014, gray);
    }
    g.cylinder(0, 0.259, 0, r * 0.32, 0.018, chrome);
    radial(g, 6, r * 0.69, () => bolt(g, 0, 0.247, 0, 0.013));
  });
}
function arm({ mesh }) {
  const bench = mesh((g) => {
    g.cylinder(-1.34, -0.976, -0.12, 0.579, 0.112, black, 72);
    g.cylinder(-1.34, -0.887, -0.12, 0.5, 0.084, white, 64);
    g.cylinder(-1.34, -0.818, -0.12, 0.405, 0.107, gray, 56);
    g.cylinder(-1.34, -0.757, -0.12, 0.389, 0.025, aqua);
    g.inside(at(-1.34, -0.841, -0.12), () =>
      radial(g, 8, 0.45, () => bolt(g, 0, 0, 0)),
    );
    g.cylinder(1.03, -0.984, 0, 1.091, 0.122, black, 88);
    g.cylinder(1.03, -0.9, 0, 1.103, 0.043, gray, 88);
    g.cylinder(1.03, -0.867, 0, 1.057, 0.029, aqua, 88);
    g.cylinder(1.03, -0.781, 0, 1.04, 0.15, jade, 88);
    g.inside(at(1.03, -0.78, 0), () =>
      radial(g, 84, 1.038, () =>
        g.block(0, 0, 0, 0.015, 0.123, 0.021, black, 0),
      ),
    );
  });
  const rotor = mesh((g) => {
    g.cylinder(0, -0.679, 0, 1.087, 0.094, steel, 96);
    g.cylinder(0, -0.614, 0, 1.063, 0.051, white, 96);
    g.cylinder(0, -0.555, 0, 0.333, 0.09, black, 56);
    g.cylinder(0, -0.506, 0, 0.286, 0.043, jade, 48);
    g.cylinder(0, -0.476, 0, 0.199, 0.026, steel, 48, 0.13);
    g.cylinder(0, -0.478, 0, 0.074, 0.039, aqua);
    radial(g, 6, 0.717, () => {
      g.cylinder(0, -0.578, 0, 0.293, 0.037, carbon, 48);
      g.cylinder(0, -0.558, 0, 0.255, 0.038, gray, 40, 0.166);
      for (let i of [-1, 1]) bolt(g, 0.173, -0.573, i * 0.261, 0.024);
      g.block(0.304, -0.585, 0, 0.041, 0.008, 0.016, jade, 0);
    });
  });
  const part = mesh((g) => {
    g.cylinder(0, 0.042, 0, 0.219, 0.09, brass, 48, 0.092);
    g.cylinder(0, 0.114, 0, 0.161, 0.058, gold, 40, 0.093);
    g.cylinder(0, 0.149, 0, 0.149, 0.019, chrome, 40, 0.092);
    radial(g, 12, 0.19, () =>
      g.cylinder(0, 0.088, 0, 0.013, 0.004, black, 8, 0, 0),
    );
  });
  const base = mesh((g) => {
    g.cylinder(0, -0.668, 0, 0.375, 0.161, white);
    g.cylinder(0, -0.548, 0, 0.314, 0.099, jade);
    g.block(0, -0.466, 0, 0.448, 0.312, 0.325, white, 0.047);
    for (let i = 0; i < 6; i++)
      g.block(
        -0.225,
        -0.47,
        (i - 2.5) * 0.039,
        0.009,
        0.111,
        0.019,
        black,
        0.003,
      );
  });
  const upper = mesh((g) => {
    g.block(0.596, 0, 0, 1.24, 0.312, 0.265, white, 0.057);
    g.block(0.572, 0.145, 0, 0.68, 0.061, 0.151, jade, 0.021);
    g.block(0.62, -0.024, 0.134, 0.644, 0.115, 0.015, gray, 0.006);
    g.block(0.62, -0.016, 0.143, 0.533, 0.015, 0.005, aqua, 0);
    g.rod([0.14, -0.212, 0], [0.692, -0.212, 0], 0.068, gray);
    g.rod([0.691, -0.212, 0], [1.056, -0.212, 0], 0.043, chrome);
    g.block(0.921, -0.121, 0, 0.121, 0.224, 0.14, white);
    motor(g, 0, 0, 0.264);
    motor(g, 1.196, 0, 0.224);
  });
  const lower = mesh((g) => {
    g.block(0.681, 0, 0, 1.32, 0.268, 0.197, jade, 0.047);
    g.block(0.594, 0.121, 0, 0.661, 0.067, 0.172, white, 0.017);
    g.block(0.683, 0, 0.103, 0.715, 0.136, 0.021, white);
    for (let i = 0; i < 5; i++)
      g.block(0.469 + i * 0.058, 0, 0.117, 0.025, 0.076, 0.012, black, 0.002);
    g.rod([0.074, -0.178, 0], [1.201, -0.178, 0], 0.031, steel);
    motor(g, 1.361, 0, 0.168);
  });
  const hand = mesh((g) => {
    g.cylinder(0, -0.163, 0, 0.116, 0.094, gray);
    g.cylinder(0, -0.224, 0, 0.155, 0.046, black);
    g.cylinder(0, -0.256, 0, 0.138, 0.019, aqua);
    g.block(0, -0.315, 0, 0.515, 0.099, 0.137, white);
  });
  const finger = mesh((g) => {
    g.block(0, -0.398, 0, 0.087, 0.162, 0.133, gray);
    g.block(-0.014, -0.478, 0, 0.065, 0.07, 0.125, carbon);
  });
  return (time, x, y, boost) => {
    const cycle = time * 0.256,
      t = cycle % 1,
      transfer = ease((t - 0.69) / 0.29);
    const lift = ease((t - 0.18) / 0.215) - ease((t - 0.421) / 0.193);
    const descend = ease(t / 0.14) - ease((t - 0.644) / 0.162);
    const open = 1 - (ease((t - 0.117) / 0.063) - ease((t - 0.614) / 0.069));
    const angle = ((Math.floor(cycle) + transfer) * tau) / 6;
    const view = combine(
      at(-0.079, 0.244, 0),
      rx(0.374 - y * 0.113),
      ry(-0.33 + 0.122 * sin(time * 0.21) + x * 0.327),
      scale(1.03),
    );
    bench(view);
    const hub = mul(view, at(1.03, 0, 0));
    rotor(mul(hub, ry(angle)));
    each(6, (i, a) => {
      const pick = cos(a + angle) > 0.99 ? lift : 0;
      part(combine(hub, ry(a + angle), at(-0.717, -0.534 + pick * 0.68, 0)));
    });
    const height = -0.534 + 0.525 + 0.68 * lift + 0.464 * (1 - descend);
    const dz = 0.12 - 0.24 * (1 - descend);
    const dx = 1.653 + 0.145 * (1 - descend);
    const vx = Math.hypot(dx, dz),
      vy = height + 0.367;
    const elbow = -Math.acos(
      Math.max(
        -1,
        Math.min(
          1,
          (vx * vx + vy * vy - 1.196 ** 2 - 1.361 ** 2) / (2 * 1.196 * 1.361),
        ),
      ),
    );
    const shoulder =
      Math.atan2(vy, vx) -
      Math.atan2(1.361 * sin(elbow), 1.196 + 1.361 * cos(elbow));
    const turret = combine(view, at(-1.34, 0, -0.12), ry(-Math.atan2(dz, dx)));
    base(turret);
    const joint = combine(turret, at(0, -0.367, 0), rz(shoulder));
    upper(joint);
    lower(combine(joint, at(1.196, 0, 0), rz(elbow)));
    const wrist = mul(turret, at(vx, height, 0));
    hand(wrist);
    for (const i of [-1, 1])
      finger(
        combine(
          wrist,
          at(i * (0.265 + 0.065 * open), 0, 0),
          ry(i > 0 ? 0 : Math.PI),
        ),
      );
    return mul(view, at(0, -1.047, 0));
  };
}
function conveyor({ mesh }) {
  const station = mesh((g) => {
    // A pair of levelling feet, motor blocks, rails and the scanning gantry.
    for (const s of [-1, 1]) {
      for (const j of [-1, 1]) {
        g.cylinder(1.647 * s, -0.945, j * 0.518, 0.14, 0.079, carbon);
        g.cylinder(1.647 * s, -0.858, j * 0.518, 0.088, 0.131, chrome);
        g.block(1.647 * s, -0.668, j * 0.518, 0.241, 0.302, 0.193, gray, 0.017);
      }
      g.block(0, -0.452, s * 0.644, 4.584, 0.438, 0.121, navy, 0.044);
      g.block(0, -0.525, s * 0.711, 4.32, 0.126, 0.018, black);
      g.block(0, -0.389, s * 0.711, 4.27, 0.016, 0.014, white, 0.005);
      g.rod([-2.13, -0.188, s * 0.64], [2.13, -0.188, s * 0.64], 0.039, steel);
      for (let i = 0; i < 28; i++)
        g.block(
          -2.05 + 0.151 * i,
          -0.527,
          s * 0.721,
          0.039,
          0.061,
          0.009,
          i % 7 === 0 ? orange : gray,
          0,
        );
      g.block(-0.207, 0.163, s * 0.72, 0.223, 1.58, 0.19, steel, 0.022);
      g.block(-0.207, 0.746, s * 0.72, 0.291, 0.797, 0.236, navy, 0.021);
      g.block(-0.207, 0.718, s * 0.84, 0.161, 0.377, 0.012, black);
      for (let i = 0; i < 3; i++)
        g.block(
          -0.212,
          0.621 + i * 0.094,
          s * 0.851,
          0.099,
          0.044,
          0.012,
          i === 2 ? aqua : gray,
          0,
        );
      g.block(-0.207, -0.263, s * 0.761, 0.341, 0.334, 0.147, orange, 0.025);
      g.inside(mul(at(-0.207, -0.316, s * 0.844), rx(half)), () => {
        for (const i of [-1, 1]) bolt(g, i * 0.104, 0, 0);
      });
    }
    g.block(-0.207, 1.091, 0, 0.314, 0.265, 1.791, white, 0.034);
    for (const i of [-1, 1])
      g.rod(
        [-0.207 + 0.156 * i, 0.968, -0.712],
        [-0.207 + 0.156 * i, 0.968, 0.712],
        0.041,
        chrome,
      );
    g.block(-0.207, 1.225, 0, 0.146, 0.012, 1.527, black);
    for (let i = 0; i < 15; i++)
      g.block(-0.207, 1.237, (i - 7) * 0.093, 0.081, 0.018, 0.014, steel, 0);
  });
  const shaft = mesh((g) => {
    g.cylinder(0, 0, 0, 0.156, 1.143, steel, 28);
    for (const i of [-1, 1]) {
      g.cylinder(0, 0.516 * i, 0, 0.163, 0.043, carbon, 24);
      g.cylinder(0, 0.708 * i, 0, 0.087, 0.035, gray, 24);
      g.cylinder(0, 0.731 * i, 0, 0.053, 0.021, chrome, 6);
    }
    g.block(0.155, 0, 0, 0.006, 0.853, 0.021, gray, 0);
    g.block(0, 0.744, 0, 0.059, 0.007, 0.011, carbon, 0);
  });
  const shuttle = mesh((g) => {
    g.block(0, 0, 0, 0.728, 0.087, 0.824, black, 0.019);
    g.block(0, 0.06, 0, 0.661, 0.039, 0.741, steel);
    g.block(0, 0.129, 0, 0.542, 0.142, 0.616, navy, 0.025);
    for (const i of [-1, 1]) {
      g.block(0, 0.111, i * 0.329, 0.51, 0.042, 0.032, white, 0.006);
      for (const j of [-1, 1]) bolt(g, i * 0.221, 0.203, j * 0.257, 0.025);
    }
    g.cylinder(0, 0.241, 0, 0.189, 0.091, chrome, 36, 0.078);
    g.cylinder(0, 0.311, 0, 0.142, 0.077, orange, 36, 0.078);
    g.cylinder(0, 0.353, 0, 0.107, 0.016, steel, 32, 0.077);
    radial(g, 8, 0.156, () =>
      g.cylinder(0, 0.292, 0, 0.014, 0.012, carbon, 12),
    );
  });
  const head = mesh((g) => {
    g.block(0, 0.938, 0, 0.442, 0.236, 0.384, navy, 0.038);
    g.cylinder(0, 0.718, 0, 0.142, 0.246, steel);
    g.cylinder(0, 0.561, 0, 0.202, 0.106, orange);
    g.cylinder(0, 0.487, 0, 0.161, 0.054, black);
    g.cylinder(0, 0.456, 0, 0.117, 0.023, aqua);
  });
  const beam = mesh((g) => {
    g.block(0, 0.221, 0, 0.007, 0.463, 0.014, aqua, 0);
    g.rod([0, 0.435, 0], [0, 0.034, 0.172], 0.008, aqua, 8);
    g.rod([0, 0.435, 0], [0, 0.034, -0.172], 0.008, aqua, 8);
  });
  return (time, x, y) => {
    const frame = combine(
      at(0.03, 0.076, 0),
      rx(0.369 - y * 0.107),
      ry(-0.477 + 0.11 * sin(time * 0.26) + x * 0.258),
      scale(1.02),
    );
    station(frame);
    const t = time * 0.489,
      cycle = t % 1,
      shift = 0.928 * (Math.floor(t) + ease((cycle - 0.45) / 0.55));
    each(14, (i) =>
      shaft(
        combine(
          frame,
          at(-2.072 + i * 0.319, -0.347, 0),
          rx(half),
          ry(shift / 0.156),
        ),
      ),
    );
    for (let i = 0; i < 5; i++) {
      const d = ((i * 0.928 + shift + 0.464 * 5) % (5 * 0.928)) - 2.32;
      const size = ease((2.32 - Math.abs(d)) / 0.508);
      if (size > 0.002)
        shuttle(combine(frame, at(d - 0.207, -0.194, 0), scale(size)));
    }
    const scan = ease(cycle / 0.43);
    const z =
      cycle < 0.45
        ? -0.185 + 0.37 * scan
        : 0.185 - 0.37 * ease((cycle - 0.45) / 0.55);
    const rig = mul(frame, at(-0.207, 0, z));
    head(rig);
    if (cycle < 0.45) beam(rig);
    return mul(frame, at(0, -0.991, 0));
  };
}
function gyroscope({ mesh }) {
  const enamel = rgb(0x16414b, 0.53);
  const frame = mesh((g) => {
    g.cylinder(0, -1.216, 0, 1.137, 0.112, black, 96);
    g.cylinder(0, -1.144, 0, 1.088, 0.063, brass, 96);
    g.cylinder(0, -1.106, 0, 0.984, 0.022, enamel, 96);
    g.cylinder(0, -1.077, 0, 0.747, 0.057, carbon, 84);
    g.cylinder(0, -1.041, 0, 0.667, 0.021, brass, 84, 0.607);
    radial(g, 72, 0.854, (i) =>
      g.block(
        0,
        -1.09,
        0,
        i % 6 ? 0.066 : 0.159,
        0.012,
        i % 6 ? 0.008 : 0.017,
        gold,
        0,
      ),
    );
    for (const i of [-1, 1]) {
      g.block(i * 1.45, -1.129, 0, 1.053, 0.122, 0.32, black, 0.037);
      g.cylinder(i * 1.744, -1.055, 0, 0.221, 0.08, copper);
      g.cylinder(i * 1.744, -0.965, 0, 0.173, 0.112, brass);
      g.cylinder(i * 1.744, -0.302, 0, 0.109, 1.277, enamel);
      for (const d of [-0.86, -0.79, 0.077, 0.145])
        g.cylinder(i * 1.744, d, 0, 0.134, 0.047, brass);
      g.inside(combine(at(i * 1.744, 0.316, 0), rz(half)), () => {
        g.cylinder(0, 0, 0, 0.214, 0.307, brass);
        g.cylinder(0, 0, 0, 0.16, 0.449, carbon);
        g.cylinder(0, 0, 0, 0.106, 0.514, chrome, 24);
        g.cylinder(0, 0, 0, 0.074, 0.537, gold, 8);
      });
      g.rod([i * 1.706, -0.263, 0], [i * 1.167, -1.071, 0], 0.056, brass);
      g.rod([i * 1.706, -0.263, 0], [i * 1.714, -1.041, 0.491], 0.049, copper);
      g.cylinder(i * 1.714, -1.14, 0.491, 0.115, 0.204, enamel);
    }
  });
  const outer = mesh((g) => {
    g.cylinder(0, 0, 0, 1.248, 0.149, brass, 126, 1.119, 0.018);
    g.cylinder(0, 0, 0, 1.251, 0.051, enamel, 126, 1.24, 0.004);
    radial(g, 80, 1.185, (i) =>
      g.block(
        0,
        0.074,
        0,
        i % 5 ? 0.042 : 0.103,
        0.007,
        i % 5 ? 0.009 : 0.017,
        black,
        0,
      ),
    );
    g.rod([-1.65, 0, 0], [-1.204, 0, 0], 0.083, brass);
    g.rod([1.65, 0, 0], [1.204, 0, 0], 0.083, brass);
    for (const j of [-1, 1])
      g.inside(combine(at(0, 0, 1.181 * j), rx(half)), () => {
        g.cylinder(0, 0, 0, 0.136, 0.281, copper);
        g.cylinder(0, 0, 0, 0.109, 0.38, steel);
        g.cylinder(0, 0, 0, 0.076, 0.419, black, 8);
      });
  });
  const inner = mesh((g) => {
    g.cylinder(0, 0, 0, 0.987, 0.15, enamel, 94, 0.857);
    g.cylinder(0, 0.066, 0, 0.992, 0.021, gold, 94, 0.856);
    g.cylinder(0, -0.066, 0, 0.992, 0.021, gold, 94, 0.856);
    for (const i of [-1, 1]) {
      g.rod([0, 0, i * 0.929], [0, 0, i * 1.12], 0.074, brass);
      g.inside(combine(at(0.906 * i, 0, 0), rz(half)), () => {
        g.cylinder(0, 0, 0, 0.146, 0.203, brass, 40);
        g.cylinder(0, 0, 0, 0.091, 0.252, black, 40);
      });
    }
  });
  const wheel = mesh((g) => {
    g.cylinder(0, 0, 0, 0.091, 1.94, chrome);
    g.cylinder(0, 0, 0, 0.27, 0.54, copper, 60);
    g.cylinder(0, 0, 0, 0.334, 0.16, brass, 64);
    g.cylinder(0, 0, 0, 0.717, 0.348, brass, 92, 0.56, 0.022);
    g.cylinder(0, 0, 0, 0.722, 0.124, copper, 92, 0.711, 0.004);
    radial(g, 8, 0.446, () =>
      g.block(0, 0, 0, 0.306, 0.131, 0.109, gold, 0.024),
    );
    for (const s of [-1, 1]) {
      g.cylinder(0, 0.174 * s, 0, 0.696, 0.014, gold, 92, 0.641);
      g.cylinder(0, 0.314 * s, 0, 0.193, 0.115, enamel, 40);
      g.cylinder(0, 0.412 * s, 0, 0.137, 0.083, brass, 40);
      g.inside(at(0, 0.182 * s, 0), () =>
        radial(g, 16, 0.616, () =>
          g.cylinder(0, 0, 0, 0.031, 0.014, black, 16),
        ),
      );
    }
  });
  return (t, x, y) => {
    const base = combine(
      at(0, 0.06, 0),
      rx(0.285 - y * 0.148),
      ry(-0.511 + x * 0.327 + 0.174 * cos(t * 0.21)),
      scale(0.888),
    );
    frame(base);
    const hinge = combine(
      base,
      at(0, 0.316, 0),
      rx(0.65 + 0.657 * sin(t * 0.721)),
    );
    outer(hinge);
    const rotor = mul(hinge, rz(-0.46 + 0.964 * sin(t * 0.927 - 0.39)));
    inner(rotor);
    wheel(combine(rotor, rz(half), ry(3.46 * t)));
    return mul(base, at(0, -1.286, 0));
  };
}
export const create = (gl, world, paper) =>
  createDiorama(gl, [arm, conveyor, gyroscope][world], world, paper);
