import {
  move,
  group,
  turnX,
  turnY,
  turnZ,
  scale,
  rgb,
  each,
  tau,
  sin,
  cos,
} from '../vignettes/geometry.mjs';

// Split the girdle into alternating triangular facets. Matching texture
// coordinates at the edges let a single photograph continue into the cut.
function gem(g, outline, bevel, depth, map, satellite = false) {
  const core = outline.map(([x, y]) => [
    x * (1 - bevel[0]),
    y * (1 - bevel[1]),
    depth,
  ]);
  const outer = outline.map(([x, y], i) => [x, y, (i % 2) * 0.009]);
  const seams = outer.map(([x, y], i) => {
    const b = outer[(i + 1) % outer.length];
    const k = 0.48 + 0.126 * sin(5.9 * i);
    return [
      (x + (b[0] - x) * k) * 0.968,
      (y + (b[1] - y) * k) * 0.97,
      0.067 + 0.045 * sin(8.267 * i),
    ];
  });
  const lip = core.map(([x, y, z]) => [x * 0.986, y * 0.986, z]);
  const material = (k, i) => [
    0.8 + 0.19 * sin(i * 7.4),
    0.95 - 0.13 * cos(3 * i),
    1,
    satellite ? 6 : k,
  ];
  const face = (points, finish) =>
    g.polygon(points, finish, null, points.map(map));
  face(lip, material(5, 0));
  for (let i = 0; i < core.length; i++) {
    const j = (i + 1) % core.length;
    const a = core[i],
      b = core[j],
      c = outer[j],
      d = outer[i],
      e = seams[i];
    face([a, lip[i], lip[j], b], [0.59, 0.79, 0.92, 0.76]);
    face([a, d, e], material(5.4, i));
    face([a, e, b], material(5.4, i + 2));
    face([e, c, b], material(5.4, i + 1));
    face([d, [0, 0, -depth * 1.7], c], material(5.4, i - 1));
    const f = d.map((v, k) => (k === 2 ? v + 0.016 : v * 0.991));
    const h = c.map((v, k) => (k === 2 ? v + 0.016 : v * 0.991));
    face([d, c, h, f], [0.74, 0.92, 1, 0.63]);
  }
}

function shard(g) {
  each(5, (_i, t) => {
    const a = [0.53 * cos(t), 0.24, 0.53 * sin(t)],
      b = [0.53 * cos(t + tau / 5), 0.24, 0.53 * sin(t + tau / 5)];
    const c = [a[0] * 0.92, -0.43, a[2] * 0.92],
      d = [b[0] * 0.92, -0.43, b[2] * 0.92];
    g.polygon([a, b, d, c], [0.81, 1, 1, 6]);
    g.polygon([b, a, [0.06, 1.18, 0]], [1, 0.75, 1, 6]);
    g.polygon([c, d, [0, -0.88, 0]], [0.66, 0.91, 1, 6]);
  });
}
function optics({ mesh, shade }) {
  const rods = Array.from({ length: 5 }, (_, i) =>
    mesh((g) => {
      const points = [
        [-0.244, -0.596],
        [-0.154, -0.708],
        [0.239, -0.665],
        [0.239, 0.622],
        [0.128, 0.712],
        [-0.244, 0.664],
      ];
      gem(g, points, [0.116, 0.107], 0.142, ([x, y]) => [
        (i + 0.5 + x / 0.49) / 5,
        0.5 - y / 1.237,
      ]);
    }),
  );
  return ({ time, phase, x, y, slide, power }, paper) => {
    const t = time + phase;
    const wave = 1 - 0.86 * Math.min(1, power);
    const base = group(
      turnY(-0.156 * x + 0.038 * sin(t)),
      turnX(0.147 * y),
      turnZ(0.031 * sin(t * 0.91)),
      scale(1 + 0.016 * power - 0.066 * Math.abs(slide)),
    );
    for (let i = 0; i < 5; i++) {
      const a = t * 2.08 - i * 1.025;
      const rise = sin(a) * 0.134 * wave + slide * (i - 2) * 0.081;
      shade((i - 2) * 0.518, -0.894, 0.311, 0.057, paper ? 0.29 : 0.7);
      rods[i](
        group(
          base,
          move((i - 2) * 0.518, rise, 0.117 * cos(a) * wave),
          turnY(0.25 * sin(a - 0.65) * wave + slide * 0.49),
          turnX(0.094 * sin(a + 1) * wave),
        ),
      );
    }
  };
}
function floating(stage) {
  const { mesh, shade, world } = stage;
  const solar = world === 2;
  const stone = mesh(shard);
  const path = solar
    ? mesh((g) => {
        const point = (t) => [1.38 * cos(t), 0.835 * sin(t), 0];
        each(60, (_, t) =>
          g.rod(point(t), point(t + tau / 60), 0.0041, rgb(0xf4b84b, 0.44), 5),
        );
      })
    : null;
  return ({ index }) => {
    const center = mesh((g) => {
      const n = 8 + (index % 3) * 2;
      const polygon = solar
        ? Array.from({ length: n }, (_, i) => {
            const a = (tau * (i + 0.5)) / n;
            return [1.201 * cos(a), 0.824 * sin(a)];
          })
        : [
            [
              [-1.289, -0.104],
              [-0.813, -0.774],
              [0.616, -0.756],
              [1.256, -0.38],
              [1.229, 0.36],
              [0.806, 0.781],
              [-0.576, 0.764],
              [-1.182, 0.394],
            ],
            [
              [-1.237, -0.452],
              [-0.742, -0.79],
              [0.922, -0.706],
              [1.247, -0.054],
              [0.99, 0.682],
              [0.464, 0.782],
              [-0.995, 0.729],
              [-1.255, 0.258],
            ],
            [
              [-1.29, -0.149],
              [-0.875, -0.678],
              [0.574, -0.788],
              [1.27, -0.34],
              [1.19, 0.469],
              [0.843, 0.623],
              [-0.746, 0.822],
              [-1.194, 0.557],
            ],
            [
              [-1.299, -0.023],
              [-0.751, -0.776],
              [0.808, -0.716],
              [1.297, 0.084],
              [0.83, 0.779],
              [-0.826, 0.751],
            ],
          ][index % 4];
      gem(
        g,
        polygon,
        solar ? [0.14, 0.172] : [0.159, 0.176],
        0.292,
        ([u, v]) => [0.5 + u / 2.234, 0.5 - v / 1.377],
      );
    });
    function draw({ time, phase, x, y, slide, power }, paper) {
      const t = time + phase;
      const lift = sin(t * 1.41) * 0.063;
      const turn = sin(t * 0.93) * 0.166 - x * 0.276 + slide * 0.74;
      const m = group(
        move(0, lift, 0.028),
        turnZ(0.042 * sin(t * 1.22) + 0.03 * x),
        turnX(0.082 * cos(t * 0.74) + 0.22 * y),
        turnY(turn),
        scale(0.938 + 0.074 * power),
      );
      shade(0, -0.854, 1.08 - lift, 0.083, paper ? 0.174 : 0.64);
      if (solar) path(group(turnZ(sin(0.63 * t) * 0.27), move(0, 0, -0.39)));
      center(m);
      each(solar ? 7 : 5, (i, p) => {
        const a = p + 0.29 * t + 0.26 * slide;
        const side = solar ? 1.362 : 1.319;
        const k = (solar ? 0.058 : 0.068) + 0.039 * sin(3.4 * p + t * 0.61);
        stone(
          group(
            move(side * cos(a), 0.841 * sin(a), 0.27 * sin(a + 0.2)),
            turnZ(a + sin(t + p) * 0.61),
            turnX(0.58 * cos(t + p)),
            turnY(1.63 * t + p),
            scale(k * (1 + 0.27 * power)),
          ),
        );
      });
    }
    return { draw, close: center.close };
  };
}
export function make(stage) {
  let mount;
  if (stage.world === 1) {
    const draw = optics(stage);
    mount = () => ({ draw });
  } else mount = floating(stage);
  return (data) => {
    const photo = stage.texture(data.image);
    const gem = mount(data);
    return {
      draw(frame, paper) {
        photo.use();
        gem.draw(frame, paper);
      },
      close() {
        photo.close();
        gem.close?.();
      },
    };
  };
}
