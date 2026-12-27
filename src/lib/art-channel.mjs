// Older WebKit can render WebGL 2 on a detached HTML canvas but lacks a
// worker canvas. Share geometry, shaders and lifetime rules in both paths.
export function supportsWorker() {
  return Boolean(
    window.Worker &&
    window.OffscreenCanvas &&
    OffscreenCanvas.prototype.transferToImageBitmap,
  );
}

export function localChannel(load) {
  let player,
    done = false;
  const ready = load().then(({ start }) => {
    if (done) return;
    const layer = document.createElement('canvas');
    layer.width = layer.height = 1;
    player = start(layer, (data) => {
      if (!done) channel.onmessage({ data });
    });
  });
  const channel = {
    async postMessage(data) {
      try {
        await ready;
        if (done) {
          data.image?.close?.();
          return;
        }
        await player.submit(data);
      } catch {
        if (!done) channel.onmessageerror();
      }
    },
    terminate() {
      done = true;
      player?.close();
      player = null;
    },
  };
  return channel;
}
