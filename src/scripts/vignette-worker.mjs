const modules = {
  workshop: () => import('../lib/vignettes/workshop.mjs'),
  prisms: () => import('../lib/vignettes/prisms.mjs'),
  pages: () => import('../lib/vignettes/pages.mjs'),
};
let layer, gl, scene;
const fail = () => postMessage(null);
onmessage = async ({ data }) => {
  try {
    if (!scene) {
      const { kind, world, paper, force } = data;
      layer = new OffscreenCanvas(1, 1);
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
    const bitmap = layer.transferToImageBitmap();
    postMessage(bitmap, [bitmap]);
  } catch {
    fail();
  }
};
