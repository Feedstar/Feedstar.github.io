import { draw, rows, sample } from '../lib/grasp.mjs';
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const player = $('.play-toggle'),
  time = $('#time'),
  caption = player.querySelector('span'),
  hero = $('.grasp-demo');
const reduce = matchMedia('(prefers-reduced-motion:reduce)');
const set = (id, attr, v) => {
  const el = document.getElementById(id);
  if (attr === 'text') el.textContent = v;
  else el.setAttribute(attr, v);
};
let t = 10000,
  run = 0,
  frame = null,
  last = 0;
$('#download').addEventListener('click', () => {
  const csv = [
    'mu,time_ms,cube_x_mm,cube_y_mm,cube_z_mm,normal_force_sum_N,shoulder_rad,elbow_rad,wrist_rad,left_grip_m,right_grip_m',
  ];
  for (const preset of [0, 1]) {
    for (let ms = 0; ms <= 10000; ms += 20) {
      const r = sample(rows[preset], ms);
      csv.push(
        [
          preset ? 0 : 0.8,
          ms,
          ...r.slice(6, 9).map((v) => (v / 10).toFixed(1)),
          (r[9] / 1000).toFixed(3),
          ...r.slice(1, 6).map((v) => (v / 1e5).toFixed(5)),
        ].join(','),
      );
    }
  }
  const a = document.createElement('a');
  const file = URL.createObjectURL(
    new Blob([csv.join('\r\n')], { type: 'text/csv;charset=utf-8' }),
  );
  a.href = file;
  a.download = 'feedstar-07-grasp.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(file), 5000);
});
const phases = [
  [0, 0],
  [1350, 720],
  [1670, 3950],
  [2400, 4200],
  [2860, 5960],
  [4510, 6660],
  [5080, 10000],
];
const mapTime = (value, from, to) => {
  const idx = phases.findIndex((p) => p[from] >= value);
  if (idx < 0) return phases.at(-1)[to];
  if (idx === 0) return 0;
  const a = phases[idx - 1],
    b = phases[idx];
  return a[to] + ((value - a[from]) / (b[from] - a[from])) * (b[to] - a[to]);
};
function display() {
  const row = sample(rows[run], t);
  draw(row, set);
  const z = +(row[8] / 10).toFixed(1);
  const phase =
    t < 1000
      ? '对准中'
      : t < 4000
        ? '已对准'
        : t < 4170
          ? '闭合中'
          : t <= 6000
            ? '已夹紧'
            : t < 6650
              ? '抬升中'
              : '抬升后';
  const seconds = (t / 1000).toFixed(2);
  $('#height').textContent = z;
  $('#moment').textContent = phase;
  $('#time+output').textContent = seconds + ' s';
  time.value = String(t);
  time.style.setProperty('--fill', t / 100 + '%');
  time.setAttribute(
    'aria-valuetext',
    seconds + ' 秒，' + phase + '，方块中心高度 ' + z + ' 毫米',
  );
  $('#trail').style.display = run ? 'none' : '';
  $('#r-desc').textContent =
    (run ? '无摩擦' : '有摩擦') +
    '，' +
    phase +
    '，方块中心高度 ' +
    z +
    ' 毫米。' +
    (run ? '' : '虚线标出抬升时的轨迹。');
}
function feedback() {
  $('#feedback').textContent =
    (run ? '无摩擦' : '有摩擦') + '，' + time.getAttribute('aria-valuetext');
}
function stop(announce = false) {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  player.classList.remove('is-playing');
  caption.textContent = reduce.matches
    ? t >= 10000
      ? '逐步回放'
      : '下一步'
    : t >= 10000 || t === 0
      ? '回放抓取'
      : '继续回放';
  if (announce) feedback();
}
function tick(now) {
  t = mapTime(now - last, 0, 1);
  display();
  if (t >= 10000) stop(true);
  else frame = requestAnimationFrame(tick);
}
function toggle() {
  if (frame !== null) return stop(true);
  if (reduce.matches) {
    t = [0, 4000, 6000, 6100, 10000].find((v) => v > t) ?? 0;
    display();
    stop(true);
    return;
  }
  if (t >= 10000) t = 0;
  last = performance.now() - mapTime(t, 1, 0);
  caption.textContent = '暂停回放';
  player.classList.add('is-playing');
  frame = requestAnimationFrame(tick);
}
player.addEventListener('click', toggle);
time.addEventListener('input', () => {
  t = Number(time.value);
  stop();
  display();
});
time.addEventListener('change', feedback);

function pick(n) {
  run = n;
  const liveLink = $('[data-grasp-live]');
  if (liveLink)
    liveLink.href =
      '/lab/arm-contact/' + (run ? '?case=b' : '') + '#experiment';
  all('[data-mu]').forEach((el) =>
    el.setAttribute('aria-pressed', String(Number(el.dataset.mu) === n)),
  );
  stop();
  display();
  feedback();
}
all('[data-mu]').forEach((el) =>
  el.addEventListener('click', () => pick(+el.dataset.mu)),
);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
});
window.addEventListener('pagehide', () => stop());
reduce.addEventListener('change', () => stop());
if ('IntersectionObserver' in window)
  new IntersectionObserver(
    ([s]) => {
      if (!s.isIntersecting) stop();
    },
    { threshold: 0 },
  ).observe(hero);
stop();
display();
hero.removeAttribute('data-waiting');
