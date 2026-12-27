// Server-side MJCF authoring. All motion in the website's laboratory is run by
// MuJoCo Live. No engine, raw model set or solver code is sent with the page.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hasStudio, makeStudio } from './studios.mjs';
import { instrumentDetails } from './live-details.mjs';
import poses from '../data/poses.json' with { type: 'json' };
import lessons from '../data/live.json' with { type: 'json' };

const themes = {
  bloom: {
    sky: '.12 .22 .26',
    low: '.036 .057 .08',
    floor: '.15 .21 .24',
    edge: '.24 .34 .37',
    paint: '.29 .76 .69',
    rim: '.45 .49 .71',
    metal: '.86 .89 .87',
  },
  resonance: {
    sky: '.14 .16 .35',
    low: '.04 .045 .105',
    floor: '.14 .155 .25',
    edge: '.26 .31 .5',
    paint: '.38 .51 .98',
    rim: '.4 .5 .85',
    metal: '.83 .86 .97',
  },
  eclipse: {
    sky: '.26 .16 .13',
    low: '.069 .046 .043',
    floor: '.225 .174 .15',
    edge: '.35 .26 .19',
    paint: '.89 .44 .17',
    rim: '.77 .4 .21',
    metal: '.95 .86 .73',
  },
};
const variantKey = (id, alt) => id + (alt ? '-b' : '-a');
export const paths = Object.keys(themes).flatMap((world) =>
  Object.keys(lessons).flatMap((id) =>
    [false, true].map((alt) => ({
      params: { world, variant: variantKey(id, alt) },
      props: { id, alt },
    })),
  ),
);
const baseModels = new Map();
function source(id) {
  if (!baseModels.has(id))
    baseModels.set(
      id,
      readFileSync(
        join(process.cwd(), 'public', 'examples', id + '.xml'),
        'utf8',
      ).replaceAll('\r\n', '\n'),
    );
  return baseModels.get(id);
}
export function modelSource(id) {
  if (id.startsWith('arm-') || id === 'inverse-kinematics') return 'arm';
  return ['scanner', 'linkage', 'tendon'].includes(id) ? 'studies/' + id : id;
}
const home = [0, 0.48, 0.7, Math.PI - 1.18, 0, 0];
const inspect = [-0.55, 0.2, 1, Math.PI - 1.2, 0, 0];
const grasp = [0, 0.9, 1.4, Math.PI - 2.3, 0, 0];
const cube = [0.58176, 0, 0.115, 1, 0, 0, 0];
function marker(xyz, r = 0.026) {
  return (
    '<site name="goal" size="' +
    r +
    '" pos="' +
    xyz.join(' ') +
    '" rgba="1 .72 .26 .85"/>'
  );
}
function startKey(values) {
  return (
    '<key name="start" ' +
    Object.entries(values)
      .map(([k, list]) => k + '="' + list.join(' ') + '"')
      .join(' ') +
    '/>'
  );
}
export function makeLiveModel(id, world, alt) {
  const palette = themes[world];
  if (!palette || !Object.hasOwn(lessons, id))
    throw new Error('Unknown Live scene');
  if (hasStudio(id)) return makeStudio(id, world, alt, palette);
  const src = modelSource(id);
  let scene = source(src);
  function set(find, replacement) {
    const next = scene.replace(find, replacement);
    if (next === scene) throw new Error(id + ' missing field ' + find);
    scene = next;
  }
  // Colours and optics never affect collision, inertia or controller parameters.
  set(
    /<mujoco model="[^"]+">/,
    '<mujoco model="Feedstar / ' +
      id +
      ' / ' +
      (alt ? 'B' : 'A') +
      ' / ' +
      world +
      '">',
  );
  set(
    /(<texture type="skybox"[^>]*?rgb1=")[^"]+" rgb2="[^"]+"/,
    '$1' + palette.sky + '" rgb2="' + palette.low + '"',
  );
  set(
    /(<texture type="2d"[^>]*?rgb1=")[^"]+" rgb2="[^"]+" markrgb="[^"]+"/,
    '$1' +
      palette.floor +
      '" rgb2="' +
      palette.floor +
      '" markrgb="' +
      palette.edge +
      '"',
  );
  set('diffuse=".3 .46 .61"', 'diffuse="' + palette.rim + '"');
  scene = scene
    .replaceAll('0.4 0.68 0.63 1', palette.paint + ' 1')
    .replaceAll('0.82 0.84 0.82 1', palette.metal + ' 1')
    .replaceAll('0.8 0.84 0.81 1', palette.metal + ' 1')
    .replaceAll('.3 .38 .29 1', palette.paint + ' 1')
    .replaceAll('.38 .45 .35 1', palette.paint + ' 1')
    .replaceAll('.65 .73 .56 1', palette.paint + ' 1');
  const decorate = (xml) =>
    set('  </worldbody>', '    ' + xml + '\n  </worldbody>');
  let state;
  if (id === 'pendulum') {
    set('damping="0.12"', 'damping="' + (alt ? 0.8 : 0) + '"');
    state = { qpos: [0.85] };
  } else if (id === 'actuator') {
    if (!alt) set('kp="30" kv="6"', 'kp="30" kv="1"');
    decorate(
      marker([0.9 * Math.sin(0.6), 0, 0.3 + 0.9 * Math.cos(0.6)], 0.045),
    );
    state = { qpos: [0], ctrl: [0.6] };
  } else if (id === 'contact') {
    set('friction="0.25 ', 'friction="' + (alt ? 0.6 : 0.12) + ' ');
    set(
      'center="-.5 0 .13" extent="1.59"',
      'center="-.15 0 .13" extent="2.34"',
    );
    decorate(
      Array.from(
        { length: 9 },
        (_, i) =>
          '<site type="box" size=".009 .068 .003" pos="' +
          (-1 + i * 0.25) +
          ' -.245 .003" rgba="' +
          palette.paint +
          ' 1"/>',
      ).join('\n    '),
    );
    state = { qpos: [0, 0.002], qvel: [2, 0] };
  } else if (src === 'arm') {
    // Both the top of the arm and the workbench fit once the home pose is set.
    set(
      'center="0.23 0 0.58" extent="1.56"',
      'center=".26 0 .415" extent="1.12"',
    );
    state = { qpos: [...home, ...cube], ctrl: inspect };
    if (id === 'arm-model') state.ctrl = alt ? grasp : inspect;
    if (id === 'arm-control') {
      state.ctrl = grasp;
      if (!alt) set('kp="120" kv="14"', 'kp="120" kv="4"');
    }
    if (id === 'arm-sensors' && alt) set(/gravcomp="1"/g, 'gravcomp="0"');
    if (id === 'arm-contact') {
      state = poses.grasp[Number(alt)];
      if (alt) set(/friction="0.8 /g, 'friction="0 ');
    }
    if (id === 'inverse-kinematics') {
      const goal = poses.ik[Number(alt)];
      state.ctrl = goal.ctrl;
      decorate(marker(goal.target));
      set('kp="120" kv="14"', 'kp="180" kv="20"');
    }
  } else if (id === 'linkage') {
    if (alt) set('<connect name="loop"', '<connect name="loop" active="false"');
    state = { qpos: [0, 0, 0], ctrl: [0.55] };
  } else if (id === 'tendon') {
    set(
      'stiffness="120" damping="2"',
      'stiffness="120" damping="' + (alt ? 5 : 0.2) + '"',
    );
    state = { qpos: [0, 0], ctrl: [-0.1] };
  } else if (id === 'scanner') {
    if (alt)
      set('mocap="true" pos="0.8 0 0.2"', 'mocap="true" pos="0.8 0.5 0.2"');
    state = { qpos: [-0.65], ctrl: [0], mpos: [0.8, alt ? 0.5 : 0, 0.2] };
  }
  set(
    /<keyframe>[\s\S]*?<\/keyframe>/,
    '<keyframe>' + startKey(state) + '</keyframe>',
  );
  return instrumentDetails(scene, id, palette);
}
