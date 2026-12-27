// Offline contact sheets for the archive. Keep body poses separate from the
// meshes so a card can replay a short excerpt without starting a simulator.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import loadMuJoCo from '@mujoco/mujoco';
import {
  group,
  turnX,
  turnY,
  tau,
  transform,
} from '../src/lib/vignettes/geometry.mjs';
import { makeLiveModel } from '../src/lib/live-models.mjs';
import lessons from '../src/data/live.json' with { type: 'json' };
import traces from '../src/data/curves.json' with { type: 'json' };

const mj = await loadMuJoCo();
const root = new URL('../public/art/exhibits/', import.meta.url);
const checking = !process.argv.includes('--write');
if (!checking) mkdirSync(root, { recursive: true });
const round = (n) => Math.round(n * 100000) / 100000;
const section = (data, i, n = 3) =>
  Array.from(data.subarray(i * n, i * n + n), round);
const colors = (array, i) =>
  section(array, i, 4).map((x) => Math.round(x * 255));

// Z=0 is an infinite plane in Studio. A bounded plate under the moving
// bodies makes the same contact surface legible from a distance.
const decks = {
  contact: [-0.034, -0.057, 2.38, 0.72],
  differential: [0.07, 0.19, 1.42, 0.98],
  scanner: [0.704, 0, 1.872, 1.38],
  'range-array': [0.728, 0, 1.723, 1.61],
  'reaction-wheel': [0, 0, 0.82, 0.72],
  cartpole: [0, 0, 1.532, 0.47],
  'double-pendulum': [0, 0.04, 0.84, 0.64],
  gyro: [0, 0, 0.86, 0.79],
};
function boundsFor(camera) {
  const view = group(
    turnX((-camera.elevation * tau) / 360),
    turnY(((90 - camera.azimuth) * tau) / 360),
    turnX(-tau / 4),
  );
  const edges = [Infinity, -Infinity, Infinity, -Infinity];
  function include(point, half) {
    for (let i = 0; i < 2; i++) {
      edges[2 * i] = Math.min(edges[2 * i], point[i] - half[i]);
      edges[2 * i + 1] = Math.max(edges[2 * i + 1], point[i] + half[i]);
    }
  }
  function shape(point, axes, type, size) {
    const [r, h, d] = size;
    const half = [0, 1].map((k) => {
      const [x, y, z] = [0, 1, 2].map(
        (i) =>
          view[k] * axes[i] +
          view[4 + k] * axes[3 + i] +
          view[8 + k] * axes[6 + i],
      );
      if (type === 6)
        return Math.abs(r * x) + Math.abs(h * y) + Math.abs(d * z);
      if (type === 2) return r;
      return (type === 3 ? r : r * Math.hypot(x, y)) + Math.abs(h * z);
    });
    include(transform(view, point), half);
  }
  return { edges, shape };
}
function record(id) {
  const alt = [
    'tipping',
    'range-array',
    'differential',
    'inverse-kinematics',
    'gyro',
    'impact',
  ].includes(id);
  const model = mj.MjModel.from_xml_string(makeLiveModel(id, 'bloom', alt));
  const state = new mj.MjData(model);
  try {
    mj.mj_resetDataKeyframe(model, state, 0);
    const { extent } = model.stat;
    const camera = model.vis.global;
    const bodies = Array.from({ length: model.nbody }, () => []);
    const fit = boundsFor(camera),
      parts = [];
    const anchors = [];
    const deck =
      id.startsWith('arm-') || id === 'inverse-kinematics'
        ? [0.26, 0, 1.078, 0.444]
        : decks[id];
    if (deck) {
      const [x, y, w, h] = deck;
      const depth = round(0.018 * extent);
      const pos = [x, y, -depth],
        size = [w * 0.5, h * 0.5, depth];
      anchors.push([x, y, round(-1.85 * depth)]);
      bodies[0].push([6, ...pos, 1, 0, 0, 0, ...size, 69, 83, 98]);
      fit.shape(pos, [1, 0, 0, 0, 1, 0, 0, 0, 1], 6, size);
      for (const s of [-1, 1]) {
        bodies[0].push([
          6,
          x,
          y + s * h * 0.47,
          -0.0004,
          1,
          0,
          0,
          0,
          w * 0.492,
          0.004 * extent,
          0.001 * extent,
          150,
          168,
          178,
        ]);
      }
    }
    for (const key of ['geom', 'site']) {
      for (let i = 0; i < model['n' + key]; i++) {
        const type = model[key + '_type'][i];
        if (!type) continue; // The infinite floor is replaced by an exhibition plinth.
        const material = model[key + '_matid'][i];
        const rgba =
          material >= 0
            ? colors(model.mat_rgba, material)
            : colors(model[key + '_rgba'], i);
        if (rgba[3] < 110) continue;
        assert([2, 3, 5, 6].includes(type), id + ' primitive');
        parts.push({ key, i, type, size: section(model[key + '_size'], i) });
        bodies[model[key + '_bodyid'][i]].push([
          type,
          ...section(model[key + '_pos'], i),
          ...section(model[key + '_quat'], i, 4),
          ...section(model[key + '_size'], i),
          ...rgba.slice(0, 3),
        ]);
      }
    }
    if (['coupling', 'spring', 'impact', 'tendon', 'incline'].includes(id)) {
      const z = {
        coupling: 0.081,
        spring: 0.081,
        impact: 0.048,
        tendon: 0.1,
        incline: 0.05,
      }[id];
      for (const side of [-1, 1])
        anchors.push([
          round(model.stat.center[0] + side * 0.217 * extent),
          0,
          z,
        ]);
    }
    const { ms, start, curves } = traces[id];
    const end = Math.min(
      start + ms * (curves[0].length - 1),
      id === 'pendulum' ? 4300 : 3200,
    );
    const begin = id === 'impact' ? 460 : 0;
    const samples = id === 'gyro' ? 110 : 60;
    const frames = [];
    const lines = [];
    let step = 0;
    for (let j = 0; j <= samples; j++) {
      const goal = Math.round(
        (begin + ((end - begin) * j) / samples) / (1000 * model.opt.timestep),
      );
      for (; step < goal; step++) mj.mj_step(model, state);
      mj.mj_forward(model, state);
      if (j % 3 === 0 || j === samples)
        for (const { key, i, type, size } of parts)
          fit.shape(
            section(state[key + '_xpos'], i),
            section(state[key + '_xmat'], i, 9),
            type,
            size,
          );
      const frame = [];
      for (let b = 0; b < model.nbody; b++) {
        if (!bodies[b].length) continue;
        frame.push(...section(state.xpos, b), ...section(state.xquat, b, 4));
      }
      for (let i = 0; i < model.ntendon; i++) {
        const index = state.ten_wrapadr[i],
          count = state.ten_wrapnum[i];
        for (let k = 1; k < count; k++) {
          if (!j)
            lines.push([
              round(model.tendon_width[i]),
              ...colors(model.tendon_rgba, i).slice(0, 3),
            ]);
          frame.push(
            ...section(state.wrap_xpos, index + k - 1),
            ...section(state.wrap_xpos, index + k),
          );
        }
      }
      for (let i = 0; i < model.nsensor; i++) {
        if (model.sensor_type[i] !== mj.mjtSensor.mjSENS_RANGEFINDER.value)
          continue;
        const site = model.sensor_objid[i];
        const p = section(state.site_xpos, site);
        const distance = state.sensordata[model.sensor_adr[i]];
        const range = distance < 0 ? extent * 0.85 : distance;
        if (!j) lines.push([-0.0028 * extent, 255, 129, 41]);
        frame.push(
          ...p,
          ...p.map((v, k) =>
            round(v + state.site_xmat[9 * site + 3 * k + 2] * range),
          ),
        );
      }
      assert.ok(
        !j || frames[0].length === frame.length,
        id + ' changing vertex count',
      );
      assert(frame.every(Number.isFinite));
      frames.push(frame);
    }
    // Only moving coordinates need a timeline. Store a constant once.
    const paths = frames[0].map((v, i) =>
      frames.every((f) => f[i] === v) ? v : frames.map((f) => f[i]),
    );
    return {
      variant: alt ? 'b' : 'a',
      begin,
      end,
      anchors,
      bounds: fit.edges.map(round),
      extent: round(extent),
      view: [camera.azimuth, camera.elevation],
      bodies: bodies.filter((b) => b.length),
      lines,
      paths,
      samples,
    };
  } finally {
    state.delete();
    model.delete();
  }
}

let size = 0;
for (const id of Object.keys(lessons)) {
  const file = new URL(id + '.json', root);
  const data = JSON.stringify(record(id)) + '\n';
  if (checking)
    assert.equal(
      readFileSync(file, 'utf8').trimEnd() === data.trimEnd(),
      true,
      'run node scripts/prepare-exhibits.mjs --write for ' + id,
    );
  else writeFileSync(file, data);
  assert(data.length < 36000, id + ' oversized exhibit');
  size += data.length;
}
console.log(
  checking ? 'Verified' : 'Recorded',
  Object.keys(lessons).length,
  'MuJoCo exhibits,',
  Math.round(size / 1024),
  'KiB total.',
);
