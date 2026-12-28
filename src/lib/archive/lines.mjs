import {
  clamp,
  lineCount,
  nearest,
  placeOnLine,
  Track,
  wrap,
} from './motion.mjs';

const { abs, sin, cos, round, min, max } = Math;
const pixels = (x) => x.toFixed(2) + 'px';
const cardstock = ['vellum', 'blue', 'cream', 'rose', 'mint'];

function printTraces(link, i) {
  link.dataset.paper =
    cardstock[(i * 3 + Math.floor(i / 5)) % cardstock.length];
  const pair = link.querySelector('[data-trace]')?.dataset.trace;
  if (!pair) return;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 104 40');
  svg.classList.add('ink-trace');
  for (const line of pair.split('/')) {
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute(
      'd',
      Array.from(
        line,
        (c, j) => (j ? 'L' : 'M') + j * 2 + ' ' + (37 - parseInt(c, 36)),
      ).join(' '),
    );
    svg.append(path);
  }
  link.append(svg);
}

function drawStrings(stage, lines, width, height, sag) {
  const ropes = stage.querySelectorAll('.strings g');
  for (const [i, rope] of ropes.entries()) {
    rope.style.display = i < lines.length ? '' : 'none';
    const y = i * height + 24;
    const path =
      'M0 ' +
      y +
      ' Q' +
      width * 0.5 +
      ' ' +
      (y + sag * 2) +
      ' ' +
      width +
      ' ' +
      y;
    for (const ink of rope.children) ink.setAttribute('d', path);
  }
}

export function lineScene(root, stage, lab, select) {
  const links = Array.from(root.querySelectorAll('.entry'));
  const controls = Array.from(stage.querySelectorAll('.track-control'));
  const roller = stage.querySelector('.rollers i');
  const chain = stage.querySelector('.chain i');
  const light = stage.querySelector('.scan-beam');
  const labels = new Map(
    links.map((link) => [link, link.querySelector('.entry-info')]),
  );
  const ordinal = new Map(
    links.map((link) => [
      link,
      Number(link.querySelector('.exhibit').dataset.ordinal),
    ]),
  );
  let lines = [],
    width,
    unit,
    span,
    sag,
    station,
    railHeight,
    elapsed = 0,
    next = 4.2,
    activeIndex = -1;
  if (!lab) links.forEach(printTraces);

  function reset(items) {
    const count = lab ? 1 : lineCount(items.length);
    lines = Array.from({ length: count }, (_, row) => {
      const entries = items.slice(
        Math.round((row * items.length) / count),
        Math.round(((row + 1) * items.length) / count),
      );
      const track = new Track(lab ? 5.42 : 4.05);
      if (!lab && (row === 1 || entries.length === 2)) track.position = 0.5;
      for (const link of entries) link.dataset.row = row;
      return { track, entries };
    });
    for (const [i, container] of controls.entries()) {
      container.hidden = !(lines[i]?.entries.length > 1);
    }
    activeIndex = -1;
    next = elapsed + 4.2;
    resize();
  }
  function resize() {
    width = stage.clientWidth;
    if (!width) return;
    if (lab) {
      span = stage.clientHeight;
      railHeight = clamp(min(width * 0.065, span * 0.154), 49, 103);
      const free = span - railHeight - (width < 721 ? 126 : 145);
      unit = min(width * 0.79, max(free / 0.61, 210), 595);
      station =
        (width < 721 ? 33 : 37) +
        unit * 0.61 +
        max(0, free - unit * 0.61) * 0.54;
      stage.style.setProperty('--rail', pixels(station));
      stage.style.setProperty('--bed', pixels(railHeight));
      stage.style.setProperty('--carrier', pixels(unit));
      controls[0].style.top = pixels(station - unit * 0.29);
    } else {
      const compact = width < 650;
      const cardWidth = compact
        ? clamp(width * 0.424, 144, 203)
        : clamp(width * 0.161, 180, 256);
      unit = cardWidth * (compact ? 1.15 : 1.21);
      sag = clamp(width * 0.025, 14, 43);
      span = round(cardWidth * 0.555) + (compact ? 106 : 110) + sag + 31;
      stage.style.setProperty('--paper-width', pixels(cardWidth));
      stage.style.setProperty('--length', pixels(span * lines.length + 23));
      drawStrings(stage, lines, width, span, sag);
      for (const [i, control] of controls.entries())
        control.style.top = pixels((i + 0.53) * span);
    }
  }
  function rowAt(x, y, link) {
    const index = link
      ? Number(link.dataset.row)
      : lab
        ? 0
        : clamp(Math.floor(y / span), 0, lines.length - 1);
    return lines[index];
  }
  function draw(dt, run, wait, reduced) {
    let moving = false;
    if (run && !wait) elapsed += dt;
    for (const [row, line] of lines.entries()) {
      const { entries, track } = line;
      const n = entries.length;
      if (!n) continue;
      if (
        lab &&
        run &&
        !wait &&
        n > 1 &&
        elapsed > next &&
        !track.hold &&
        track.target === null
      ) {
        track.seek(round(track.position) + 1, false, 5.85);
        next = elapsed + 5.45;
      }
      const active = track.tick(dt, !lab && !reduced);
      moving = active || moving;
      if (
        dt > 0 &&
        !active &&
        (lab || wait || !run) &&
        line.at === track.position &&
        line.angle === track.swing
      )
        continue;
      line.at = track.position;
      line.angle = track.swing;
      if (lab) {
        const idx = wrap(round(track.position), n);
        if (idx !== activeIndex) {
          entries[activeIndex]?.removeAttribute('data-current');
          activeIndex = idx;
          entries[idx].setAttribute('data-current', '');
          select(entries[idx], idx);
        }
        light.style.opacity = String(
          0.81 - 0.47 * Math.abs(sin(track.position * Math.PI)),
        );
        const shift = -track.position * unit * 0.82;
        chain.style.transform =
          'translate3d(' + pixels(wrap(shift, 52) - 52) + ',0,0)';
        roller.style.transform =
          'translate3d(' + pixels(wrap(shift, 26) - 26) + ',0,0)';
      }
      for (const [i, link] of entries.entries()) {
        const d = nearest(i - track.position, n);
        const { x, scale, opacity } = placeOnLine(d, n, unit, lab);
        const half = width / 2;
        if (abs(x) > half + unit * 0.64) {
          if (!link.hasAttribute('data-out')) {
            link.setAttribute('data-out', '');
            link.style.transform = 'translate3d(-200vw,0,0)';
          }
          continue;
        }
        link.removeAttribute('data-out');
        let y,
          turn = 0;
        if (lab) {
          const height = ((unit * 2) / 3) * scale;
          y = station - height * 0.914;
          link.style.zIndex = String(20 - round(abs(d) * 2));
          link.style.transform =
            'translate3d(' +
            pixels(x + half) +
            ',' +
            pixels(y) +
            ',0) translateX(-50%) scale(' +
            scale.toFixed(4) +
            ')';
          // The captions move with the pallet, always below the full-size belt.
          labels.get(link).style.transform =
            'translateY(' + pixels((1 / scale - 1) * (railHeight + 19)) + ')';
          link.style.opacity = String(
            opacity * (0.57 + 0.43 * Math.exp(-0.68 * d * d)),
          );
        } else {
          const k = ordinal.get(link);
          const f = 1 - (x / half) ** 2;
          const wave = sin(k * 2.36);
          y = row * span + 24 + sag * f;
          turn =
            3.2 * wave +
            1.35 * cos(k * 5) +
            1.65 * sin(0.98 * elapsed + k) +
            track.swing * (1 + 0.19 * sin(k)) +
            (0.55 * track.angular) / 12;
          link.style.transform =
            'translate3d(' +
            pixels(x + half) +
            ',' +
            pixels(y) +
            ',0) translateX(-50%) rotate(' +
            turn.toFixed(2) +
            'deg)';
          link.style.opacity = String(opacity);
        }
        link.style.pointerEvents = opacity < 0.13 ? 'none' : '';
      }
    }
    return moving;
  }
  function center(link, instant = false) {
    const line = lines[Number(link.dataset.row)];
    if (!line) return;
    const { entries, track } = line;
    const i = entries.indexOf(link);
    if (i < 0) return;
    track.seek(
      track.position + nearest(i - track.position, entries.length),
      instant,
    );
    next = elapsed + 4.55;
  }
  function step(index, amount, instant) {
    const line = lines[index];
    if (!line || line.entries.length === 1) return;
    const { entries, track } = line;
    const position = track.target ?? track.position;
    const target =
      amount > 0
        ? Math.floor(position + 0.025) + 1
        : Math.ceil(position - 0.025) - 1;
    track.seek(target, instant);
    next = elapsed + 4.55;
    return entries[wrap(target, entries.length)];
  }
  return {
    draw,
    reset,
    resize,
    center,
    step,
    stop(reduced) {
      for (const { track } of lines) {
        track.stop();
        if (reduced) track.swing = 0;
      }
    },
    index: (link) => Number(link.dataset.row),
    grab(x, y, link) {
      const row = rowAt(x, y, link);
      if (!row || row.entries.length < 2) return;
      const { track } = row;
      track.grab();
      return {
        move(dx, dy, dt) {
          track.move(-dx / (unit * (lab ? 0.86 : 1)), dt);
        },
        release(idle, reduced) {
          track.release(idle, lab || reduced, reduced);
          if (reduced) track.swing = track.angular = 0;
          next = elapsed + 4.55;
        },
      };
    },
  };
}
