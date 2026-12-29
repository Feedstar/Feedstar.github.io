import {
  clamp,
  lineCount,
  nearest,
  noteTracks,
  placeOnLine,
  Track,
  wrap,
} from './motion.mjs';

const { abs, sin, round, min, max } = Math;
const pixels = (x) => x.toFixed(2) + 'px';
function drawStrings(stage, lines, width, height, sag, pin) {
  const ropes = stage.querySelectorAll('.strings path');
  for (const [i, rope] of ropes.entries()) {
    rope.style.display = i < lines.length ? '' : 'none';
    const y = i * height + pin;
    rope.setAttribute(
      'd',
      `M0 ${y} Q${width / 2} ${y + sag * 2} ${width} ${y}`,
    );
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
  let lines = [],
    width,
    unit,
    span,
    sag,
    station,
    railHeight,
    activeIndex = -1;

  function reset(items) {
    const count = lab ? 1 : lineCount(items.length);
    lines = Array.from({ length: count }, (_, row) => {
      const entries = items.slice(
        Math.round((row * items.length) / count),
        Math.round(((row + 1) * items.length) / count),
      );
      const track = new Track(lab ? 5.42 : 4.05);
      if (!lab && (row === 1 || entries.length === 2)) track.position = 0.5;
      for (const link of entries) {
        link.dataset.row = row;
        if (!lab) noteTracks.set(link, track);
      }
      return {
        track,
        entries,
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
      // Same 3:2 artwork and typography as the home page. The pin on
      // the mesh sits 14% down the canvas, with the title outside it.
      const cardWidth =
        width < 650
          ? clamp(width * 0.625, 200, 270)
          : clamp(width * 0.207, 234, 356);
      unit = cardWidth * (width < 650 ? 1.035 : 1.095);
      sag = clamp(width * 0.018, 10, 33);
      stage.style.setProperty('--paper-width', pixels(cardWidth));
      const artHeight = (cardWidth * 2) / 3;
      const titleHeight = max(
        ...Array.from(labels.values(), (label) => label.offsetHeight),
      );
      span = Math.ceil(
        artHeight + titleHeight + sag + clamp(width * 0.012, 16, 26),
      );
      stage.style.setProperty('--length', pixels(span * lines.length));
      drawStrings(stage, lines, width, span, sag, artHeight * 0.14);
      for (const [i, control] of controls.entries())
        control.style.top = pixels(i * span + artHeight / 2);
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
      line.rest = max(0, line.rest - dt);
      const auto = run && !reading && n > 1 && !line.rest;
      const active = track.tick(dt, !lab && !reduced, auto ? line.speed : 0);
      moving = active || moving || (run && line.rest > 0);
      if (dt > 0 && line.at === track.position) continue;
      line.at = track.position;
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
        if (lab) {
          const height = ((unit * 2) / 3) * scale;
          const y = station - height * 0.914;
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
          const y = row * span + sag * (1 - (x / half) ** 2);
          link.style.transform =
            'translate3d(' +
            pixels(x + half) +
            ',' +
            pixels(y) +
            ',0) translateX(-50%)';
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
