import { capture } from '../frame-surface.mjs';
import { createStage } from './stage.mjs';

const systems = {
  lab: () => import('./lab.mjs'),
  part: () => import('./part.mjs'),
  journal: () => import('./journal.mjs'),
  docs: () => import('./docs.mjs'),
};
export function start(layer, send) {
  let gl, stage, take;
  const studios = new Map();
  const objects = new Map();
  const failed = () => send({ type: 'lost' });

  function compose(settings) {
    if (!studios.has(settings.kind))
      studios.set(
        settings.kind,
        systems[settings.kind]().then((module) => module.make(stage)),
      );
    return studios.get(settings.kind);
  }
  async function add(data) {
    const record = {};
    objects.set(data.key, record);
    try {
      const mount = await compose(data);
      if (objects.get(data.key) !== record) return;
      const item = await mount(data);
      if (objects.get(data.key) !== record) return item?.close();
      if (!item) return;
      record.item = item;
      send({ type: 'loaded', key: data.key, ticket: data.ticket });
    } finally {
      data.image?.close?.();
    }
  }
  function paint({ items, width: w, height: h, columns, paper, revision }) {
    if (gl.isContextLost()) return failed();
    stage.frame(w * columns, h * Math.ceil(items.length / columns));
    const tiles = [];
    for (let n = 0; n < items.length; n++) {
      const data = items[n];
      const item = objects.get(data.key)?.item;
      if (!item) continue;
      const x = (n % columns) * w,
        y = Math.floor(n / columns) * h;
      stage.tile(x, y, w, h, data, paper);
      item.draw(data, paper);
      tiles.push({ key: data.key, x, y });
    }
    if (gl.isContextLost()) return failed();
    send({ image: take(gl.canvas), type: 'paint', revision, w, h, tiles });
  }
  async function submit(data) {
    try {
      if (data.type === 'init') {
        gl = layer.getContext('webgl2', {
          alpha: true,
          depth: true,
          antialias: true,
          premultipliedAlpha: true,
          preserveDrawingBuffer: false,
          powerPreference: 'low-power',
          failIfMajorPerformanceCaveat: !data.force,
        });
        if (!gl) return failed();
        layer.addEventListener('webglcontextlost', failed);
        stage = await createStage(gl, data.world);
        take = capture(data.pixels);
        send({ type: 'ready' });
      } else if (data.type === 'add') await add(data);
      else if (data.type === 'remove') {
        objects.get(data.key)?.item?.close();
        objects.delete(data.key);
      } else if (data.type === 'paint') paint(data);
    } catch {
      failed();
    }
  }
  return {
    submit,
    close() {
      for (const record of objects.values()) record.item?.close();
      objects.clear();
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
