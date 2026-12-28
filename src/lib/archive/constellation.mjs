import { clamp, nearest, wrap, Track, damp } from './motion.mjs';
import { starGroup } from './sky.mjs';
import {
  shell,
  orbitView,
  positions,
  occlusions,
  engrave,
  startAngle,
  startTilt,
} from './orbit.mjs';

export function starsScene(root, stage, select) {
  const sky = stage.querySelector('.orrery');
  const orbit = new Track(4.9),
    inclination = new Track(6);
  const controls = stage.querySelector('.track-control');
  const pages = root.querySelector('.sky-pages');
  const tau = 2 * Math.PI;
  let all = [],
    group = [],
    sites = [],
    prior,
    view,
    ink,
    scale,
    clock = 0,
    last = -1,
    selected = -1,
    first = 0;
  let waiting = 0,
    frozen = false;
  function cluster(index, instant = false) {
    // Balance additional documents over independently navigable skies.
    const span = starGroup(index, all.length);
    pages.hidden = span.count === 1;
    pages.querySelector('span').textContent =
      '星图 ' + (span.group + 1) + ' / ' + span.count;
    first = span.first;
    group = all.slice(first, span.end);
    for (const link of all) {
      const off = !group.includes(link);
      link.toggleAttribute('data-out', off);
      if (off) link.style.transform = 'translateX(-200vw)';
    }
    const points = shell(group.length);
    sites = group.map((link, i) => ({
      ...points[i],
      link,
      heading: link.querySelector('.entry-info'),
      image: link.querySelector('.star'),
    }));
    if (!instant) {
      for (const link of group)
        link.animate([{ scale: 0.87, opacity: 0 }, { scale: 1 }], {
          duration: 320,
          easing: 'cubic-bezier(.23,1,.32,1)',
        });
    }
    prior = null;
    last = -1;
    selected = -1;
    resize();
  }
  function resize() {
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (!w || !h) return;
    view = orbitView(w, h);
    const dpr = Math.min(
      devicePixelRatio || 1,
      1.5,
      Math.sqrt(2100000 / (w * h)),
    );
    sky.width = Math.round(w * dpr);
    sky.height = Math.round(h * dpr);
    ink = getComputedStyle(root).getPropertyValue('--accent').trim();
    scale = Math.min(w * 0.39, 515);
    for (const p of sites) {
      p.labelHeight = p.heading.offsetHeight;
      p.labelWidth = p.heading.offsetWidth;
    }
    prior = null;
  }
  function reset(items) {
    all = items;
    frozen = false;
    orbit.seek(startAngle, true);
    inclination.seek(startTilt, true);
    controls.hidden = all.length < 2;
    cluster(0, true);
  }
  function draw(dt, run, wait) {
    if (!view || !group.length) return false;
    if (frozen && !run && dt > 0) return false;
    frozen = false;
    let moving = orbit.tick(dt);
    moving = inclination.tick(dt) || moving;
    if (run && !wait) {
      clock += dt;
      if (!moving && group.length > 1) {
        orbit.position += 0.032 * dt;
        inclination.position = damp(
          inclination.position,
          startTilt + 0.19 * Math.sin(clock * 0.145),
          0.22,
          dt,
        );
        selected = -1;
      }
    }
    inclination.position = clamp(inclination.position, -1.33, 1.33);
    const speed = orbit.hold || inclination.hold ? 30 : 9;
    const blend = dt === 0 ? 1 : 1 - Math.exp(-dt * speed);
    const points = positions(
      sites,
      view,
      orbit.position,
      inclination.position,
      clock,
    );
    let settling = false;
    if (prior && dt > 0) {
      for (const [i, p] of points.entries()) {
        const old = prior[i];
        p.x = old.x + (p.x - old.x) * blend;
        p.y = old.y + (p.y - old.y) * blend;
        p.diameter = old.diameter + (p.diameter - old.diameter) * blend;
        if (Math.hypot(old.x - p.x, old.y - p.y) > 0.08) settling = true;
      }
    }
    occlusions(points);
    let front = -1,
      depth = -Infinity;
    for (const [i, p] of points.entries()) {
      const { link, image, heading } = sites[i];
      const available = p.alpha > 0.38;
      link.style.pointerEvents = 'none';
      heading.style.opacity = p.caption.toFixed(3);
      heading.style.pointerEvents =
        p.caption < 0.35 || !available ? 'none' : 'auto';
      image.style.pointerEvents = available ? 'auto' : 'none';
      if (p.z > depth) {
        front = i;
        depth = p.z;
      }
      const brightness = clamp(0.89 + 0.142 * p.z, 0.78, 1);
      link.style.transform =
        'translate3d(' +
        p.x.toFixed(2) +
        'px,' +
        (p.y + p.diameter * 0.32).toFixed(2) +
        'px,0) translateX(-50%)';
      link.style.opacity = (brightness * p.alpha).toFixed(3);
      link.style.zIndex = String(Math.round(120 + p.z * 74));
      image.style.transform =
        'translateY(' +
        (-0.32 * p.diameter).toFixed(2) +
        'px) scale(' +
        (p.diameter / 200).toFixed(4) +
        ')';
    }
    prior = points;
    const current = selected < 0 ? front : selected;
    if (current !== last) {
      last = current;
      select(group[current], first + current);
      for (const [i, link] of group.entries())
        link.toggleAttribute('data-current', i === current);
    }
    waiting -= dt;
    if (dt === 0 || waiting <= 0 || ((!run || wait) && !moving && !settling)) {
      engrave(sky, view, orbit.position, inclination.position, ink, points);
      waiting = 1 / (moving ? 40 : 24);
    }
    return moving || settling;
  }
  function center(link, instant) {
    frozen = false;
    if (!group.includes(link)) cluster(all.indexOf(link), instant);
    const i = group.indexOf(link);
    if (i < 0) return;
    selected = i;
    const p = sites[i];
    orbit.seek(
      orbit.position + nearest(-p.lon - orbit.position, tau),
      instant,
      8,
    );
    inclination.seek(p.lat, instant, 8);
    if (instant) prior = null;
  }
  function step(index, amount, instant) {
    if (index === 1) {
      const target = wrap(first + (amount > 0 ? group.length : -1), all.length);
      const bounds = starGroup(target, all.length);
      center(all[bounds.first], instant);
      return all[bounds.first];
    }
    const next =
      all[
        wrap(
          first + Math.max(0, selected < 0 ? last : selected) + amount,
          all.length,
        )
      ];
    center(next, instant);
    return next;
  }
  return {
    reset,
    resize,
    draw,
    center,
    step,
    index: () => 0,
    stop() {
      frozen = true;
      orbit.stop();
      inclination.stop();
    },
    grab() {
      if (group.length < 2) return;
      frozen = false;
      selected = -1;
      orbit.grab();
      inclination.grab();
      return {
        move(dx, dy, dt) {
          orbit.move(dx / scale, dt);
          inclination.move(-dy / (view.h * 0.48), dt);
          inclination.position = clamp(inclination.position, -1.33, 1.33);
        },
        release(idle, reduced) {
          orbit.release(idle, false, reduced);
          inclination.release(idle, false, reduced);
        },
      };
    },
  };
}
