import { capture } from '../frame-surface.mjs';
const modules = {
  workshop: () => import('./workshop.mjs'),
  prisms: () => import('./prisms.mjs'),
  pages: () => import('./pages.mjs'),
};
export function start(layer, send) {
  let gl, scene, take;
  const fail = () => send(null);
  async function submit(data) {
    try {
      if (!scene) {
        const { kind, world, paper, force } = data;
        take = capture(data.pixels);
        gl = layer.getContext('webgl2', {
          alpha: true,
          antialias: true,
          depth: true,
          premultipliedAlpha: true,
          preserveDrawingBuffer: false,
          powerPreference: 'low-power',
          failIfMajorPerformanceCaveat: !force,
        });
        if (!gl) throw Error('No local GPU');
        layer.addEventListener('webglcontextlost', fail);
        const { create } = await modules[kind]();
        scene = await create(gl, world, paper);
      }
      if (gl.isContextLost()) return fail();
      if (layer.width !== data.width) {
        layer.width = data.width;
        layer.height = (data.width * 9) / 16;
      }
      scene.draw(...data.frame);
      if (gl.isContextLost()) return fail();
      send({ image: take(layer) });
    } catch {
      fail();
    }
  }
  return {
    submit,
    close() {
      scene?.close?.();
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
