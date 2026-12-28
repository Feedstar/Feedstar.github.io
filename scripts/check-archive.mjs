import assert from 'node:assert/strict';
import { bodies, assignStars, starGroup } from '../src/lib/archive/sky.mjs';
import { pageShape } from '../src/lib/archive/paper.mjs';
import {
  Track,
  nearest,
  wrap,
  lineCount,
  placeOnLine,
} from '../src/lib/archive/motion.mjs';
import {
  shell,
  project,
  orbitView,
  positions,
  occlusions,
  startAngle,
  startTilt,
} from '../src/lib/archive/orbit.mjs';

assert(bodies.length >= 5);
const ids = Array.from({ length: 250 }, (_, i) => 'document-' + i);
const assigned = assignStars(ids);
for (let n = 1; n <= ids.length; n++) {
  const styles = assignStars(ids.slice(0, n));
  assert.deepEqual(
    styles,
    assigned.slice(0, n),
    'later additions cannot reassign existing stars',
  );
  const counts = bodies.map((k) => styles.filter((s) => s === k).length);
  assert(Math.max(...counts) - Math.min(...counts) <= 1);
  const groups = [];
  for (let i = 0; i < n; i++) {
    const { first, end, group } = starGroup(i, n);
    assert(i >= first && i < end && end - first <= 8);
    if (i === first) {
      assert.equal(group, groups.length);
      groups.push(end - first);
    }
  }
  assert.equal(
    groups.reduce((x, y) => x + y, 0),
    n,
  );
  assert(Math.max(...groups) - Math.min(...groups) <= 1);
}
assert.notDeepEqual(
  assigned.slice(0, 7),
  assigned.slice(7, 14),
  'shuffle the next group',
);
assert.deepEqual([1, 5, 6, 10, 30, 31].map(lineCount), [1, 1, 2, 2, 3, 3]);

// Fling the same distance at different event and display rates.
function coast(hz) {
  const t = new Track(4.05);
  t.grab();
  for (let i = 0; i < hz / 2; i++) t.move(2 / hz, 1 / hz);
  const speed = t.velocity;
  t.release(0, false);
  for (let i = 0; i < hz; i++) t.tick(1 / hz, true);
  assert(t.position > 1.44 && t.position < 1.51);
  assert(Math.abs(t.swing) < 0.5);
  const stop = t.position;
  t.grab();
  t.tick(0.02, true);
  assert.equal(stop, t.position);
  t.move(-0.08, 0.02);
  t.release(0.5, false);
  t.tick(0.02);
  assert(Math.abs(t.position - (stop - 0.08)) < 0.001);
  return [speed, stop];
}
const reference = coast(60);
function travel(hz) {
  const belt = new Track();
  for (let i = 0; i < hz * 3; i++) belt.tick(1 / hz, false, 0.2);
  const at = belt.position;
  assert(at > 0.56 && at < 0.6);
  for (let i = 0; i < hz; i++) belt.tick(1 / hz);
  assert(belt.position - at < 0.01 && belt.cruise === 0);
  belt.tick(1 / hz, false, -0.15);
  const before = belt.position;
  belt.grab();
  for (let i = 0; i < hz; i++) belt.tick(1 / hz, true, -0.15);
  assert.equal(belt.position, before);
  return at;
}
const cruise = travel(60);
// The clip leads the motion. The free edge catches up after braking,
// even though no more input events are arriving.
for (const sign of [-1, 1]) {
  const sheet = new Track(4.05);
  sheet.grab();
  for (let i = 0; i < 14; i++) {
    sheet.move(sign * 0.1, 1 / 60);
    sheet.tick(1 / 60, true);
  }
  assert(sheet.swing * sign < -4 && Math.abs(sheet.curl) < 0.5);
  sheet.release(0, false);
  for (let i = 0; i < 15; i++) sheet.tick(1 / 60, true);
  assert(sheet.angular * sign > 0 && sheet.curl * sign > 1);
  for (let i = 0; i < 300; i++) sheet.tick(1 / 60, true);
  assert.equal(sheet.tick(1 / 60, true), false);
  assert.equal(sheet.curl, 0);
}
for (let i = 0; i < 30; i++) {
  for (const bend of [-1.25, 0, 1.25]) {
    const { x, y } = pageShape(i, i * 0.37, -4.8 * bend, bend);
    assert.equal(x(0.5, 0), 0.5);
    assert.equal(y(0.5, 0), 0);
    if (bend) assert((x(0.5, 1) - 0.5) * Math.sign(bend) > 0.08);
    assert(
      (y(0, 1) + y(1, 1)) / 2 < y(0.5, 1),
      'The loose corners should lift',
    );
    for (let u = 0; u <= 1; u += 1 / 16)
      for (let v = 0; v <= 1; v += 1 / 16) {
        assert(
          x(u, v) >= -0.2 && x(u, v) <= 1.2 && y(u, v) >= 0 && y(u, v) <= 1.04,
        );
        if (u > 0) assert(x(u, v) > x(u - 1 / 16, v));
        if (v > 0) assert(y(u, v) > y(u, v - 1 / 16));
      }
  }
}
for (const hz of [30, 90, 120, 144]) {
  assert(Math.abs(travel(hz) - cruise) < 0.0001);
  const result = coast(hz);
  assert(result.every((v, i) => Math.abs(v - reference[i]) < 0.0001));
}
const drive = new Track();
drive.position = 29;
drive.seek(30);
for (let i = 0; i < 96; i++) drive.tick(1 / 60);
assert.equal(wrap(drive.position, 30), 0);
assert.equal(nearest(-29, 30), 1);
for (const n of [2, 3, 7, 10, 30, 47]) {
  const a = placeOnLine(nearest(n / 2 - 0.00001, n), n, 460, true);
  const b = placeOnLine(nearest(n / 2 + 0.00001, n), n, 460, true);
  assert(
    a.opacity < 0.001 && b.opacity < 0.001,
    'wrap only outside the visible run',
  );
  assert(a.x > 0 && b.x < 0);
}
assert(project(0, 0, 0, 0).perspective > project(Math.PI, 0, 0, 0).perspective);
let samples = 0;
for (const [w, h, width, height] of [
  [305, 620, 103, 65],
  [390, 640, 109, 62],
  [768, 530, 143, 58],
  [1280, 490, 201, 56],
  [1600, 722, 250, 63],
]) {
  const view = orbitView(w, h);
  for (let n = 1; n <= 8; n++) {
    const sites = shell(n).map((a, i) => ({
      ...a,
      labelWidth: width,
      labelHeight: height - (i % 2 ? 17 : 0),
    }));
    for (let i = 0; i < 360; i++) {
      const spin = startAngle + (i * Math.PI) / 180;
      const pts = positions(
        sites,
        view,
        spin,
        startTilt + 0.99 * Math.sin((Math.PI * i) / 180),
        i * 0.02,
      );
      occlusions(pts);
      assert(pts.some((p) => p.alpha === 1 && p.caption === 1));
      for (let j = 0; j < n; j++) {
        const p = pts[j];
        assert(p.x >= width / 2 && p.x <= w - width / 2);
        assert(
          p.y >= p.diameter * 0.32 &&
            p.y + p.diameter * 0.32 + 2 * p.offset <= h + 0.1,
        );
        assert(
          p.alpha >= 0 && p.alpha <= 1 && p.caption >= 0 && p.caption <= 1,
        );
        if (i === 0 && n === 7)
          assert(
            p.alpha * p.caption > 0.65,
            'All seven titles available on entry at ' + w,
          );
        if (p.alpha * p.caption < 0.5) continue;
        for (let m = 0; m < j; m++) {
          const b = pts[m];
          if (b.alpha * b.caption < 0.5) continue;
          const dx = Math.abs(p.x - b.x);
          const dy = Math.abs(
            p.y +
              p.diameter * 0.32 +
              p.offset -
              (b.y + b.diameter * 0.32 + b.offset),
          );
          assert(
            dx >= width * 0.94 || dy >= p.offset + b.offset - 1,
            'Two legible titles collide',
          );
        }
      }
      samples++;
    }
  }
}
console.log(
  'PASS: balanced stellar assignment, wrap, inertial motion, paper flex and',
  samples,
  'sphere projections.',
);
