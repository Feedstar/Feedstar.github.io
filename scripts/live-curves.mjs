// Re-sample the exact standalone keyframes used by Live. No model or solver
// is needed to inspect the resulting small, static data sets in an article.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import loadMuJoCo from '@mujoco/mujoco';
import { makeLiveModel } from '../src/lib/live-models.mjs';
import lessons from '../src/data/live.json' with { type: 'json' };
const position =
  (i = 0) =>
  (d) =>
    d.qpos[i];
const velocity =
  (i = 0) =>
  (d) =>
    d.qvel[i];
const sensor =
  (i = 0) =>
  (d) =>
    d.sensordata[i];
// label, unit, data source, initial cursor (ms), time per sample (ms),
// start (ms), display multiplier, decimal places, number of intervals.
const signals = {
  pendulum: ['摆角', 'rad', position(), 600, 40],
  actuator: ['关节角', 'rad', position(), 360, 10],
  contact: ['滑行距离', 'm', position(), 1600],
  'arm-model': ['底座转角', 'rad', position(), 500, 10],
  'arm-control': ['肩部角度', 'rad', position(1), 300, 10],
  'arm-sensors': ['工具点高度', 'mm', sensor(4), 1600, 10, 0, 1000, 1],
  'arm-contact': ['方块中心高度', 'mm', position(8), 1000, 10, 0, 1000, 1],
  'inverse-kinematics': ['工具点横坐标', 'm', sensor(2), 1000, 10],
  linkage: ['从动杆转角', 'rad', position(2), 800, 10],
  tendon: ['负载位移', 'mm', position(1), 180, 6, 0, 1000, 1],
  scanner: ['回波距离', 'm', sensor(), 882, 6],
  spring: ['滑台位移', 'cm', position(), 400, 20, 0, 100, 2],
  coupling: ['右侧滑台位移', 'cm', position(1), 1580, 20, 0, 100, 2],
  'double-pendulum': ['摆尖高度', 'm', sensor(6), 3200],
  inertia: ['飞轮角速度', 'rad/s', velocity(), 1000],
  gyro: ['轴尖离地高度', 'm', sensor(2), 400],
  cartpole: ['小车位移', 'cm', position(), 680, 20, 0, 100, 2],
  'torque-limit': ['抬臂角度', 'rad', position(), 720],
  gearing: ['从动轮转角', 'rad', position(1), 1560, 10],
  differential: ['车体侧向位移', 'm', position(1), 3200],
  'reaction-wheel': ['底盘角速度', 'rad/s', velocity(), 1000, 10],
  hoist: ['重物上升高度', 'cm', position(), 1500, 10, 0, 100, 2],
  rebound: ['球心相对接触高度', 'mm', position(), 688, 4, 384, 1000, 2],
  incline: ['沿斜面位移', 'mm', position(), 500, 20, 0, 1000, 2],
  compliance: ['压入量', 'mm', position(), 190, 2, 100, 1000, 3],
  tipping: ['倾角', 'rad', position(), 600, 10],
  impact: ['左车速度', 'm/s', velocity(), 640, 0.5, 590, 1, 4],
  'hard-stop': ['曲柄角度', 'rad', position(), 296, 1, 220, 1, 4],
  suspension: ['车身位移', 'mm', position(1), 640, 20, 0, 1000, 2],
  'range-array': ['中间射线 d3', 'm', sensor(3), 0],
};
const mj = await loadMuJoCo();
function sample(id, alt, read, ms, start, factor, digits, count) {
  const m = mj.MjModel.from_xml_string(makeLiveModel(id, 'bloom', alt));
  const d = new mj.MjData(m);
  try {
    mj.mj_resetDataKeyframe(m, d, 0);
    mj.mj_forward(m, d);
    const series = [];
    const stride = ms / (m.opt.timestep * 1000);
    assert(Math.abs(stride - Math.round(stride)) < 1e-7, id + ' step mismatch');
    const first = Math.round(start / (m.opt.timestep * 1000));
    for (let n = 0; n <= count; n++) {
      for (let i = 0; i < (n ? Math.round(stride) : first); i++)
        mj.mj_step(m, d);
      mj.mj_forward(m, d);
      const sample = Math.round(read(d) * factor * 10 ** digits);
      // The JSON and CSV formats both represent a rounded zero as 0.
      series.push(sample === 0 ? 0 : sample);
    }
    assert(series.every(Number.isSafeInteger), id);
    return series;
  } finally {
    d.delete();
    m.delete();
  }
}
assert.deepEqual(Object.keys(signals).sort(), Object.keys(lessons).sort());
const traces = {};
for (const [
  id,
  [
    label,
    unit,
    source,
    pick,
    ms = 20,
    start = 0,
    factor = 1,
    digits = 3,
    count = 160,
  ],
] of Object.entries(signals)) {
  const curves = [false, true].map((alt) =>
    sample(id, alt, source, ms, start, factor, digits, count),
  );
  const cursor = (pick - start) / ms;
  assert(Number.isInteger(cursor) && cursor >= 0 && cursor <= count, id);
  assert.notDeepEqual(curves[0], curves[1], id);
  assert.notEqual(
    curves[0][cursor],
    curves[1][cursor],
    id + ' choose a clearer sample',
  );
  traces[id] = { label, unit, ms, start, digits, cursor, curves };
}
const file = new URL('../src/data/curves.json', import.meta.url);
if (process.argv.includes('--write'))
  writeFileSync(file, JSON.stringify(traces) + '\n');
else
  assert.deepEqual(
    JSON.parse(readFileSync(file, 'utf8')),
    traces,
    'Refresh samples using node scripts/live-curves.mjs --write',
  );
console.log(
  'PASS: ' + Object.keys(signals).length + ' pairs of measured curves.',
);
