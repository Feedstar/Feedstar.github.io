import { lineScene } from '../lib/archive/lines.mjs';
import { starsScene } from '../lib/archive/constellation.mjs';

function setup(root) {
  const kind = root.dataset.archive;
  const viewport = root.querySelector('.scene-viewport');
  const all = Array.from(root.querySelectorAll('.entry'));
  const filters = root.querySelectorAll('[data-group]');
  const modes = root.querySelectorAll('[data-layout-choice]');
  const status = root.querySelector('[role=status]');
  const caption = root.querySelector('.scene-current');
  const play = root.querySelector('.stage-play');
  const viewKey = 'feedstar-view-' + kind;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = motion.matches;
  const cheap = () =>
    reduced || document.documentElement.dataset.lite === 'true';
  const gallery = () => root.dataset.layout === 'gallery';
  let paused = cheap(),
    covered = false,
    onscreen = true,
    frame = 0,
    last = 0,
    blocked = 0,
    hover,
    readingCaption = false,
    gesture;
  let links = all,
    selected,
    selectedIndex,
    wheel,
    afterWheel,
    afterInput;
  const pad = (n) => String(n).padStart(2, '0');

  function show(link, index) {
    if (!caption || !link) return;
    caption.href = link.href;
    caption.querySelector('.scene-count').textContent =
      pad(index + 1) + ' / ' + pad(links.length);
    caption.querySelector('.current-name').textContent =
      link.querySelector('h2').textContent;
    caption.querySelector('.current-excerpt').textContent =
      link.querySelector('p').textContent;
  }
  function select(link, index) {
    selected = link;
    selectedIndex = index;
    if (!hover) show(link, index);
  }
  function setHover(link) {
    if (kind === 'journal') {
      hover?.removeAttribute('data-reading');
      link?.setAttribute('data-reading', '');
    }
    hover = link;
  }
  const scene =
    kind === 'docs'
      ? starsScene(root, viewport, select)
      : lineScene(root, viewport, kind === 'lab', select);

  function wake() {
    if (!frame && !covered && onscreen && gallery())
      frame = requestAnimationFrame(update);
  }
  function update(now) {
    frame = 0;
    if (!onscreen || covered || !gallery()) return;
    const dt = last ? Math.min(0.058, (now - last) * 0.001) : 0.016;
    last = now;
    const focus = document.activeElement?.matches(
      '.entry:focus-visible,.scene-current',
    )
      ? document.activeElement
      : null;
    const waiting =
      gesture || wheel || hover || readingCaption || now < blocked || focus;
    const active = scene.draw(dt, !paused, waiting, reduced, hover, focus);
    if (active || (!paused && !waiting)) wake();
    else {
      last = 0;
      if (!paused && now < blocked) {
        clearTimeout(afterInput);
        afterInput = setTimeout(wake, blocked - now + 10);
      }
    }
  }
  function observe() {
    covered =
      document.hidden ||
      !!document.querySelector(
        'dialog[open],.site-header:is(.prefs-open,.menu-open)',
      );
    const stop = covered || !onscreen || !gallery();
    root.toggleAttribute('data-suspended', stop);
    if (stop) {
      cancelAnimationFrame(frame);
      clearTimeout(afterInput);
      frame = last = 0;
    } else wake();
  }
  function playback() {
    if (paused) {
      end();
      finishWheel();
      scene.stop(reduced);
    }
    root.dataset.paused = String(paused);
    const label = paused ? '播放本页动画' : '暂停本页动画';
    play.setAttribute('aria-label', label);
    play.title = label;
    observe();
  }
  function redraw() {
    if (!gallery()) return;
    scene.resize();
    scene.draw(0, false, true, reduced);
    wake();
  }
  function reset() {
    end();
    finishWheel();
    blocked = 0;
    setHover();
    readingCaption = false;
    scene.hide?.();
    for (const link of all) {
      link.querySelector('.entry-info').removeAttribute('style');
      link.removeAttribute('data-current');
      link.removeAttribute('data-out');
      link.removeAttribute('style');
    }
    links = all.filter((a) => !a.hidden);
    if (gallery()) {
      scene.reset(links);
      scene.draw(0, false, true, reduced);
      wake();
    }
    observe();
  }
  function mode(value) {
    root.dataset.layout = value;
    for (const btn of modes)
      btn.setAttribute(
        'aria-pressed',
        String(btn.dataset.layoutChoice === value),
      );
    for (const link of all) {
      const img = link.querySelector('.photo img');
      if (!img.dataset.grid) img.dataset.grid = img.sizes;
      img.sizes = value === 'list' ? '120px' : img.dataset.grid;
    }
    reset();
  }
  for (const b of modes)
    b.addEventListener('click', () => {
      mode(b.dataset.layoutChoice);
      try {
        localStorage.setItem(viewKey, b.dataset.layoutChoice);
      } catch {}
    });
  for (const b of filters)
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-pressed') === 'true') return;
      for (const f of filters) f.setAttribute('aria-pressed', String(f === b));
      for (const link of all)
        link.hidden =
          !!b.dataset.group && b.dataset.group !== link.dataset.belongs;
      reset();
      status.textContent = '已显示 ' + links.length + ' 项';
      if (gallery() && !reduced)
        root.querySelector('.archive-items').animate(
          [
            { opacity: 0.48, translate: '0 6px' },
            { opacity: 1, translate: '0 0' },
          ],
          { duration: 270, easing: 'cubic-bezier(.23,1,.32,1)' },
        );
    });

  function step(index, delta, focus = false) {
    setHover();
    finishWheel();
    blocked = performance.now() + 3200;
    const target = scene.step(index, delta, reduced);
    if (target) {
      if (focus) target.focus({ preventScroll: true });
      status.textContent = target.querySelector('h2').textContent;
    }
    wake();
  }
  for (const b of root.querySelectorAll('[data-step]'))
    b.addEventListener('click', () => {
      step(Number(b.parentElement.dataset.track), Number(b.dataset.step));
    });
  for (const b of root.querySelectorAll('[data-sky]'))
    b.addEventListener('click', () => {
      step(1, Number(b.dataset.sky));
    });
  play.addEventListener('click', () => {
    paused = !paused;
    playback();
  });
  caption?.addEventListener('blur', wake);
  caption?.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') readingCaption = true;
  });
  caption?.addEventListener('pointerleave', () => {
    readingCaption = false;
    wake();
  });

  for (const link of all) {
    link.addEventListener('blur', wake);
    link.addEventListener('focus', () => {
      if (gallery() && link.matches(':focus-visible') && !gesture) {
        finishWheel();
        scene.center(link, reduced);
        wake();
      }
    });
    link.addEventListener('keydown', (e) => {
      if (!gallery() || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)
        return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        step(scene.index(link), e.key === 'ArrowLeft' ? -1 : 1, true);
      }
    });
    // Passing under a parked cursor must not stop an entire conveyor.
    link.addEventListener(
      kind === 'docs' ? 'pointerenter' : 'pointermove',
      (e) => {
        if (
          !gallery() ||
          e.pointerType === 'touch' ||
          gesture ||
          hover === link
        )
          return;
        setHover(link);
        show(link, links.indexOf(link));
        wake();
      },
    );
    link.addEventListener('pointerleave', () => {
      if (hover !== link) return;
      setHover();
      show(selected, selectedIndex);
      wake();
    });
  }

  // Leave native taps, page scrolling, pinch zoom and modified clicks alone.
  // Capture only after the pointer has crossed the drag threshold.
  let ignoreUntil = 0;
  viewport.addEventListener('pointerdown', (e) => {
    if (
      !gallery() ||
      e.button !== 0 ||
      !e.isPrimary ||
      gesture ||
      e.target.closest('button')
    )
      return;
    ignoreUntil = 0;
    finishWheel();
    const rect = viewport.getBoundingClientRect();
    const link = e.target.closest('.entry');
    const control = scene.grab(
      e.clientX - rect.left,
      e.clientY - rect.top,
      link,
    );
    if (!control) return;
    gesture = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      at: e.timeStamp,
      control,
    };
    wake();
  });
  viewport.addEventListener('dragstart', (e) => {
    if (gallery()) e.preventDefault();
  });
  window.addEventListener(
    'pointermove',
    (e) => {
      if (!gesture || e.pointerId !== gesture.id) return;
      const dx = e.clientX - gesture.x,
        dy = e.clientY - gesture.y;
      if (!gesture.active) {
        if (Math.hypot(dx, dy) < 6) return;
        if (
          (kind !== 'docs' || e.pointerType === 'touch') &&
          Math.abs(dy) > Math.abs(dx)
        )
          return end();
        gesture.active = true;
        setHover();
        show(selected, selectedIndex);
        viewport.setPointerCapture(e.pointerId);
        root.setAttribute('data-dragging', '');
      }
      const dt = Math.min(
        0.09,
        Math.max(0.004, (e.timeStamp - gesture.at) * 0.001),
      );
      gesture.control.move(dx, dy, dt);
      gesture.x = e.clientX;
      gesture.y = e.clientY;
      gesture.at = e.timeStamp;
      wake();
    },
    { passive: true },
  );
  function end(e) {
    if (!gesture || (e?.pointerId !== undefined && gesture.id !== e.pointerId))
      return;
    if (gesture.active) {
      ignoreUntil = performance.now() + 380;
      blocked = performance.now() + 3600;
    }
    const idle = e ? (e.timeStamp - gesture.at) * 0.001 : 1;
    gesture.control.release(idle, reduced);
    gesture = undefined;
    root.removeAttribute('data-dragging');
    wake();
  }
  // Touch initially captures the pressed child. Its lostpointercapture
  // bubbles when we transfer capture to the track, mid-drag.
  for (const name of ['pointerup', 'pointercancel', 'blur'])
    window.addEventListener(name, end);
  viewport.addEventListener('lostpointercapture', (e) => {
    if (e.target === viewport && !viewport.hasPointerCapture(e.pointerId))
      end(e);
  });
  viewport.addEventListener(
    'click',
    (e) => {
      if (
        e.detail &&
        performance.now() < ignoreUntil &&
        !e.target.closest('button')
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  function finishWheel() {
    if (!wheel) return;
    clearTimeout(afterWheel);
    wheel.release(0.09, reduced);
    wheel = undefined;
    wake();
  }
  viewport.addEventListener(
    'wheel',
    (e) => {
      if (!gallery() || gesture || e.ctrlKey) return;
      const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      if (!dx || (!e.shiftKey && Math.abs(dx) < Math.abs(e.deltaY))) return;
      if (!wheel) {
        const rect = viewport.getBoundingClientRect();
        wheel = scene.grab(
          e.clientX - rect.left,
          e.clientY - rect.top,
          e.target.closest('.entry'),
        );
      }
      if (!wheel) return;
      e.preventDefault();
      setHover();
      wheel.move(
        -dx *
          (e.deltaMode === 1
            ? 15
            : e.deltaMode === 2
              ? viewport.clientWidth
              : 1),
        0,
        0.026,
      );
      clearTimeout(afterWheel);
      afterWheel = setTimeout(finishWheel, 95);
      blocked = performance.now() + 3400;
      wake();
    },
    { passive: false },
  );

  function quality() {
    paused = cheap();
    playback();
  }
  root.dataset.scene = kind;
  let initial = 'gallery';
  try {
    if (localStorage.getItem(viewKey) === 'list') initial = 'list';
  } catch {}
  mode(initial);
  playback();
  if (window.ResizeObserver) new ResizeObserver(redraw).observe(viewport);
  else window.addEventListener('resize', redraw);
  if (window.IntersectionObserver)
    new IntersectionObserver((records) => {
      onscreen = records.at(-1).isIntersecting;
      observe();
    }).observe(viewport);
  const curtain = new MutationObserver(observe);
  for (const el of document.querySelectorAll('dialog,.site-header'))
    curtain.observe(el, {
      attributes: true,
      attributeFilter: ['open', 'class'],
    });
  window.addEventListener('feedstar:change', (e) => {
    if (e.detail.key === 'quality') quality();
    redraw();
  });
  motion.addEventListener('change', (event) => {
    reduced = event.matches;
    quality();
  });
  document.addEventListener('visibilitychange', observe);
  window.addEventListener('pageshow', redraw);
  document.fonts?.ready.then(redraw);
}

const root = document.querySelector('.archive:not(.featured)');
if (root) {
  try {
    setup(root);
  } catch (error) {
    delete root.dataset.scene;
    root.dataset.layout = 'list';
    console.warn('Archive controls unavailable', error);
  }
}
