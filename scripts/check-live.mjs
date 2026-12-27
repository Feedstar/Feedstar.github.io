// This is a build-time test. The static site ships XML only, never this engine.
import assert from 'node:assert/strict';
import loadMuJoCo from '@mujoco/mujoco';
import { paths, makeLiveModel } from '../src/lib/live-models.mjs';
import lessons from '../src/data/live.json' with { type: 'json' };
import works from '../src/data/works.json' with { type: 'json' };
import poses from '../src/data/poses.json' with { type: 'json' };

const mj = await loadMuJoCo();
const expected = {
  pendulum: [(s) => s.min[0], -0.85, -0.564],
  actuator: [(s) => s.max[0], 0.969, 0.601],
  contact: [(s) => s.q[0], 1.697, 0.339],
  'arm-model': [(s) => s.q[0], -0.55, 0],
  'arm-control': [(s) => s.max[1], 0.953, 0.902],
  'arm-sensors': [(s) => s.q[1], 0.2, 0.23],
  'arm-contact': [(s) => s.q[8], 0.59, 0.115],
  'inverse-kinematics': [(s) => s.q[0], 0.215, -0.359],
  linkage: [(s) => s.q[2], 0.55, 0],
  tendon: [(s) => s.min[1], -0.151, -0.128],
  scanner: [(s) => s.sensors[0], 0.56, 1.34],
  spring: [(s) => s.q[0], 0.35022, 0.32141],
  coupling: [(s) => s.q[1], -0.157774, -0.004409],
  'double-pendulum': [(s) => s.sensors[6], 0.930257, 0.604931],
  inertia: [(s) => s.sensors[1], 8.53746, 2.625358],
  gyro: [(s) => s.sensors[2], 0.446183, 0.561037],
  cartpole: [(s) => s.min[0], -0.332129, -0.156131],
  'torque-limit': [(s) => s.max[0], 0.80191, 1.531086],
  gearing: [(s) => s.q[1], -3.141584, -2.094388],
  differential: [(s) => s.q[1], 0, 0.546439],
  'reaction-wheel': [(s) => s.sensors[1], -0.762712, -2.093023],
  hoist: [(s) => s.q[0], 0.524559, 0.272354],
  rebound: [(s) => s.bounce, 0.270273, 0.004859],
  incline: [(s) => s.q[0], 1.119016, 0.000106],
  compliance: [(s) => s.max[0], 0.006665, 0.02802],
  tipping: [(s) => s.q[0], -0.000108, 1.570913],
  impact: [(s) => s.sensors[1], 0.102041, -0.096939],
  'hard-stop': [(s) => s.max[0], 1.218459, 1.316469],
  suspension: [(s) => s.max[1], 0.099144, 0.032965],
  'range-array': [(s) => s.sensors[3], 0.560406, 1.238233],
};
const routeSet = new Set();
const canonical = new Map();
const skies = new Map();
assert.deepEqual(Object.keys(lessons).sort(), Object.keys(expected).sort());
assert.equal(paths.length, works.length * Object.keys(lessons).length * 2);
for (const {
  params: { world, variant },
  props: { id, alt },
} of paths) {
  const scene = world + '/' + variant;
  assert(works.some((w) => w.id === world));
  assert.equal(variant, id + (alt ? '-b' : '-a'));
  assert(!routeSet.has(scene), scene);
  routeSet.add(scene);
  const lesson = lessons[id];
  assert(lesson.action && lesson.tip && lesson.names.every(Boolean));
  assert.equal(new Set(lesson.names).size, 2);
  const xml = makeLiveModel(id, world, alt);
  assert.doesNotMatch(xml, /<include\b|\bfile\s*=|NaN|undefined|Infinity/);
  assert.match(xml, /<key name="start" /);
  if (!skies.has(variant)) skies.set(variant, new Set());
  skies.get(variant).add(xml.match(/<texture type="skybox"[^>]+/)[0]);
  assert(Buffer.byteLength(xml) < 16384, scene + ' larger than 16 KiB');
  const model = mj.MjModel.from_xml_string(xml);
  const data = new mj.MjData(model);
  try {
    assert.equal(model.nkey, 1, scene);
    // Remove only the measurement guides and trim. Assert that adding them
    // cannot change mass, inertia, collision types or sensor definitions.
    let stripped;
    const bare = mj.MjModel.from_xml_string(
      xml.replace(/<site group="2"[^>]*\/>/g, ''),
    );
    try {
      assert(bare.nsite < model.nsite, scene);
      // Let an independently compiled, undecorated scene run to the same time.
      const probe = new mj.MjData(bare);
      try {
        mj.mj_resetDataKeyframe(bare, probe, 0);
        mj.mj_forward(bare, probe);
        for (let i = 0; i < Math.round(3.2 / bare.opt.timestep); i++)
          mj.mj_step(bare, probe);
        mj.mj_forward(bare, probe);
        stripped = [...probe.qpos, ...probe.qvel, ...probe.sensordata];
      } finally {
        probe.delete();
      }
      for (const name of [
        'body_mass',
        'body_inertia',
        'geom_contype',
        'geom_conaffinity',
        'geom_friction',
        'sensor_type',
      ]) {
        assert.deepEqual(
          Array.from(model[name]),
          Array.from(bare[name]),
          scene + ' ' + name,
        );
      }
    } finally {
      bare.delete();
    }

    mj.mj_resetDataKeyframe(model, data, 0);
    mj.mj_forward(model, data);
    const start = [...data.qpos, ...data.qvel, ...data.ctrl, ...data.mocap_pos];
    const max = [...data.qpos],
      min = [...data.qpos];
    const steps = Math.round(3.2 / model.opt.timestep);
    let transient,
      bounce = 0,
      hasHit = false;
    for (let i = 0; i < steps; i++) {
      mj.mj_step(model, data);
      const q = data.qpos;
      if (id === 'rebound') {
        if (q[0] < 0) hasHit = true;
        if (hasHit) bounce = Math.max(bounce, q[0]);
      }
      if (id === 'impact')
        assert(
          Math.abs(data.qvel[0] + (alt ? 3 : 1) * data.qvel[1] - 0.5) < 1e-8,
          scene + ' momentum',
        );
      if (id === 'reaction-wheel')
        assert(
          Math.abs(
            0.045 * data.qvel[0] +
              (alt ? 0.0324 : 0.0081) * (data.qvel[0] + data.qvel[1]),
          ) < 1e-8,
          scene + ' angular momentum',
        );
      for (let j = 0; j < q.length; j++) {
        max[j] = Math.max(max[j], q[j]);
        min[j] = Math.min(min[j], q[j]);
      }
      if (i === Math.round(steps / 16)) transient = [...q, ...data.qvel];
    }
    mj.mj_forward(model, data);
    const q = [...data.qpos],
      sensors = [...data.sensordata];
    const signature = [
      ...start,
      ...transient,
      ...q,
      ...data.qvel,
      ...sensors,
      ...min,
      ...max,
    ];
    assert(signature.every(Number.isFinite), scene);
    if (canonical.has(variant))
      assert.deepEqual(
        signature,
        canonical.get(variant),
        scene + ' physics changed with theme',
      );
    else canonical.set(variant, signature);
    const [measure, a, b] = expected[id];
    assert.deepEqual(
      [...q, ...data.qvel, ...sensors],
      stripped,
      scene + ' trim affected dynamics',
    );
    const value = measure({ q, sensors, min, max, bounce });
    if (id === 'spring')
      assert(Math.abs(q[0] - 0.36 * Math.cos((alt ? 8 : 4) * 3.2)) < 1e-7);
    if (id === 'gearing')
      assert(Math.abs(q[0] + (alt ? 3 : 2) * q[1]) < 0.00002);
    if (id === 'hoist') assert(Math.abs(q[1] - (alt ? 2 : 1) * q[0]) < 0.001);
    if (id === 'double-pendulum') assert.equal(sensors.length, 7);
    if (id === 'range-array')
      assert(sensors.slice(0, 7).every((x) => x > 0 && x < 2));
    if (id === 'compliance')
      assert(Math.abs(q[0] - (alt ? 0.004598 : 0.000327)) < 0.000005);
    assert(
      Math.abs(value - (alt ? b : a)) < 0.001,
      scene + ' produced ' + value,
    );
    if (id === 'inverse-kinematics') {
      const goal = poses.ik[Number(alt)].target;
      const offset = goal.map((v, i) => v - sensors[2 + i]);
      assert(Math.hypot(...offset) < 0.0002, scene + ' tool position error');
    }
    if (id === 'arm-sensors')
      assert(
        Math.abs(sensors[4] - (alt ? 0.633 : 0.652)) < 0.001,
        scene + ' height',
      );
    if (id === 'arm-contact') {
      assert(Math.abs(start[8] - 0.115) < 0.001);
      assert.equal(model.nu, 6);
    }
    if (id === 'arm-control') assert(Math.abs(q[2] - 1.4) < 0.001, scene);
    if (id === 'actuator') assert(Math.abs(q[0] - 0.6) < 0.01, scene);
  } finally {
    data.delete();
    model.delete();
  }
}
for (const [variant, set] of skies)
  assert.equal(set.size, works.length, variant);
console.log(
  'PASS: ' +
    routeSet.size +
    ' standalone Live scenes. Initial states, transient response and final readings agree across all three editions.',
);
