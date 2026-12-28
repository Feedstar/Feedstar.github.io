import {
  clamp,
  lineCount,
  nearest,
  placeOnLine,
  Track,
  wrap,
} from './motion.mjs';
import { paperSheet } from './paper.mjs';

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
  link.querySelector('.entry-info').append(svg);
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
  const sheets = new Map();
  let lines = [],
    width,
    unit,
    span,
    sag,
    station,
    railHeight,
    activeIndex = -1;
  if (!lab) {
    const watch =
      window.IntersectionObserver &&
      new IntersectionObserver(
        (records) => {
          for (const entry of records)
            sheets.get(entry.target).observe(entry.isIntersecting);
        },
        { rootMargin: '40px' },
      );
    links.forEach((link, i) => {
      printTraces(link, i);
      sheets.set(link, paperSheet(link));
      watch?.observe(link);
    });
  }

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
      return {
        track,
        entries,
        elapsed: 0,
        rest: 0,
        frozen: false,
        speed: lab ? 1 / 5.45 : [0.146, -0.116, 0.133][row],
      };
    });
    for (const [i, container] of controls.entries()) {
      container.hidden = !(lines[i]?.entries.length > 1);
    }
    activeIndex = -1;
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
      stage.style.setProperty('--paper-width', pixels(cardWidth));
      // Measure once per layout so long titles, font substitution and
      // text zoom all leave space for the lifted corners.
      const small = width <= 720;
      const titleHeight = max(
        64,
        ...Array.from(labels.values(), (label) => label.offsetHeight),
      );
      const height = Math.ceil(
        cardWidth * 0.515 + (small ? 15 : 19) + titleHeight + 34,
      );
      span = height + sag + 31;
      stage.style.setProperty('--paper-height', pixels(height));
      stage.style.setProperty('--length', pixels(span * lines.length + 23));
      for (const sheet of sheets.values())
        sheet.resize(cardWidth, height, small);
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
  function draw(dt, run, wait, reduced, hover, focus) {
    let moving = false;
    for (const [row, line] of lines.entries()) {
      const { entries, track } = line;
      const n = entries.length;
      if (!n) continue;
      if (line.frozen && !run && dt > 0) continue;
      if (run) line.frozen = false;
      const reading = lab
        ? wait
        : entries.includes(hover) || entries.includes(focus);
      if (run && !reading) line.elapsed += dt;
      line.rest = max(0, line.rest - dt);
      const auto = run && !reading && n > 1 && !line.rest;
      const active = track.tick(dt, !lab && !reduced, auto ? line.speed : 0);
      moving = active || moving || (run && line.rest > 0);
      if (
        dt > 0 &&
        !active &&
        (lab || reading || !run) &&
        line.at === track.position &&
        line.angle === track.swing &&
        line.bend === track.curl
      )
        continue;
      line.at = track.position;
      line.angle = track.swing;
      line.bend = track.curl;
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
            sheets.get(link)?.hide();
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
          const sheet = sheets.get(link);
          const k = sheet.index;
          const f = 1 - (x / half) ** 2;
          const wave = sin(k * 2.36);
          y = row * span + 24 + sag * f;
          turn =
            2.35 * wave +
            0.85 * cos(k * 5) +
            1.12 * sin(0.98 * line.elapsed + k) +
            track.swing * (0.68 + 0.09 * sin(k));
          link.style.transform =
            'translate3d(' +
            pixels(x + half) +
            ',' +
            pixels(y) +
            ',0) translateX(-50%) rotate(' +
            turn.toFixed(2) +
            'deg)';
          link.style.opacity = String(opacity);
          sheet.draw(
            line.elapsed,
            track,
            dt === 0 || (!active && (reading || !run)),
          );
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
    line.frozen = false;
    line.rest = 2;
  }
  function step(index, amount, instant) {
    const line = lines[index];
    if (!line || line.entries.length === 1) return;
    const { entries, track } = line;
    const position = track.target ?? track.position;
    const target = lab
      ? round(position) + amount
      : amount > 0
        ? Math.floor(position + 0.025) + 1
        : Math.ceil(position - 0.025) - 1;
    track.seek(target, instant);
    line.frozen = false;
    line.rest = 2;
    return entries[wrap(target, entries.length)];
  }
  return {
    draw,
    hide() {
      for (const sheet of sheets.values()) sheet.hide();
    },
    reset,
    resize,
    center,
    step,
    stop(reduced) {
      for (const line of lines) {
        const { track } = line;
        line.frozen = true;
        track.stop();
        if (reduced) track.swing = track.curl = 0;
      }
    },
    index: (link) => Number(link.dataset.row),
    grab(x, y, link) {
      const row = rowAt(x, y, link);
      if (!row || row.entries.length < 2) return;
      const { track } = row;
      row.frozen = false;
      track.grab();
      return {
        move(dx, dy, dt) {
          track.move(-dx / (unit * (lab ? 0.86 : 1)), dt);
        },
        release(idle, reduced) {
          track.release(idle, lab || reduced, reduced);
          if (reduced)
            track.swing = track.angular = track.curl = track.curlSpeed = 0;
          row.rest = 2;
        },
      };
    },
  };
}
