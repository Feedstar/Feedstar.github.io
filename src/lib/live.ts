import type { ExperimentId } from './experiment-catalog';
import works from '../data/works.json';
import lessons from '../data/live.json';

function exampleFor(id: ExperimentId) {
  if (id.startsWith('arm-')) return '/examples/arm-lab.zip';
  if (['pendulum', 'contact', 'actuator'].includes(id))
    return '/examples/run.py';
  if (['inverse-kinematics', 'linkage', 'tendon', 'scanner'].includes(id))
    return '/examples/studies/' + id + '.zip';
  return '/examples/measure.py';
}

// Production is always the official public viewer. A URL points to a single
// static MJCF file, so the same model works in the iframe and in a new tab.
export function liveModel(id: ExperimentId, site: URL, studio?: string) {
  const { names, action, tip } = lessons[id];
  const bundle = exampleFor(id);
  const scenes = works.flatMap((w) =>
    names.map((name, index) => {
      const variant = index ? 'b' : 'a';
      const path = '/live/' + w.id + '/' + id + '-' + variant + '.xml';
      const viewer = new URL(studio || 'https://live.mujoco.org/');
      viewer.searchParams.set('model', new URL(path, site).href);
      viewer.searchParams.set('keyframe', 'start');
      return { name, path, variant, world: w.id, href: viewer.href };
    }),
  );
  return { scenes, bundle, action, tip, names };
}
