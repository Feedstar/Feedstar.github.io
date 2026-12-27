// A still frame is the zero-GPU default. A visible archive can replace it
// with complete rendered frames, never a partially cleared WebGL surface.
import { needsPixels, surface } from '../lib/frame-surface.mjs';
import { initial } from '../lib/vignettes/frames.mjs';
import { localChannel, supportsWorker } from '../lib/art-channel.mjs';
const names = ['bloom', 'resonance', 'eclipse'];
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const prefs = document.documentElement.dataset;
function setup(stage) {
  const img = stage.querySelector('img'),
    canvas = stage.querySelector('canvas');
  const play = stage.querySelector('.stage-play');
  const kind = stage.dataset.illustration;
  const pixels = needsPixels();
  let local = !supportsWorker();
  let visible = false,
    manual = false,
    hold = false,
    world = 0,
    paper = 0,
    time = 0,
    x = 0,
    y = 0,
    tx = 0,
    ty = 0,
    boost = 0;
  let thread,
    front,
    raf = 0,
    trim,
    timeout,
    prev = 0,
    deadline = 0,
    busy = false,
    failed = false,
    last = 0;
  let limit = 1,
    cap = 60,
    frames = 0,
    slow = 0,
    width = 0;
  const cheap = () => motion.matches || prefs.lite === 'true';
  let pause = cheap();
  function display() {
    stage.dataset.paused = String(pause);
    stage.closest('.archive').dataset.paused = String(pause);
    const message = pause ? '播放本页动画' : '暂停本页动画';
    play.title = message;
    play.setAttribute('aria-label', message);
    stage.toggleAttribute('data-poster', failed);
  }
  function dispose() {
    cancelAnimationFrame(raf);
    clearTimeout(timeout);
    thread?.terminate();
    thread = null;
    busy = false;
    raf = prev = 0;
    hold = false;
  }
  function fail() {
    dispose();
    if (!local) {
      local = true;
      reset();
      return;
    }
    failed = true;
    stage.classList.remove('drawing');
    display();
  }
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, pixels ? 1.5 : 1.75);
    width =
      16 *
      Math.round(
        Math.max(
          352,
          Math.min(pixels ? 672 : 1104, stage.clientWidth * dpr) * limit,
        ) / 16,
      );
  }
  function observe() {
    clearTimeout(trim);
    prev = 0;
    const suspended =
      !visible ||
      document.hidden ||
      Boolean(document.querySelector('dialog[open],.site-header.prefs-open'));
    stage.toggleAttribute('data-suspended', suspended);
    if (suspended || pause || failed) {
      cancelAnimationFrame(raf);
      raf = 0;
      hold = false;
      trim = setTimeout(dispose, 5000);
    } else if (!raf) raf = requestAnimationFrame(render);
  }
  function spawn() {
    front ??= surface(canvas, pixels);
    thread = local
      ? localChannel(() => import('../lib/vignettes/player.mjs'))
      : new Worker(new URL('./vignette-worker.mjs', import.meta.url), {
          type: 'module',
        });
    thread.onerror = (e) => {
      e.preventDefault();
      fail();
    };
    thread.onmessageerror = fail;
    thread.onmessage = ({ data }) => {
      clearTimeout(timeout);
      if (!data) return fail();
      busy = false;
      const { image } = data;
      if (!image) return;
      try {
        if (pause || stage.hasAttribute('data-suspended')) return;
        front(image);
        if (!stage.classList.contains('drawing'))
          stage.classList.add('drawing');
        if (
          prev > 0 &&
          frames++ > 1 &&
          performance.now() - last > (cap > 30 ? 24 : 46)
        )
          slow++;
        if (frames >= 32) {
          if (slow > 11) {
            if (limit > 0.69) {
              limit *= 0.78;
              resize();
            } else if (cap > 30) cap = 30;
            else if (!manual && slow > 25) {
              pause = true;
              display();
              observe();
            }
          }
          slow = frames = 0;
        }
      } catch {
        fail();
      } finally {
        image.close?.();
      }
    };
  }
  function render(now) {
    raf = 0;
    if (pause || failed || stage.hasAttribute('data-suspended')) return;
    if (!thread) {
      try {
        spawn();
      } catch {
        fail();
      }
      if (!thread) return;
    }
    const step = 1000 / cap;
    if (!busy && (!prev || now + 0.8 >= deadline)) {
      deadline = (prev && now - deadline < step ? deadline : now) + step;
      const dt = prev ? Math.min(0.085, (now - prev) * 0.001) : 0;
      prev = now;
      const k = 1 - Math.exp(-dt * (hold ? 23 : 11));
      x += (tx - x) * k;
      y += (ty - y) * k;
      boost += ((hold ? 1 : 0) - boost) * k;
      time += dt * (1 + boost * 2.15);
      busy = true;
      last = performance.now();
      timeout = setTimeout(fail, 12000);
      thread.postMessage({
        kind,
        pixels,
        world,
        paper,
        width,
        force: manual || prefs.quality === 'full',
        frame: [time, x, y, boost],
      });
    }
    raf = requestAnimationFrame(render);
  }
  function reset() {
    dispose();
    stage.classList.remove('drawing');
    failed = false;
    manual = !pause && cheap();
    boost = x = y = tx = ty = 0;
    limit = cheap() ? 0.69 : local ? 0.84 : 1;
    cap = local || cheap() ? 30 : 60;
    frames = slow = 0;
    world = Math.max(0, names.indexOf(prefs.world));
    paper = Number(prefs.theme === 'paper');
    time = initial[kind][world];
    img.alt = stage.dataset[names[world]];
    const file =
      '/art/stages/' +
      kind +
      '-' +
      names[world] +
      (paper ? '-paper' : '') +
      '.webp';
    if (img.getAttribute('src') !== file) img.src = file;
    display();
    resize();
    observe();
  }
  play.addEventListener('click', () => {
    pause = !pause;
    manual = !pause;
    display();
    observe();
  });
  const pointer = (e) => {
    if (pause || !visible || failed) return;
    const b = canvas.getBoundingClientRect();
    tx = Math.max(-1, Math.min(1, (2 * (e.clientX - b.left)) / b.width - 1));
    ty = Math.max(-1, Math.min(1, (2 * (e.clientY - b.top)) / b.height - 1));
  };
  canvas.addEventListener('pointermove', pointer);
  canvas.addEventListener('pointerdown', (e) => {
    if (!pause && !failed && e.isPrimary && e.button === 0) {
      canvas.setPointerCapture(e.pointerId);
      pointer(e);
      hold = true;
    }
  });
  for (const type of [
    'pointerleave',
    'pointercancel',
    'pointerup',
    'lostpointercapture',
  ])
    canvas.addEventListener(type, () => {
      hold = false;
      tx = ty = 0;
    });
  canvas.addEventListener('contextmenu', (e) => {
    if (!pause) e.preventDefault();
  });
  window.addEventListener('blur', () => {
    tx = ty = 0;
    hold = false;
  });
  motion.addEventListener('change', () => {
    pause = cheap();
    reset();
  });
  window.addEventListener('feedstar:change', ({ detail }) => {
    if (detail.key === 'quality') pause = cheap();
    reset();
  });
  document.addEventListener('visibilitychange', observe);
  window.addEventListener('pagehide', dispose);
  window.addEventListener('pageshow', observe);
  new MutationObserver(observe).observe(document.body, {
    attributes: true,
    attributeFilter: ['class'],
  });
  for (const dialog of document.querySelectorAll('dialog,.site-header'))
    new MutationObserver(observe).observe(dialog, {
      attributes: true,
      attributeFilter: ['open', 'class'],
    });
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stage);
  else window.addEventListener('resize', resize);
  reset();
  if ('IntersectionObserver' in window)
    new IntersectionObserver((records) => {
      visible = records.at(-1).isIntersecting;
      observe();
    }).observe(stage);
  else {
    visible = true;
    observe();
  }
}
document.querySelectorAll('.vignette').forEach(setup);
