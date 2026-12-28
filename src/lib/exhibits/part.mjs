import { exhibit } from './replay.mjs';
import { move, group, turnX, turnY, rgb, sin } from '../vignettes/geometry.mjs';

// All pieces sit on the same indexed transfer pallet. Its top remains
// stationary against the rollers even when the mechanism is in motion.
export function make(stage) {
  const { world, mesh, shade } = stage;
  const rim = rgb(0xb7c6d3, 0.88),
    dark = rgb(0x23313c, 0.58),
    edge = rgb(0x4e606e, 0.85);
  const paint = [
    [0.22, 0.96, 0.84, 1.6],
    [1, 0.51, 0.24, 1.6],
    [1, 0.76, 0.37, 1.6],
  ][world];
  const pallet = mesh((g) => {
    g.block(0, -0.112, 0, 2.19, 0.086, 0.82, dark, 0.026);
    g.block(0, -0.074, 0, 2.29, 0.04, 0.859, edge);
    g.block(0, -0.04, 0, 2.342, 0.054, 0.884, rim);
    g.block(0, 0, 0, 2.28, 0.039, 0.87, dark);
    g.block(0, 0.02, 0, 2.13, 0.015, 0.77, edge);
    for (const sign of [-1, 1]) {
      g.block(1.11 * sign, 0.03, 0, 0.075, 0.064, 0.734, rim);
      for (const z of [-0.27, 0.27]) {
        g.cylinder(1.108 * sign, 0.063, z, 0.022, 0.009, dark, 8);
        g.cylinder(1.108 * sign, 0.066, z, 0.011, 0.009, rim, 6);
      }
      g.block(1.035 * sign, -0.04, 0.448, 0.165, 0.058, 0.023, dark);
      g.block(1.035 * sign, -0.04, 0.461, 0.099, 0.015, 0.009, paint);
      for (let i = 0; i < 5; i++)
        g.block(
          sign * (0.67 + 0.041 * i),
          -0.037,
          0.443,
          0.014,
          0.044,
          0.008,
          dark,
        );
    }
    for (let i = -6; i <= 6; i++)
      g.block(i * 0.149, 0.028, 0, 0.005, 0.004, 0.71, dark, 0);
    g.block(0, 0.054, 0, 1.76, 0.052, 0.532, dark);
    g.block(0, 0.08, 0, 1.64, 0.008, 0.516, paint);
    g.block(0, 0.104, 0, 1.81, 0.038, 0.563, rim);
    g.block(0, 0.129, 0, 1.78, 0.024, 0.536, edge);
    for (const sign of [-1, 1])
      for (const z of [-0.186, 0.186])
        g.cylinder(0.823 * sign, 0.142, z, 0.027, 0.009, dark, 8);
    g.block(0, -0.054, 0.452, 0.634, 0.107, 0.039, dark);
    for (let i = -10; i <= 10; i++)
      g.block(
        i * 0.026,
        -0.052,
        0.474,
        i % 3 ? 0.012 : 0.021,
        0.053,
        0.007,
        i % 4 ? rim : paint,
        0,
      );
  });
  const base = group(move(0, -0.642), turnX(0.224));
  return async ({ id, recording }) => {
    if (!recording) {
      try {
        const response = await fetch('/art/exhibits/' + id + '.json');
        if (!response.ok) return;
        recording = await response.json();
      } catch {
        return;
      }
    }
    const model = exhibit(stage, recording, true);
    const duration = Math.max(2.7, (recording.end - recording.begin) / 1000);
    const baseHeight = recording.anchors.length ? 0.148 : 0.116;
    let playhead = 0,
      last,
      ready = true;
    return {
      draw({ time, phase, power, x, y, current }, paper) {
        const yaw = 0.068 * sin(phase + time * 0.57) + 0.13 * x;
        const tilt = 0.025 * y;
        shade(0, -0.802, 1.38, 0.151, paper ? 0.36 : 0.91);
        pallet(base);
        // Run the recorded poses once as a part reaches the light. Keep the
        // final pose instead of playing collisions and friction in reverse.
        // A fresh inspection (return or hover) replays a finished run.
        const active = current || power > 0.35;
        if (active) {
          if (ready && playhead >= 1) playhead = 0;
          playhead = Math.min(
            1,
            playhead + Math.max(0, time - (last ?? time)) / duration,
          );
        }
        ready = !active;
        last = time;
        model.paint(
          group(
            move(0, baseHeight - 0.655, 0.004),
            turnY(yaw),
            turnX(tilt),
            move(0, 0.655),
          ),
          playhead,
        );
      },
      close: () => model.close(),
    };
  };
}
