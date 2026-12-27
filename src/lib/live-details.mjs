// Instrument scales and the visible hardware live in site group 2. Sites have
// no mass, cannot collide, and cannot obstruct a rangefinder. All dimensions
// below are in metres in the coordinate frame of the named body.
const vec = (values) => values.map((v) => +v.toFixed(6)).join(' ');
const around = (n, fn) =>
  Array.from({ length: n }, (_, i) => fn((i * Math.PI * 2) / n)).join('');
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const steel = '.59 .66 .7',
  carbon = '.095 .115 .14',
  amber = '1 .63 .21',
  lamp = '.96 .89 .59';
const site = (shape, attributes, color) =>
  '\n      <site group="2" type="' +
  shape +
  '" ' +
  attributes +
  ' rgba="' +
  color +
  ' 1"/>';
const block = (x, y, z, a, b, c, color) =>
  site(
    'box',
    'pos="' + vec([x, y, z]) + '" size="' + vec([a, b, c]) + '"',
    color,
  );
const shaft = (a, b, r, color) =>
  site(
    'cylinder',
    'fromto="' + vec([...a, ...b]) + '" size="' + r + '"',
    color,
  );
const plate = (x, y, z, r, h, color) =>
  shaft([x, y, z - h], [x, y, z + h], r, color);
const axle = (x, y, z, r, h, color) =>
  shaft([x, y - h, z], [x, y + h, z], r, color);
const boltCircle = (x, y, z, r, n, size) =>
  around(n, (t) =>
    plate(
      x + r * Math.cos(t),
      y + r * Math.sin(t),
      z,
      size,
      size * 0.34,
      steel,
    ),
  );
const cap = (y, z, r) =>
  axle(0, 0, z, r, y, carbon) +
  axle(0, 0, z, r * 0.72, y + 0.002, steel) +
  axle(0, 0, z, r * 0.29, y + 0.004, carbon);

function arc(angleMin, angleMax, r, origin, accent, target) {
  const point = (i, d) => [
    d * Math.sin(i / 10),
    0,
    origin + d * Math.cos(i / 10),
  ];
  return repeat(angleMax - angleMin + 1, (n) => {
    const i = n + angleMin;
    const main = i === target;
    const len = main ? 0.088 : i % 5 === 0 ? 0.064 : 0.034;
    return (
      shaft(
        point(i, r - len),
        point(i, r),
        main ? 0.011 : 0.006,
        main ? amber : i % 5 === 0 ? accent : steel,
      ) +
      (i === angleMax ? '' : shaft(point(i, r), point(i + 1, r), 0.004, accent))
    );
  });
}

export function instrumentDetails(scene, id, palette) {
  const { paint, metal } = palette;
  function mount(name, sites) {
    const where = name
      ? new RegExp('<body name="' + name + '"[^>]*>')
      : /<worldbody>/;
    if (!where.test(scene)) throw Error('Missing mount ' + name);
    scene = scene.replace(where, (match) => match + sites);
  }
  const fixed = (sites) => mount(null, sites);
  // Restrict shadow and MSAA allocations on devices that support native GL.
  scene = scene
    .replace(
      '<visual>',
      '<visual>\n    <quality shadowsize="1024" numslices="24" numstacks="12" offsamples="2"/>',
    )
    .replace('<rgba haze=', '<rgba rangefinder=".35 1 .65 1" haze=')
    .replace('<global azimuth=', '<global linewidth="2.5" azimuth=')
    .replace(
      '<headlight ambient=".52 .54 .61" diffuse=".66 .69 .72" specular=".29 .28 .26"/>',
      '<headlight ambient=".42 .46 .52" diffuse=".72 .73 .78" specular=".46 .45 .41"/>',
    );
  if (id === 'pendulum') {
    // Reference marks span ±0.9 rad at 0.1 rad intervals about the hinge.
    scene = scene
      .replace(
        'center="0 0 .87" extent="1.95"',
        'center="0 0 .9" extent="2.16"',
      )
      .replace(
        'azimuth="113" elevation="-17"',
        'azimuth="103" elevation="-12"',
      );
    const point = (i, d) => [
      d * Math.sin(i / 10),
      0,
      1.7 - d * Math.cos(i / 10),
    ];
    fixed(
      plate(0, 0.18, 0.022, 0.202, 0.02, carbon) +
        plate(0, 0.18, 0.074, 0.127, 0.012, steel) +
        plate(0, 0.18, 0.105, 0.055, 0.024, carbon) +
        boltCircle(0, 0.18, 0.073, 0.155, 6, 0.01) +
        axle(0, 0, 1.7, 0.061, 0.046, carbon) +
        axle(0, -0.1, 1.7, 0.051, 0.024, paint) +
        axle(0, -0.126, 1.7, 0.03, 0.006, steel) +
        repeat(19, (n) => {
          const i = n - 9,
            r = 1.2;
          return (
            shaft(
              point(i, r - (i % 5 ? 0.031 : 0.069)),
              point(i, r),
              i ? 0.005 : 0.009,
              i ? metal : amber,
            ) +
            (i === 9 ? '' : shaft(point(i, r), point(i + 1, r), 0.004, paint))
          );
        }),
    );
    mount(
      'pendulum',
      plate(0, 0, -0.904, 0.038, 0.023, carbon) +
        plate(0, 0, -0.878, 0.04, 0.006, steel),
    );
  }
  if (id === 'actuator') {
    scene = scene.replace(
      'center="0.12 0 .60" extent="1.45"',
      'center=".21 0 .65" extent="1.64"',
    );
    fixed(
      plate(0, 0, 0.028, 0.257, 0.025, carbon) +
        plate(0, 0, 0.176, 0.244, 0.013, steel) +
        plate(0, 0, 0.21, 0.175, 0.013, carbon) +
        boltCircle(0, 0, 0.204, 0.202, 6, 0.013) +
        axle(0, 0, 0.3, 0.112, 0.11, carbon) +
        axle(0, 0, 0.3, 0.085, 0.117, paint) +
        cap(0.121, 0.3, 0.064) +
        arc(-2, 11, 1.076, 0.3, paint, 6),
    );
    mount(
      'arm',
      shaft([0, 0, 0.113], [0, 0, 0.175], 0.046, metal) +
        shaft([0, 0, 0.742], [0, 0, 0.785], 0.046, carbon) +
        axle(0, 0, 0.9, 0.037, 0.077, carbon) +
        axle(0, 0, 0.9, 0.019, 0.08, steel),
    );
  }
  if (id === 'contact') {
    fixed(
      block(0, 0.192, 0.004, 1.17, 0.009, 0.004, steel) +
        block(0, -0.334, 0.004, 1.17, 0.007, 0.004, steel) +
        repeat(8, (n) =>
          block(n * 0.25 - 0.875, -0.285, 0.004, 0.004, 0.025, 0.003, metal),
        ) +
        block(-1, 0, 0.004, 0.004, 0.16, 0.002, amber),
    );
    mount(
      'block',
      block(0, 0, -0.116, 0.151, 0.151, 0.018, carbon) +
        block(0, -0.151, 0.004, 0.009, 0.002, 0.087, carbon) +
        block(0, 0.151, 0.004, 0.009, 0.002, 0.087, carbon) +
        block(0, 0, 0.151, 0.008, 0.128, 0.001, carbon) +
        repeat(4, (i) =>
          plate(
            ((i % 2) - 0.5) * 0.216,
            (Math.floor(i / 2) - 0.5) * 0.218,
            0.151,
            0.012,
            0.0015,
            steel,
          ),
        ),
    );
  }
  if (id.startsWith('arm-') || id === 'inverse-kinematics') {
    scene = scene.replace(
      'rgba="0.8 0.6 0.3 1"/>\n  </asset>',
      'rgba=".94 .55 .16 1" specular=".72" shininess=".42"/>\n  </asset>',
    );
    fixed(
      plate(0, 0, 0.03, 0.146, 0.003, paint) +
        plate(0, 0, 0.056, 0.107, 0.009, steel) +
        plate(0, 0, 0.067, 0.094, 0.009, carbon) +
        boltCircle(0, 0, 0.057, 0.123, 8, 0.008) +
        block(0.58176, 0, 0.068, 0.141, 0.131, 0.003, paint) +
        block(0.58176, -0.131, 0.035, 0.042, 0.001, 0.008, steel) +
        repeat(4, (i) =>
          plate(
            0.58176 + ((i % 2) - 0.5) * 0.222,
            (Math.floor(i / 2) - 0.5) * 0.205,
            0.08,
            0.007,
            0.001,
            steel,
          ),
        ) +
        repeat(2, (i) =>
          block(
            0.58176,
            0,
            0.0802,
            i ? 0.055 : 0.0007,
            i ? 0.0007 : 0.055,
            0.00015,
            paint,
          ),
        ),
    );
    mount(
      'turntable',
      plate(0, 0, 0.028, 0.077, 0.008, carbon) +
        plate(0, 0, 0.132, 0.076, 0.004, steel),
    );
    mount(
      'upper_arm',
      cap(0.069, 0, 0.031) +
        shaft([0, 0, 0.076], [0, 0, 0.318], 0.021, carbon) +
        repeat(2, (i) =>
          block(0, 0, i ? 0.307 : 0.092, 0.023, 0.055, 0.007, steel),
        ),
    );
    mount(
      'forearm',
      cap(0.059, 0, 0.025) +
        shaft([0, 0, 0.069], [0, 0, 0.083], 0.035, paint) +
        shaft([0, 0, 0.29], [0, 0, 0.309], 0.035, carbon) +
        shaft([0, -0.033, 0.105], [0, -0.033, 0.224], 0.003, steel),
    );
    mount(
      'wrist',
      cap(0.044, 0, 0.026) +
        block(0.045, 0, 0.042, 0.001, 0.086, 0.008, carbon) +
        block(-0.045, 0, 0.042, 0.001, 0.086, 0.008, carbon) +
        block(0, 0, 0.066, 0.026, 0.09, 0.0028, steel),
    );
    for (const [name, sign] of [
      ['left_finger', 1],
      ['right_finger', -1],
    ]) {
      mount(
        name,
        block(0, 0, 0.018, 0.017, 0.011, 0.015, steel) +
          block(0, sign * 0.0105, 0.072, 0.012, 0.001, 0.003, paint),
      );
    }
    if (id === 'arm-sensors') {
      // A stationary scale beside the tool at the final pose.
      fixed(
        repeat(8, (n) =>
          block(
            0.416,
            -0.23,
            0.56 + n * 0.02,
            n % 5 ? 0.012 : 0.024,
            0.002,
            0.0017,
            n % 5 ? steel : paint,
          ),
        ),
      );
    }
  }
  if (id === 'linkage') {
    fixed(
      repeat(
        2,
        (i) =>
          plate(0.65 * i, 0, 0.087, 0.058, 0.016, steel) +
          plate(0.65 * i, 0, 0.18, 0.047, 0.014, carbon),
      ) +
        repeat(4, (i) =>
          plate(
            i % 2 ? 0.715 : -0.065,
            i > 1 ? 0.084 : -0.084,
            0.07,
            0.01,
            0.003,
            steel,
          ),
        ) +
        block(0.325, -0.12, 0.039, 0.413, 0.001, 0.004, paint),
    );
    for (const arm of ['input', 'follower']) {
      mount(
        arm,
        plate(0, 0, 0.007, 0.047, 0.03, carbon) +
          plate(0, 0, 0.04, 0.028, 0.006, steel) +
          plate(0, 0, 0.047, 0.014, 0.002, paint) +
          plate(0, 0.32, 0, 0.039, 0.03, carbon) +
          plate(0, 0.32, 0.034, 0.025, 0.007, arm === 'input' ? paint : amber) +
          plate(0, 0.32, 0.043, 0.014, 0.003, metal),
      );
    }
    mount(
      'coupler',
      plate(0.65, 0, 0.03, 0.014, 0.02, steel) +
        plate(0.325, 0, 0, 0.029, 0.028, paint),
    );
  }
  if (id === 'tendon') {
    scene = scene.replace('width="0.004"', 'width="0.007"');
    fixed(
      block(0, 0, 0.053, 0.804, 0.099, 0.046, carbon) +
        block(0, 0, 0.11, 0.852, 0.046, 0.003, paint) +
        plate(0, 0, 0.165, 0.067, 0.044, steel) +
        plate(0, 0, 0.392, 0.102, 0.009, carbon) +
        plate(0, 0, 0.404, 0.04, 0.014, steel) +
        boltCircle(0, 0, 0.402, 0.074, 6, 0.007) +
        repeat(13, (n) =>
          block(
            0.2 + n * 0.04,
            -0.077,
            0.099,
            0.002,
            n % 5 ? 0.008 : 0.02,
            0.002,
            n % 5 ? steel : paint,
          ),
        ),
    );
    for (const arm of ['driver', 'load']) {
      mount(
        arm,
        plate(0, 0, 0.063, 0.029, 0.011, carbon) +
          plate(0, 0, 0.076, 0.018, 0.003, steel) +
          block(0, 0, -0.2, 0.045, 0.071, 0.011, steel) +
          block(0, -0.084, -0.2, 0.004, 0.02, 0.014, lamp),
      );
    }
  }
  if (id === 'scanner') {
    fixed(
      plate(0, 0, 0.108, 0.059, 0.044, steel) +
        plate(0, 0, 0.061, 0.124, 0.01, paint) +
        boltCircle(0, 0, 0.082, 0.096, 6, 0.011) +
        block(1.457, 0, 0.2, 0.003, 0.505, 0.024, paint) +
        plate(0.6, 0.62, 0.332, 0.151, 0.018, carbon) +
        block(0.85, -0.6, 0.33, 0.181, 0.081, 0.019, carbon) +
        block(0.79, -0.235, 0.003, 0.67, 0.0025, 0.002, metal) +
        repeat(14, (i) =>
          block(
            0.12 + i * 0.1,
            -0.26,
            0.004,
            0.003,
            i % 5 ? 0.018 : 0.035,
            0.002,
            i % 5 ? steel : paint,
          ),
        ) +
        repeat(2, (i) =>
          block(i ? 1.46 : 0.68, -0.268, 0.006, 0.007, 0.043, 0.002, amber),
        ),
    );
    mount(
      'obstacle',
      block(0, 0, 0.132, 0.121, 0.141, 0.018, carbon) +
        block(0, 0, -0.157, 0.121, 0.141, 0.018, carbon),
    );
    mount(
      'scanner',
      plate(0, 0, 0.061, 0.058, 0.008, carbon) +
        plate(0, 0, 0.071, 0.038, 0.005, steel) +
        block(0.117, 0, 0, 0.003, 0.019, 0.019, carbon) +
        block(0.121, 0, 0, 0.002, 0.009, 0.009, lamp),
    );
  }
  return scene;
}
