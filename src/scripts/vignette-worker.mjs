import { start } from '../lib/vignettes/player.mjs';
const player = start(new OffscreenCanvas(1, 1), (data) => {
  const image = data?.image;
  postMessage(data, image ? [image.data?.buffer ?? image] : []);
});
self.onmessage = ({ data }) => player.submit(data);
