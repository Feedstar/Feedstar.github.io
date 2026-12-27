// Build-time only. Live reads complete MJCF keyframes and integrates the motion itself.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import loadMuJoCo from '@mujoco/mujoco';
import {
  armJoints,
  armDefaults,
  armPoses,
  resetArm,
  applyArmControls,
} from './physics/arm-runtime.mjs';
import { createStudy } from './physics/study-runtime.mjs';
const mj = await loadMuJoCo();
const source = readFileSync(
  new URL('../public/examples/arm.xml', import.meta.url),
  'utf8',
);
const model = mj.MjModel.from_xml_string(source);
const data = new mj.MjData(model);
const joints = armJoints(mj, model);
const precise = (values) => Array.from(values, (v) => +v.toFixed(12));
function grasp(friction) {
  const settings = { ...armDefaults, friction };
  resetArm(mj, model, data, joints, settings);
  applyArmControls(model, data, joints, armPoses.grasp, 0, settings);
  for (let i = 0; i < Math.round(4 / model.opt.timestep); i++)
    mj.mj_step(model, data);
  applyArmControls(model, data, joints, armPoses.grasp, 1, settings);
  for (let i = 0; i < Math.round(2 / model.opt.timestep); i++)
    mj.mj_step(model, data);
  mj.mj_forward(model, data);
  applyArmControls(model, data, joints, armPoses.home, 1, settings);
  return {
    qpos: precise(data.qpos),
    qvel: precise(data.qvel),
    ctrl: precise(data.ctrl),
  };
}
// A compact, lossless record of both 50 Hz samples after display quantization.
// Store both ends of each stationary interval so interpolation never anticipates motion.
function record(friction) {
  const settings = { ...armDefaults, friction };
  resetArm(mj, model, data, joints, settings);
  const rows = [];
  for (let ms = 0; ms <= 10000; ms += 20) {
    const row = [
      ms,
      ...data.qpos.slice(1, 6).map((v) => Math.round(v * 1e5)),
      ...data.qpos.slice(6, 9).map((v) => Math.round(v * 1e4)),
      Math.round((data.sensordata[9] + data.sensordata[10]) * 1e3),
    ];
    if (
      rows.length > 1 &&
      row.every((v, i) => !i || (rows.at(-1)[i] === v && rows.at(-2)[i] === v))
    )
      rows.pop();
    rows.push(row);
    if (ms === 10000) break;
    if (ms === 0 || ms === 4000 || ms === 6000)
      applyArmControls(
        model,
        data,
        joints,
        ms >= 6000 ? armPoses.home : armPoses.grasp,
        ms >= 4000 ? 1 : 0,
        settings,
      );
    for (let i = 0; i < Math.round(0.02 / model.opt.timestep); i++)
      mj.mj_step(model, data);
    mj.mj_forward(model, data);
  }
  return rows;
}
function solve(x, y, z) {
  const s = createStudy(mj, 'inverse-kinematics', source);
  try {
    s.update({ x, y, z }, true);
    for (let i = 0; i < 1500; i++) s.step();
    const result = s.observe();
    assert(
      result.values[0] < 0.2,
      'Each target must be reachable within 0.2mm',
    );
    return { target: [x, y, z], ctrl: [...precise(result.solved), 0, 0] };
  } finally {
    s.dispose();
  }
}
const poses = {
  grasp: [grasp(0.8), grasp(0)],
  ik: [solve(0.55, 0.12, 0.5), solve(0.4, -0.15, 0.65)],
};
const recording = JSON.stringify([record(0.8), record(0)]);
const samples = new URL('../src/data/grip.json', import.meta.url);
if (process.argv.includes('--check'))
  assert.equal(
    JSON.stringify(JSON.parse(readFileSync(samples, 'utf8'))),
    recording,
    'Rebuild the journal recording with node scripts/live-seeds.mjs',
  );
else writeFileSync(samples, recording + '\n');
data.delete();
model.delete();
const url = new URL('../src/data/poses.json', import.meta.url);
const result = JSON.stringify(poses, null, 2) + '\n';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(readFileSync(url, 'utf8')), poses);
else writeFileSync(url, result);
console.log(
  'Verified both journal recordings and the contact and inverse-kinematics starting states for Live.',
);
