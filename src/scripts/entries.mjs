import { needsPixels, surface } from '../lib/frame-surface.mjs';
import { clamp, noteBatch, noteTracks } from '../lib/archive/motion.mjs';
import { supportsWorker, localChannel } from '../lib/art-channel.mjs';
const prefs = document.documentElement.dataset;
let local = !supportsWorker() || !window.createImageBitmap;
const pixels = needsPixels();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const cards = new Map();
const visible = new Set();
const journal = document.querySelector('.archive-journal:not(.featured)');
const onRopes = () => journal?.dataset.layout === 'gallery';
const names = ['bloom', 'resonance', 'eclipse'];
let worker,
  ready = false,
  busy = false,
  failed = false,
  frame = 0,
  trim,
  watchdog,
  revision = 0;
let last = 0,
  deadline = 0,
  sent = 0,
  ratio = 1,
  slow = 0,
  total = 0,
  batch = Infinity,
  cap = 60,
  covered = false;
const playing = (c) => {
  if (c.link.hidden || c.section.dataset.paused !== 'false') return false;
  if (!c.section.hasAttribute('data-scene')) return true;
  const gallery = c.section.dataset.layout === 'gallery';
  return gallery
    ? c.kind === 'part' || c.kind === 'journal'
    : c.kind !== 'part';
};
const active = () => !failed && !covered && visible.size > 0;
const next = () => {
  if (!frame && !busy && active()) frame = requestAnimationFrame(update);
};

function dispose() {
  clearTimeout(watchdog);
  clearTimeout(trim);
  cancelAnimationFrame(frame);
  worker?.terminate();
  worker = null;
  revision++;
  ready = busy = false;
  frame = last = 0;
  for (const c of cards.values()) c.state = 'idle';
}
function fail() {
  dispose();
  if (!local) {
    local = true;
    reset();
    return;
  }
  failed = true;
  for (const c of cards.values()) c.slot.removeAttribute('data-drawn');
}
function reset() {
  dispose();
  for (const area of document.querySelectorAll('[data-auto-art]'))
    area.dataset.paused = String(prefs.lite === 'true' || reduced.matches);
  failed = false;
  for (const c of cards.values()) {
    c.slot.removeAttribute('data-drawn');
    unhover(c);
    c.power = c.x = c.y = c.age = c.slide = 0;
  }
  total = slow = 0;
  batch = Infinity;
  cap = local || prefs.lite === 'true' ? 30 : 60;
  ratio = prefs.lite === 'true' ? 0.72 : local ? 0.87 : 1;
  observe();
}
function spawn() {
  try {
    worker = local
      ? localChannel(() => import('../lib/exhibits/atlas.mjs'))
      : new Worker(new URL('./entry-worker.mjs', import.meta.url), {
          type: 'module',
        });
    worker.onerror = (e) => {
      e.preventDefault();
      fail();
    };
    worker.onmessageerror = fail;
    worker.onmessage = receive;
    worker.postMessage({
      type: 'init',
      world: Math.max(0, names.indexOf(prefs.world)),
      pixels,
      force: prefs.quality === 'full' || prefs.lite === 'true',
    });
    watchdog = setTimeout(fail, 15000);
  } catch {
    fail();
  }
}

async function mount(c) {
  if (
    c.state !== 'idle' ||
    !ready ||
    !playing(c) ||
    !visible.has(c) ||
    (c.kind !== 'part' && (!c.img.naturalWidth || !c.img.complete))
  )
    return;
  const target = worker;
  c.state = 'pending';
  c.source = c.img.currentSrc;
  const ticket = ++c.ticket;
  try {
    const image =
      c.kind === 'part' ? null : local ? c.img : await createImageBitmap(c.img);
    if (target !== worker || ticket !== c.ticket || c.state !== 'pending') {
      image?.close?.();
      return;
    }
    target.postMessage(
      {
        type: 'add',
        key: c.key,
        ticket,
        kind: c.kind,
        id: c.id,
        index: c.index,
        label: c.slot.dataset.print,
        trace: c.slot.dataset.trace,
        image,
      },
      image ? [image] : [],
    );
  } catch {
    if (target === worker && ticket === c.ticket) {
      if (!local) fail();
      else c.state = 'unavailable';
    }
  }
}
function release(c) {
  c.ticket++;
  c.state = 'idle';
  worker?.postMessage({ type: 'remove', key: c.key });
  c.slot.removeAttribute('data-drawn');
  c.canvas.width = c.canvas.height = 1;
  c.age = 0;
  c.painted = 0;
}
function observe() {
  if (document.querySelector('#live-stage:not([hidden])')) {
    covered = true;
    dispose();
    for (const c of visible) release(c);
    return;
  }
  covered =
    document.hidden ||
    document.body.classList.contains('in-theater') ||
    Boolean(
      document.querySelector(
        'dialog[open],.site-header:is(.prefs-open,.menu-open)',
      ),
    );
  clearTimeout(trim);
  if (active() && Array.from(visible).some(playing)) {
    if (!worker) spawn();
    if (ready) for (const c of visible) mount(c);
    next();
  } else {
    cancelAnimationFrame(frame);
    frame = last = 0;
    if (worker) trim = setTimeout(dispose, 5000);
  }
}
function receive({ data }) {
  if (data.type === 'lost') return fail();
  if (data.type === 'ready') {
    clearTimeout(watchdog);
    ready = true;
    observe();
    return;
  }
  if (data.type === 'loaded') {
    const c = cards.get(data.key);
    if (c?.state === 'pending' && data.ticket === c.ticket) c.state = 'ready';
    next();
    return;
  }
  clearTimeout(watchdog);
  busy = false;
  const { image, w, h } = data;
  try {
    if (active() && image && data.revision === revision) {
      for (const { key, x, y } of data.tiles) {
        const c = cards.get(key);
        if (!c || !visible.has(c) || !playing(c) || c.state !== 'ready')
          continue;
        c.present ??= surface(c.canvas, pixels);
        c.present(image, x, y, w, h);
        if (!c.slot.hasAttribute('data-drawn'))
          c.slot.setAttribute('data-drawn', '');
      }
      const cost = performance.now() - sent;
      if (cost > (cap === 60 ? 23 : 45)) slow++;
      // When the full set misses its frame budget, interleave only the
      // sheet meshes. Position and input still run at display cadence.
      const dense = onRopes() && visible.size > 7;
      if (++total >= (dense ? 18 : 36)) {
        if (slow >= (dense ? 5 : 11)) {
          if (dense && batch > 6)
            batch = batch === Infinity && visible.size > 8 ? 8 : 6;
          else if (ratio > 0.7) ratio *= 0.8;
          else cap = 30;
        } else if (slow === 0 && ratio < 1 && prefs.lite !== 'true')
          ratio = Math.min(1, ratio + 0.04);
        slow = total = 0;
      }
    }
  } catch {
    fail();
  } finally {
    image?.close?.();
  }
  next();
}
function update(now) {
  frame = 0;
  if (!active() || busy || !ready) return;
  // Track the next presentation time instead of quantising frame rate to
  // the display's refresh divisor on 90 Hz and 144 Hz screens.
  const step = 1000 / cap;
  if (last && now + 0.8 < deadline) {
    next();
    return;
  }
  const dt = last ? Math.min((now - last) * 0.001, 0.064) : 0.016;
  const ropes = onRopes();
  const limited = ropes && visible.size > batch;
  const candidates = [];
  let width = 0;
  for (const c of visible) {
    if (!playing(c) || c.state !== 'ready') continue;
    const power = c.down ? 1.24 : c.hover || c.focus ? 1 : 0;
    const easing = 1 - Math.exp(-dt * (power ? 15 : 6));
    c.power += (power - c.power) * easing;
    c.x += (c.tx - c.x) * easing;
    c.y += (c.ty - c.y) * easing;
    c.age += dt;
    c.time += dt * (1 + c.power * 0.24);
    c.slide +=
      ((c.drag?.turn || 0) - c.slide) * (1 - Math.exp(-dt * (c.drag ? 26 : 6)));
    const track = ropes && noteTracks.get(c.link);
    const item = {
      key: c.key,
      time: c.time,
      age: c.age,
      power: track
        ? Math.max(c.power, Math.min(1, Math.abs(track.swing) / 6))
        : c.power,
      phase: c.index * 2.39996,
      current: c.kind === 'part' && c.link.hasAttribute('data-current'),
      x: c.x,
      y: c.y,
      slide: track ? -clamp(track.curl * 0.74, -1, 1) : c.slide,
    };
    if (limited) {
      item.painted = c.painted;
      item.active = Boolean(
        power || track?.hold || Math.abs(track?.velocity || 0) > 0.4,
      );
    }
    candidates.push(item);
    width = Math.max(width, c.width);
  }
  if (!candidates.length) return;
  const items = limited ? noteBatch(candidates, now, batch) : candidates;
  if (limited) for (const item of items) cards.get(item.key).painted = now;
  deadline = (last && now - deadline < step ? deadline : now) + step;
  last = now;
  const columns = Math.ceil(Math.sqrt((items.length * 2) / 3));
  const rows = Math.ceil(items.length / columns);
  // Limit the area as well as each edge. Scrolling a list of small covers
  // must never reserve a gallery-sized drawing buffer per link.
  const budget = pixels ? 610000 : 1550000;
  const max = Math.min(
    limited ? 264 : Infinity,
    pixels ? 588 : 756,
    Math.sqrt((1.5 * budget) / (columns * rows)),
    2048 / columns,
    3072 / rows,
  );
  const w =
    12 *
    Math.max(
      4,
      Math.floor(
        (Math.min(width * Math.min(devicePixelRatio || 1, 1.7), max) * ratio) /
          12,
      ),
    );
  busy = true;
  sent = performance.now();
  watchdog = setTimeout(fail, 8000);
  worker.postMessage({
    type: 'paint',
    items,
    width: w,
    height: (w * 2) / 3,
    columns,
    revision,
    paper: Number(prefs.theme === 'paper'),
  });
}

function aim(c, e) {
  const rect = c.slot.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  c.tx = clamp(((e.clientX - rect.left) * 2) / rect.width - 1, -1, 1);
  c.ty = clamp(((e.clientY - rect.top) * 2) / rect.height - 1, -1, 1);
}
function unhover(c) {
  c.tx = c.ty = 0;
  c.down = c.hover = false;
  c.drag = null;
  c.link.removeAttribute('data-press');
}
function controls(c) {
  const { link, slot } = c;
  c.bound = true;
  c.focus = link.matches(':focus-visible');
  link.addEventListener('pointerenter', (e) => {
    if (!onRopes() && e.pointerType !== 'touch' && visible.has(c)) {
      c.hover = true;
      aim(c, e);
    }
  });
  link.addEventListener(
    'pointermove',
    (e) => {
      if (onRopes() && e.pointerType !== 'touch' && !e.buttons)
        c.hover = visible.has(c);
      if (!e.isPrimary || (!c.hover && !c.down)) return;
      aim(c, e);
      if (c.drag && c.drag.id === e.pointerId) {
        const dx = e.clientX - c.drag.left;
        if (
          Math.abs(dx) > 10 &&
          Math.abs(dx) > Math.abs(e.clientY - c.drag.top) * 1.15
        ) {
          if (!c.drag.moved && e.buttons) slot.setPointerCapture(e.pointerId);
          c.drag.moved = true;
        }
        if (c.drag.moved) c.drag.turn = clamp((2 * dx) / c.width, -1, 1);
      }
    },
    { passive: true },
  );
  link.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || !visible.has(c)) return;
    c.down = true;
    c.suppress = false;
    link.setAttribute('data-press', '');
    aim(c, e);
    if (
      c.kind !== 'part' &&
      !onRopes() &&
      playing(c) &&
      slot.contains(e.target) &&
      slot.hasAttribute('data-drawn')
    )
      c.drag = { id: e.pointerId, left: e.clientX, top: e.clientY };
  });
  link.addEventListener('pointerup', (e) => {
    c.suppress = Boolean(c.drag?.moved);
    c.drag = null;
    c.down = false;
    link.removeAttribute('data-press');
    if (e.pointerType === 'touch') unhover(c);
  });
  link.addEventListener('dragstart', (e) => {
    if (c.drag) e.preventDefault();
  });
  link.addEventListener(
    'click',
    (e) => {
      if (e.detail && c.suppress) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      c.suppress = false;
    },
    true,
  );
  for (const type of ['pointercancel', 'pointerleave'])
    link.addEventListener(type, () => unhover(c));
  link.addEventListener('focus', () => {
    c.focus = link.matches(':focus-visible');
  });
  link.addEventListener('blur', () => {
    c.focus = false;
    unhover(c);
  });
}
const sizes =
  window.ResizeObserver &&
  new ResizeObserver((entries) => {
    for (const entry of entries) {
      const c = cards.get(entry.target.dataset.exhibit);
      if (entry.contentRect.width) c.width = entry.contentRect.width;
    }
  });
const viewport =
  window.IntersectionObserver &&
  new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const c = cards.get(entry.target.dataset.exhibit);
      clearTimeout(c.trim);
      if (entry.isIntersecting && entry.intersectionRect.width > 0) {
        if (!c.bound) controls(c);
        visible.add(c);
        c.width = entry.boundingClientRect.width;
        c.slot.setAttribute('data-visible', '');
      } else {
        visible.delete(c);
        unhover(c);
        c.slot.removeAttribute('data-visible');
        if (c.state !== 'idle' || c.slot.hasAttribute('data-drawn'))
          c.trim = setTimeout(() => release(c), 1150);
      }
    }
    observe();
  });
const changes = new MutationObserver(observe);
for (const section of document.querySelectorAll(
  '[data-archive],[data-auto-art]',
)) {
  changes.observe(section, {
    attributes: true,
    attributeFilter: ['data-paused', 'data-layout'],
  });
  for (const slot of section.querySelectorAll('[data-exhibit]')) {
    const link = slot.closest('a,.bench-photo');
    const [kind, id] = slot.dataset.exhibit.split('/');
    const c = {
      slot,
      section,
      link,
      key: slot.dataset.exhibit,
      id,
      kind,
      index: Number(slot.dataset.ordinal),
      state: 'idle',
      ticket: 0,
      canvas: slot.querySelector('canvas'),
      img: slot.querySelector('img'),
      tx: 0,
      ty: 0,
      x: 0,
      y: 0,
      power: 0,
      age: 0,
      painted: 0,
      time: 0,
      slide: 0,
      width: 0,
    };
    cards.set(c.key, c);
    if (c.kind !== 'part')
      c.img.addEventListener('load', () => {
        // A list thumbnail can be replaced by a full-width gallery source.
        // Preserve the last painted frame until the sharper texture is ready.
        if (c.state !== 'idle' && c.source !== c.img.currentSrc) {
          c.ticket++;
          c.state = 'idle';
          worker?.postMessage({ type: 'remove', key: c.key });
        }
        mount(c);
      });
    sizes?.observe(slot);
    viewport?.observe(slot);
  }
}
const live = document.getElementById('live-stage');
if (live)
  changes.observe(live, { attributes: true, attributeFilter: ['hidden'] });
reduced.addEventListener('change', reset);
changes.observe(document.body, {
  attributes: true,
  attributeFilter: ['class'],
});
for (const node of document.querySelectorAll('dialog,.site-header'))
  changes.observe(node, {
    attributes: true,
    attributeFilter: ['open', 'class'],
  });
document.addEventListener('visibilitychange', observe);
window.addEventListener('blur', () => {
  for (const c of visible) unhover(c);
});
window.addEventListener('feedstar:change', ({ detail }) => {
  if (detail.key === 'theme') {
    revision++;
    next();
  } else reset();
});
window.addEventListener('pagehide', dispose);
window.addEventListener('pageshow', observe);
reset();
