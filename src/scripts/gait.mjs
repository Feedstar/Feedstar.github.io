// Kinematic drawing only. The stance foot moves at belt speed, then clears
// the ground in swing. The knee follows from the two segment lengths.
const { sin, cos, sqrt, atan2, PI } = Math;
const tau = PI * 2;
function gait(phase) {
  const stride = 1,
    cycle = 0.61;
  const sway = 0.031 * sin(tau * (phase + 0.119));
  const height = 0.865 - 0.024 * cos(2 * tau * (phase - 0.048));
  const upper = 0.434,
    lower = 0.432;
  const rise = sin(tau * phase);
  const pelvis = [0, height, sway];
  const trunk = [0.052, height + 0.485, sway * 0.54];
  function side(s) {
    const progress = (phase + (s > 0 ? 0.5 : 0)) % 1;
    const foot = (progress - cycle) / (1 - cycle);
    const swing = Math.min(1, Math.max(0, foot));
    const x =
      stride * (cycle * 0.5 - progress + swing * swing * (3 - 2 * swing));
    const lift = 0.173 * sin(PI * swing) ** 2;
    const roll = -0.295 * sin(PI * swing) * sin(2 * PI * swing);
    const hip = [0.034 * s * rise, height, s * 0.106 + sway];
    const ankle = [x, 0.093 + lift, s * 0.106];
    const dx = ankle[0] - hip[0],
      dy = ankle[1] - hip[1],
      dz = ankle[2] - hip[2];
    const span = Math.hypot(dx, dy, dz),
      proj = Math.hypot(dx, dy);
    const f = (upper ** 2 - lower ** 2 + span ** 2) / (2 * span ** 2);
    const b = sqrt(Math.max(0, upper ** 2 - (f * span) ** 2)) / proj;
    const knee = [
      hip[0] + dx * f - dy * b,
      height + dy * f + dx * b,
      hip[2] + dz * f,
    ];
    const toe = [
      x + 0.156 * cos(roll) + 0.055 * sin(roll),
      0.035 + lift + 0.156 * sin(roll),
      ankle[2],
    ];
    const heel = [
      x - 0.071 * cos(roll),
      0.035 + lift - 0.071 * sin(roll),
      ankle[2],
    ];
    const shoulder = [
      trunk[0] - 0.049 * s * rise,
      trunk[1],
      s * 0.218 + trunk[2],
    ];
    const a = -0.63 * cos(tau * (progress - 0.069)) - 0.263;
    const elbow = [
      shoulder[0] + 0.312 * sin(a),
      shoulder[1] - 0.312 * cos(a),
      s * 0.263 + sway,
    ];
    const wrist = [
      elbow[0] + 0.251 * sin(a + 0.568),
      elbow[1] - 0.251 * cos(a + 0.568),
      s * 0.224 + sway,
    ];
    const hand = [
      wrist[0] + 0.112 * sin(a + 0.568),
      wrist[1] - 0.112 * cos(a + 0.568),
      wrist[2],
    ];
    return {
      hip,
      knee,
      ankle,
      heel,
      toe,
      shoulder,
      elbow,
      wrist,
      hand,
      ground: !swing || swing === 1,
    };
  }
  return { pelvis, trunk, legs: [side(-1), side(1)] };
}
export function showGait(canvas) {
  const host = canvas.parentElement,
    ctx = canvas.getContext('2d');
  if (!ctx) return;
  const button = host.querySelector('button'),
    root = document.documentElement,
    reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0,
    visible = false,
    paused,
    clock = 0.142,
    last = 0,
    tx = 0,
    turn = 0,
    bounds = 0,
    theme;
  let color, secondary, foreground, surface, dim, border, mode;
  const footprints = Array.from({ length: 120 }, (_, i) =>
    gait(i / 120).legs.map((leg) => leg.ankle),
  );
  const point = ([x, y, z]) => {
    const yaw = 0.567 + turn,
      depth = -x * sin(yaw) + z * cos(yaw),
      d = 154 * (1 + depth * 0.046);
    return [203 + (x * cos(yaw) + z * sin(yaw)) * d, 301 - y * d + depth * 23];
  };
  function path(pts, c, w = 1) {
    ctx.beginPath();
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }
  function ball(p, r, c = foreground, fill = surface, line = 1.3) {
    const [x, y] = point(p);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = line;
    ctx.strokeStyle = c;
    ctx.stroke();
    if (mode === 2) {
      ctx.beginPath();
      ctx.fillStyle = c;
      ctx.moveTo(x - r * 2.36, y);
      ctx.lineTo(x + r * 2.36, y);
      ctx.lineTo(x, y + 0.87 * r);
      ctx.moveTo(x, y - r * 2.36);
      ctx.lineTo(x, y + r * 2.36);
      ctx.lineTo(x + 0.71 * r, y);
      ctx.fill();
    } else if (r > 3) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, 0.312 * r, 0, tau);
      ctx.fill();
    }
  }
  function line(a, b, c, w) {
    path([point(a), point(b)], c, w);
  }
  function bone(a, b, size, c) {
    const [x, y] = point(a),
      [u, v] = point(b);
    if (mode === 2) {
      path(
        [
          [x, y],
          [u, v],
        ],
        c,
        1.4,
      );
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(atan2(v - y, u - x));
    const len = Math.hypot(u - x, v - y);
    ctx.beginPath();
    for (const [s, f] of [
      [0, 0.68],
      [0.19, 1],
      [0.71, 0.78],
      [1, 0.32],
      [1, -0.39],
      [0.74, -0.72],
      [0.22, -1],
      [0, -0.59],
    ])
      ctx.lineTo(len * s, size * f);
    ctx.closePath();
    ctx.strokeStyle = c;
    ctx.lineWidth = 1.37;
    if (mode === 0) {
      const tint = ctx.createLinearGradient(0, -size, 0, size);
      tint.addColorStop(0, c);
      tint.addColorStop(0.42, foreground);
      tint.addColorStop(0.84, c);
      tint.addColorStop(1, dim);
      ctx.fillStyle = tint;
    } else ctx.fillStyle = surface;
    ctx.fill();
    ctx.stroke();
    path(
      [
        [len * 0.21, -size * 0.17],
        [len * 0.7, -size * 0.17],
      ],
      mode === 0 ? surface : c,
      1.9,
    );
    ctx.restore();
  }
  function draw() {
    const p = clock % 1,
      s = gait(p);
    const { pelvis: hip, trunk: chest, legs } = s;
    ctx.clearRect(0, 0, 400, 348);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.save();
    ctx.globalAlpha = 0.61;
    for (let i = -3; i <= 3; i++)
      line([-1.04, 0, i * 0.18], [1.04, 0, i * 0.18], border, 1);
    for (let i = -5; i <= 6; i++) {
      const x = (i - ((p * 5) % 1)) * 0.2;
      line([x, 0, -0.54], [x, 0, 0.54], border, 1);
    }
    if (mode === 1) {
      ctx.setLineDash([4, 6]);
      for (const p of [chest, hip, legs[1].knee]) {
        const y = point(p)[1];
        path(
          [
            [28, y],
            [375, y],
          ],
          color,
          0.83,
        );
      }
      ctx.setLineDash([]);
    }
    ctx.restore();
    for (const j of [0, 1]) {
      path(
        Array.from({ length: 52 }, (_, i) =>
          point(footprints[(Math.floor(p * 120) + 120 - i) % 120][j]),
        ),
        j ? color : secondary,
        1.3,
      );
    }
    function limb(k, upper) {
      let {
        hip,
        knee,
        ankle,
        heel,
        toe,
        shoulder,
        elbow,
        wrist,
        hand,
        ground,
      } = legs[k];
      const c = k ? color : secondary;
      ctx.save();
      ctx.globalAlpha = k ? 1 : 0.74;
      if (upper) {
        bone(shoulder, elbow, 8, c);
        bone(elbow, wrist, 7, c);
        bone(wrist, hand, 6, c);
        ball(shoulder, mode === 2 ? 3.8 : 9, c);
        ball(elbow, mode === 2 ? 3.5 : 6.3, c);
        ball(wrist, 3.5, c);
      } else {
        if (ground) {
          ctx.globalAlpha = 0.28;
          line([heel[0], 0, heel[2]], [toe[0], 0, toe[2]], c, 6);
          ctx.globalAlpha = 1;
        }
        bone(hip, knee, 10, c);
        bone(knee, ankle, 8, c);
        path([point(heel), point(ankle), point(toe)], c, 2);
        line(heel, toe, c, mode === 2 ? 1.5 : 6.5);
        ball(hip, mode === 2 ? 3 : 8, c);
        ball(knee, mode === 2 ? 3.45 : 7.6, c);
        ball(ankle, mode === 2 ? 2.95 : 5.68, c);
      }
      ctx.restore();
    }
    limb(0, true);
    limb(0, false);
    bone(legs[0].hip, legs[1].hip, 10, foreground);
    const middle = [0.03, hip[1] + 0.192, hip[2]];
    bone(hip, middle, 13, dim);
    bone(middle, chest, 25, foreground);
    bone(legs[0].shoulder, legs[1].shoulder, 10, dim);
    ball(middle, 4, dim);
    const head = [0.107, chest[1] + 0.193, chest[2]];
    bone(chest, head, 7, dim);
    ball(
      head,
      mode === 2 ? 12 : 17,
      foreground,
      mode === 0 ? foreground : surface,
    );
    const [hx, hy] = point(head);
    path(
      [
        [hx - 2, hy - 1],
        [hx + 12, hy - 2],
      ],
      mode === 0 ? surface : color,
      mode === 2 ? 2 : 6.4,
    );
    path(
      [
        [hx + 6, hy - 1],
        [hx + 10, hy - 1],
      ],
      color,
      2.1,
    );
    limb(1, false);
    limb(1, true);
  }
  function render(now) {
    frame = 0;
    if (!visible || document.hidden || paused) return;
    if (!last || now - last > 40) {
      const dt = last ? Math.min(0.075, (now - last) / 1000) : 0;
      last = now;
      clock += dt * 0.782;
      turn += (tx - turn) * (1 - Math.exp(-dt * 6));
      draw();
    }
    frame = requestAnimationFrame(render);
  }
  function update() {
    cancelAnimationFrame(frame);
    last = 0;
    button.title = paused ? '播放步态示意' : '暂停步态示意';
    button.setAttribute('aria-label', button.title);
    host.dataset.paused = String(paused);
    if (visible) draw();
    if (
      !paused &&
      visible &&
      !document.hidden &&
      !document.querySelector('dialog[open]')
    )
      frame = requestAnimationFrame(render);
  }
  function settings() {
    const styles = getComputedStyle(root);
    const get = (k) => styles.getPropertyValue('--' + k).trim();
    color = get('accent');
    secondary = get('secondary');
    foreground = get('fg');
    surface = get('bg');
    dim = get('muted');
    border = get('line');
    mode = ['bloom', 'resonance', 'eclipse'].indexOf(root.dataset.world);
    if (theme !== root.dataset.lite) {
      theme = root.dataset.lite;
      paused = reduced.matches || theme === 'true';
    }
    update();
  }
  function resize() {
    const w = canvas.clientWidth;
    if (w === bounds || !w) return;
    bounds = w;
    canvas.width = Math.min(864, w * Math.min(2, devicePixelRatio || 1));
    canvas.height = Math.round((canvas.width * 348) / 400);
    ctx.setTransform(canvas.width / 400, 0, 0, canvas.width / 400, 0, 0);
    update();
  }
  button.addEventListener('click', () => {
    paused = !paused;
    update();
  });
  canvas.addEventListener('pointermove', (e) => {
    tx = 0.94 * (e.offsetX / canvas.clientWidth - 0.5);
  });
  canvas.addEventListener('pointerleave', () => {
    tx = 0;
  });
  window.addEventListener('feedstar:change', settings);
  reduced.addEventListener('change', () => {
    theme = null;
    settings();
  });
  document.addEventListener('visibilitychange', update);
  window.addEventListener('pagehide', () => cancelAnimationFrame(frame));
  window.addEventListener('pageshow', update);
  const observer = new MutationObserver(update);
  for (const dialog of document.querySelectorAll('dialog'))
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  settings();
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize);
  resize();
  if ('IntersectionObserver' in window)
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      update();
    }).observe(canvas);
  else {
    visible = true;
    update();
  }
}
