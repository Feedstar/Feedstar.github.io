import { needsPixels } from '../lib/frame-surface.mjs';
import { renderer } from '../lib/renderer.mjs';
import works from '../data/works.json';
const root = document.getElementById('gallery'),
  $ = (s) => root.querySelector(s),
  all = (s) => Array.from(root.querySelectorAll(s));
const panel = $('.instrument'),
  canvas = $('.art-canvas'),
  board = $('.art-board'),
  pause = $('.switch-play'),
  shape = $('#shape');
const poster = $('.static-frame'),
  info = $('.show-info'),
  enter = $('.enter-art');
const media = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const angles = works.map((w) => ({
  time: w.time,
  k: w.form,
  x: 0,
  y: 0,
  tx: 0,
  ty: 0,
  flow: 0,
}));
const prefs = document.documentElement.dataset;
const mobile = needsPixels();
const lite = () => prefs.lite === 'true';
let current = Math.max(
    0,
    works.findIndex((w) => w.id === prefs.world),
  ),
  gl = null,
  shown = false,
  paused = media.matches || lite();
let deferred = paused,
  busy = false,
  first = true,
  latency = 0;
let fallbackLimit = lite() ? 30 : 60;
let off = false,
  immersive = false,
  raf = 0,
  prev = 0,
  press = 0,
  burst = 1,
  ripple = 0,
  drag = null,
  base = 0;
let quality = lite() ? 0.58 : 1,
  trial = 0,
  overload = 0,
  sizeTimer,
  dirty = true,
  needsSize = true,
  nextPaint = 0,
  lastHz = 0;
const nearest = () => angles[current];
const available = () =>
  !document.hidden &&
  shown &&
  !document.querySelector('dialog[open]') &&
  !document.body.classList.contains('reading');
function stars() {
  let seed = 19930927;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const bunch = document.createDocumentFragment();
  for (let i = 0; i < (lite() ? 0 : 95); i++) {
    const star = document.createElement('b'),
      big = rand() > 0.975;
    if (big) star.className = 'star';
    star.style.cssText =
      '--d:' +
      (big ? 4 + rand() * 7 : 1 + rand() ** 4 * 1.36).toFixed(1) +
      'px;--a:' +
      (big ? 0.72 : 0.08 + rand() ** 2 * 0.45).toFixed(2) +
      ';--x:' +
      (rand() * 100).toFixed(2) +
      '%;--y:' +
      (rand() * 100).toFixed(2) +
      '%';
    bunch.appendChild(star);
  }
  $('.sky-field').appendChild(bunch);
}
function setPause(v) {
  paused = v;
  if (!v && deferred) useGPU();
  root.classList.toggle('is-paused', paused);
  for (const archive of document.querySelectorAll('.archive.featured'))
    archive.dataset.paused = String(paused);
  const title = v ? '播放动画' : '暂停动画';
  pause.setAttribute('aria-label', title);
  pause.title = title;
  if (v) {
    ripple = 0;
    cancelPress();
  }
  request(true);
}
function still() {
  off = true;
  gl = null;
  prev = 0;
  $('.art-still').textContent = '当前为静帧';
  root.classList.remove('waiting');
  posterFor(works[current]);
  cancelAnimationFrame(raf);
  raf = 0;
  canvas.tabIndex = -1;
  root.classList.remove('is-live');
  root.classList.add('no-gpu');
  $('.art-still').hidden = false;
  $('.prints').removeAttribute('aria-hidden');
  setInfo(false);
}
function adjust() {
  const w = board.offsetWidth;
  if (!w) return;
  let px =
    Math.round(
      (Math.min(
        w * Math.min(Math.max(devicePixelRatio, 1.22), mobile ? 1.58 : 2),
        mobile ? 648 : w <= 610 ? 920 : 1280,
      ) *
        quality) /
        8,
    ) * 8;
  gl.resize(clamp(px, 336, 1440));
  needsSize = false;
}
function posterFor(w) {
  const width = lite() || innerWidth < 550 ? 500 : 960;
  const src =
    '/art/' +
    w.id +
    (prefs.theme === 'paper' ? '-paper-' : '-') +
    width +
    '.webp';
  poster.alt = w.name + '。' + w.alt;
  poster.onerror = () => {
    if (!poster.src.endsWith('-96.webp'))
      poster.src =
        '/art/' +
        w.id +
        (prefs.theme === 'paper' ? '-paper-' : '-') +
        '96.webp';
    else {
      poster.classList.remove('loaded');
      poster.removeAttribute('src');
    }
  };
  poster.onload = () => poster.classList.add('loaded');
  if (poster.getAttribute('src') !== src) poster.src = src;
  else if (poster.complete) {
    if (poster.naturalWidth) poster.classList.add('loaded');
    else poster.onerror();
  }
}
function useGPU() {
  if (off) return;
  deferred = false;
  request(true);
}
function waiting() {
  root.classList.add('waiting');
  root.classList.remove('is-live');
  posterFor(works[current]);
  $('.art-still').textContent = lite() ? '轻量模式' : '已暂停';
  $('.art-still').hidden = false;
  $('.prints').removeAttribute('aria-hidden');
  canvas.tabIndex = -1;
}
function painted(ms) {
  latency = ms;
  if (deferred || off || root.classList.contains('is-live')) return;
  canvas.tabIndex = 0;
  root.classList.remove('no-gpu', 'waiting');
  root.classList.add('is-live');
  $('.prints').setAttribute('aria-hidden', 'true');
  $('.art-still').hidden = true;
}
async function setup() {
  if (!available() || off || gl || busy || deferred) return;
  busy = true;
  try {
    // Keep the poster visible during module fetch and shader compilation.
    if (first) {
      first = false;
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      if ('requestIdleCallback' in window)
        await new Promise((resolve) =>
          requestIdleCallback(resolve, { timeout: 600 }),
        );
    }
    if (!available() || deferred) return;
    gl = await renderer(
      canvas,
      prefs.quality === 'full' || lite(),
      still,
      painted,
    );
    if (deferred || !available()) {
      gl.release();
      return;
    }
    adjust();
    request(true);
  } catch {
    still();
  } finally {
    busy = false;
  }
}
function paint() {
  if (!gl) return;
  const s = nearest();
  gl.draw(
    works[current].scene,
    s.time,
    s.k,
    s.x,
    s.y,
    ripple,
    press,
    burst,
    s.flow,
    prefs.theme === 'paper' ? 1 : 0,
  );
}
function request(force = false) {
  dirty = dirty || force;
  if (off || deferred || !shown || document.hidden || raf) return;
  raf = requestAnimationFrame(update);
}
function update(now) {
  raf = 0;
  if (
    !available() ||
    (!dirty && document.querySelector('.site-header.prefs-open'))
  ) {
    prev = 0;
    return;
  }
  const hz = drag ? 60 : fallbackLimit,
    step = 1000 / hz;
  if (!paused && prev && lastHz === hz && now + 0.75 < nextPaint) {
    request();
    return;
  }
  nextPaint =
    prev && lastHz === hz && now - nextPaint < step
      ? nextPaint + step
      : now + step;
  lastHz = hz;
  if (!gl) setup();
  if (!gl) return;
  const diff = prev ? Math.max(0, (now - prev) * 0.001) : 0;
  const dt = Math.min(diff, 0.06),
    s = nearest();
  prev = now;
  if (needsSize) adjust();
  if (!paused && !drag && diff > 0 && diff < 0.5) {
    trial++;
    if (diff > 0.039 || latency > 42) overload++;
    if (trial >= 56) {
      if (overload / trial > 0.38) {
        if (quality > 0.56) {
          quality = Math.max(0.5, quality * 0.75);
          adjust();
        } else if (fallbackLimit > 30) fallbackLimit = 30;
        else if ((diff > 0.085 || latency > 92) && !immersive) {
          setPause(true);
          $('.art-still').textContent = '为保持流畅已暂停';
          $('.art-still').hidden = false;
        }
      }
      trial = overload = 0;
    }
  }
  if (!paused) {
    const elapsed =
      drag && !drag.moved ? Math.max(0, now - drag.start - 55) : 0;
    const level = Math.min(1, elapsed / 900);
    if (level > 0) press = 0.12 + 0.88 * level * level * (3 - 2 * level);
    else press *= Math.exp(-dt * 4.4);
    if (press < 0.0005) press = 0;
    s.time +=
      dt * ([0.75, 0.82, 0.92][current] + press * [0.66, 0.76, 0.48][current]);
    if (current !== 0)
      s.flow += dt * (press * (current === 1 ? 1.68 : 2.3) + ripple * 0.82);
    burst = Math.min(1, burst + dt / [1.65, 1.38, 1.82][current]);
    ripple *= Math.exp(-dt * 2.65);
  } else {
    ripple = 0;
    press = 0;
    burst = 1;
  }
  const easing =
    paused || media.matches ? 1 : 1 - Math.exp(-dt * (drag ? 38 : 14));
  s.x += (s.tx - s.x) * easing;
  s.y += (s.ty - s.y) * easing;
  if (!paused || dirty) paint();
  dirty = false;
  if (!paused) request();
  else prev = 0;
}
let trimTimer;
function trim() {
  if (!gl) return;
  gl.release();
  cancelPress();
  needsSize = true;
  dirty = true;
  prev = 0;
}
function checkVisibility() {
  clearTimeout(trimTimer);
  prev = 0;
  root.toggleAttribute('data-suspended', !shown || document.hidden);
  if (shown && !document.hidden) request(true);
  else {
    cancelPress();
    cancelAnimationFrame(raf);
    raf = 0;
    // Give quick scrolls a grace period. Release the HDR targets for reading.
    trimTimer = setTimeout(trim, 8000);
  }
}
function resize() {
  clearTimeout(sizeTimer);
  sizeTimer = setTimeout(() => {
    needsSize = true;
    request(true);
  }, 125);
}
function setInfo(on) {
  panel.hidden = !on;
  info.setAttribute('aria-expanded', String(on));
}
function updateShape() {
  const v = Math.round(nearest().k * 100);
  shape.value = String(v);
  shape.style.setProperty('--fill', v + '%');
  $('.shape-readout').textContent = v + '%';
}
function display(i, reveal) {
  const w = works[i];
  root.dataset.scene = w.id;
  $('.piece-name').textContent = w.name;
  $('.en').textContent = w.en;
  $('.studio-note').textContent = w.note;
  $('.art-wave').textContent = w.tap;
  $('label[for="shape"]').textContent = w.axis;
  canvas.setAttribute(
    'aria-label',
    w.name + '。' + w.alt + ' ' + w.hold + '。',
  );
  if (!gl || deferred) posterFor(w);
  updateShape();
  if (reveal && !media.matches && !lite() && root.animate) {
    $('.art-copy').animate(
      [
        { opacity: 0.3, translate: '0 14px' },
        { opacity: 1, translate: '0 0' },
      ],
      { duration: 430, easing: 'cubic-bezier(.21,.7,.18,1)' },
    );
  }
}
function select(i, link = false) {
  if (i < 0 || !works[i]) return;
  if (current !== i) {
    cancelPress();
    current = i;
    needsSize = true;
    prev = 0;
    display(i, true);
    request(true);
  }
  if (prefs.world !== works[i].id)
    window.dispatchEvent(
      new CustomEvent('feedstar:choose', { detail: works[i].id }),
    );
  if (link && location.hash.startsWith('#art-')) {
    const hash = '#art-' + works[i].id;
    if (location.hash !== hash)
      try {
        history.replaceState(history.state, '', hash);
      } catch {}
  }
}
function routeGallery() {
  if (immersive) theater(false);
  const i = works.findIndex((w) => location.hash === '#art-' + w.id);
  if (i >= 0) {
    select(i);
    window.scrollTo({ top: 0, behavior: 'instant' });
    $('#work-name').focus({ preventScroll: true });
  }
  request(true);
}
function theater(open) {
  if (open === immersive) return;
  immersive = open;
  if (open) base = scrollY;
  cancelPress();
  const active = open ? $('.art-exit') : enter;
  for (const item of document.querySelectorAll(
    'body > :is(header,footer,.skip-link),#main > :not(#gallery)',
  ))
    item.inert = open;
  document.body.classList.toggle('in-theater', open);
  root.classList.toggle('immersive', open);
  if (open) {
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    setInfo(!off && !deferred && innerHeight > 540);
  } else {
    root.removeAttribute('role');
    root.removeAttribute('aria-modal');
    window.scrollTo({ top: base, behavior: 'instant' });
  }
  active.focus({ preventScroll: true });
  resize();
}
function wave() {
  if (paused || media.matches) {
    const s = nearest();
    s.time += 1.1;
    s.tx = clamp(s.x + (s.x > 0.65 ? -0.16 : 0.16), -3.14, 3.14);
    s.ty = s.y = clamp(s.y + 0.13 * Math.cos(s.time), -0.92, 0.92);
  } else {
    ripple = 1;
    burst = 0;
    press = Math.max(press, 0.46);
  }
  request(true);
}
function reset() {
  const w = works[current],
    s = nearest();
  s.flow = 0;
  s.time = w.time;
  s.k = w.form;
  s.x = s.tx = s.y = s.ty = ripple = 0;
  cancelPress();
  updateShape();
  request(true);
}
async function save() {
  const w = works[current];
  const link = document.createElement('a');
  const download = (url, ext) => {
    link.href = url;
    link.download = 'feedstar-' + w.id + '.' + ext;
    link.click();
    $('.ex-status').textContent = '已请求保存《' + w.name + '》的画面';
  };
  if (!gl || deferred) {
    download(
      '/art/' + w.id + (prefs.theme === 'paper' ? '-paper' : '') + '.webp',
      'webp',
    );
    return;
  }
  paint();
  const blob = await gl.snapshot().catch(() => null);
  if (!blob) {
    download(
      '/art/' + w.id + (prefs.theme === 'paper' ? '-paper' : '') + '.webp',
      'webp',
    );
    return;
  }
  const src = URL.createObjectURL(blob);
  download(src, 'png');
  setTimeout(() => URL.revokeObjectURL(src), 6000);
}

pause.addEventListener('click', () => {
  if (deferred && immersive) setInfo(innerHeight > 540);
  if (gl) $('.art-still').hidden = true;
  setPause(!paused);
});

info.addEventListener('click', () => setInfo(panel.hidden));
enter.addEventListener('click', () => theater(true));
$('.art-exit').addEventListener('click', () => theater(false));
$('.art-reset').addEventListener('click', reset);
$('.art-wave').addEventListener('click', wave);
$('.art-save').addEventListener('click', save);
shape.addEventListener('input', () => {
  nearest().k = Number(shape.value) / 100;
  updateShape();
  request(true);
});
const reticle = $('.art-charge');
function charge(x, y) {
  if (paused || media.matches) return;
  const rect = canvas.getBoundingClientRect();
  reticle.style.left = x - rect.left + 'px';
  reticle.style.top = y - rect.top + 'px';
  reticle.classList.remove('discharged');
  reticle.classList.add('charging');
}
function clearCharge(release = false) {
  if (!reticle.classList.contains('charging')) return;
  reticle.classList.remove('charging');
  if (release) reticle.classList.add('discharged');
}
function cancelPress() {
  clearCharge();
  if (drag && drag.id !== -1 && canvas.hasPointerCapture?.(drag.id))
    canvas.releasePointerCapture(drag.id);
  drag = null;
  press = ripple = 0;
  burst = 1;
}
function startPress(id, x = 0, y = 0) {
  if (drag || off || deferred) return;
  const s = nearest();
  if (id !== -1) charge(x, y);
  if (!paused) press = Math.max(press, 0.12);
  drag = {
    id,
    x,
    y,
    ax: s.tx,
    ay: s.ty,
    d: Math.max(280, canvas.clientWidth),
    moved: false,
    start: performance.now(),
  };
  request(true);
}
function finishPress(id) {
  if (!drag || drag.id !== id) return;
  const held = performance.now() - drag.start;
  clearCharge(!drag.moved);
  if (!drag.moved) {
    if (held < 260 || paused) wave();
    else {
      ripple = 0.28 + 0.72 * press;
      burst = 0;
    }
  }
  drag = null;
  request(true);
}
canvas.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0 || off || deferred || drag) return;
  canvas.setPointerCapture(e.pointerId);
  startPress(e.pointerId, e.clientX, e.clientY);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const x = e.clientX - drag.x,
    y = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(x, y) < (e.pointerType === 'touch' ? 12 : 6))
    return;
  if (!drag.moved) clearCharge();
  drag.moved = true;
  const s = nearest();
  s.tx = clamp(drag.ax - (x / drag.d) * 3.8, -3.14, 3.14);
  s.ty = clamp(drag.ay + (y / drag.d) * 3.35, -1.27, 1.27);
  request(true);
});
canvas.addEventListener('pointerup', (e) => finishPress(e.pointerId));
for (const event of ['pointercancel', 'lostpointercapture'])
  canvas.addEventListener(event, (e) => {
    if (drag?.id === e.pointerId) cancelPress();
  });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('blur', cancelPress);
canvas.addEventListener('blur', () => {
  if (drag?.id === -1) cancelPress();
});
document.addEventListener('keyup', (e) => {
  if (e.key === 'Enter') finishPress(-1);
});
document.addEventListener('keydown', (e) => {
  if (!available() || e.isComposing || e.ctrlKey || e.metaKey || e.altKey)
    return;
  if (e.key === 'Escape' && immersive) {
    e.preventDefault();
    theater(false);
    return;
  }
  if (e.key === 'Tab' && immersive) {
    const choices = all('button,a,[tabindex="0"],input').filter(
      (el) => el.getClientRects().length && el.tabIndex >= 0 && !el.disabled,
    );
    if (e.shiftKey && e.target === choices[0]) {
      choices.at(-1)?.focus();
      e.preventDefault();
    }
    if (!e.shiftKey && e.target === choices.at(-1)) {
      choices[0]?.focus();
      e.preventDefault();
    }
    return;
  }
  if (e.target === shape) return;
  if (e.target === canvas) {
    const s = nearest(),
      step = e.shiftKey ? 0.38 : 0.12;
    if (e.key === 'Enter') startPress(-1);
    else if (e.code === 'Space') {
      if (!e.repeat) setPause(!paused);
    } else if (e.key === 'ArrowLeft') s.tx = clamp(s.tx - step, -3.14, 3.14);
    else if (e.key === 'ArrowRight') s.tx = clamp(s.tx + step, -3.14, 3.14);
    else if (e.key === 'ArrowUp') s.ty = clamp(s.ty + step, -1.27, 1.27);
    else if (e.key === 'ArrowDown') s.ty = clamp(s.ty - step, -1.27, 1.27);
    else return;
    e.preventDefault();
    request(true);
    return;
  }
});
media.addEventListener('change', () => {
  if (off) return;
  if (media.matches) {
    deferred = true;
    setPause(true);
    trim();
    waiting();
  } else if (!lite()) setPause(false);
});
document.addEventListener('visibilitychange', checkVisibility);
window.addEventListener('pagehide', () => {
  cancelAnimationFrame(raf);
  raf = prev = 0;
  trim();
});
window.addEventListener('pageshow', () => request(true));
window.addEventListener('hashchange', routeGallery);
const overlay = new MutationObserver(() => {
  prev = 0;
  request(true);
});
for (const dialog of document.querySelectorAll('dialog'))
  overlay.observe(dialog, { attributes: true, attributeFilter: ['open'] });
if ('ResizeObserver' in window) new ResizeObserver(resize).observe(board);
else window.addEventListener('resize', resize);
overlay.observe(document.querySelector('.site-header'), {
  attributes: true,
  attributeFilter: ['class'],
});
window.addEventListener('feedstar:change', ({ detail: { key, value } }) => {
  if (key === 'theme') {
    if (!gl || deferred) posterFor(works[current]);
    request(true);
    return;
  }
  if (key === 'quality') {
    fallbackLimit = lite() ? 30 : 60;
    quality = lite() ? 0.58 : 1;
    needsSize = true;
    if (lite()) {
      deferred = true;
      cancelAnimationFrame(raf);
      raf = prev = 0;
      setPause(true);
      waiting();
      trim();
    } else {
      if (off && value === 'full') {
        off = false;
        root.classList.remove('no-gpu');
        waiting();
      }
      if (off) return;
      deferred = false;
      setPause(media.matches);
    }
    return;
  }
  if (key === 'world' && works[current].id !== value) {
    select(
      works.findIndex((w) => w.id === value),
      location.hash.startsWith('#art-'),
    );
  }
});
stars();
display(current, false);
root.dataset.artReady = '';
root.removeAttribute('data-waiting');
if (deferred) waiting();
setPause(paused);
routeGallery();
if ('IntersectionObserver' in window) {
  new IntersectionObserver((entries) => {
    shown = entries.at(-1).isIntersecting;
    checkVisibility();
  }).observe(board);
} else {
  shown = true;
  request(true);
}
