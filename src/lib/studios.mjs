// Server-only MJCF. Each entry supplies physical geoms, measurement sites,
// a reproducible keyframe and one controlled change. Site group 2 is reserved
// for purely visual trim. It must be safe to strip before compilation.
const X = '1 0 0',
  Y = '0 1 0',
  Z = '0 0 1',
  UP = '0 0 0';
const gold = '.96 .58 .19',
  dark = '.107 .145 .18',
  red = '.97 .27 .115',
  cobalt = '.25 .53 .88';
const fmt = (n) => Number(n.toFixed(7));
const pos = (...v) => v.map(fmt).join(' ');
const at = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('\n');
const sides = (fn) => [-1, 1].map(fn).join('\n');
const xyz = (x, z = 0, y = 0) => pos(x, y, z);
const rgba = (c) => (c ? ` rgba="${c} 1"` : '');
const site = (type, p, size, c, opt = '') =>
  `<site group="2" type="${type}" pos="${p}" size="${size}"${rgba(c)}${opt ? ' ' + opt : ''}/>`;
const dot = (p, r = 0.014, c = gold) => site('sphere', p, r, c);
const plate = (p, s, c, opt) => site('box', p, s, c, opt);
const cap = (p, s, c, opt) => site('cylinder', p, s, c, opt);
const pin = (p, r = 0.007) =>
  `<site name="${p[0]}" pos="${p[1]}" size="${r}" rgba="${gold} 1"/>`;
const axisY = 'zaxis="0 1 0"';
const rot = (a) => `euler="0 ${fmt(a)} 0"`;
const hz = (name, axis = Y, extra = '') =>
  `<joint name="${name}" axis="${axis}" ${extra}/>`;
const slide = (name, axis = X, extra = '') =>
  `<joint name="${name}" type="slide" axis="${axis}" ${extra}/>`;
const geom = (type, p, size, c, attrs = '') =>
  `<geom type="${type}" pos="${p}" size="${size}"${rgba(c)} ${attrs}/>`;
const box = (p, s, c, attrs) => geom('box', p, s, c, attrs);
const disk = (p, s, c, attrs) => geom('cylinder', p, s, c, attrs);
const bar = (a, b, r, c, extra = '') =>
  `<geom type="cylinder" fromto="${a} ${b}" size="${r}"${rgba(c)} ${extra}/>`;
const jointSensors = (...names) =>
  names
    .map(
      (j) =>
        `<jointpos name="${j}_pos" joint="${j}"/><jointvel name="${j}_vel" joint="${j}"/>`,
    )
    .join('\n');
const tendon = (a, b, r = 0.008, c = gold) =>
  `<spatial width="${r}" rgba="${c} 1"><site site="${a}"/><site site="${b}"/></spatial>`;
const track = (
  w,
  y,
  z,
  ticks,
) => `${box(xyz(0, z, y), pos(w, 0.103, 0.041), dark)}
${sides((i) => bar(xyz(-w, z + 0.038, y + i * 0.067), xyz(w, z + 0.038, y + i * 0.067), 0.014))}
${at(ticks + 1, (i) => plate(xyz(w * ((i * 2) / ticks - 1), z, y - 0.104), pos(0.002, 0.002, i % 5 ? 0.011 : 0.026), i % 5 ? ' .58 .68 .73' : gold))}`;
const stand = (
  x,
  z,
  paint,
  y = 0.14,
) => `${box(xyz(x, 0.031, y), '.148 .158 .03', dark)}
${box(xyz(x, z * 0.5, y), pos(0.038, z * 0.32 < 0.06 ? 0.03 : 0.045, z * 0.5), paint)}
${bar(xyz(x, z, y + 0.075), xyz(x, z, -0.039), 0.045, dark)}
${cap(xyz(x, z, -0.041), '.031 .006', gold, axisY)}`;
const stud = (p, c = gold) => cap(p, '.022 .007', c, axisY);
const arc = (x, y, z, r, start, step, n) =>
  at(n, (i) => {
    const a = start + i * step;
    return plate(
      xyz(x + r * Math.sin(a), z - r * Math.cos(a), y),
      pos(0.003, 0.006, i % 5 ? 0.009 : 0.019),
      i % 5 ? '.59 .69 .76' : gold,
      rot(-a),
    );
  });

function oscillators(alt, { paint }, twin) {
  const span = twin ? 0.85 : 0.65;
  const blocks = twin ? [-1, 1] : [0];
  const k = twin ? 36 : alt ? 64 : 16;
  const origin = (i) => (twin ? i * 0.34 : 0);
  const cart = (i) => {
    const n = i === 1 ? 'right' : 'left';
    return `<body name="${n}_cart" pos="${xyz(origin(i), 0.201)}">
 ${slide(n, X, `stiffness="${k}"`)}
 ${box(UP, ' .096 .103 .066', i === 1 ? gold : paint, 'mass="1"')}
 ${plate('0 0 -.051', '.102 .105 .013', dark)}
 ${plate('0 -.104 0', '.004 .002 .043', dark)}
 ${sides((j) => stud(xyz(j * 0.065, 0.015, -0.102), dark))}
 ${pin([n + '_in', '-.096 0 0'])}
 ${pin([n + '_out', '.096 0 0'])}
 </body>`;
  };
  return {
    center: '0 0 .17',
    extent: span * 2.05,
    view: '105 -18',
    integrator: 'RK4',
    body: `${track(span, 0, 0.081, twin ? 34 : 26)}
 ${(twin ? [-1, 1] : [-1])
   .map(
     (i) => `
 ${box(xyz(i * (span - 0.018), 0.189), '.019 .103 .107', dark)}
 ${pin([i === 1 ? 'end' : 'start', xyz(i * (span - 0.035), 0.201)])}
 ${cap(xyz(i * (span - 0.046), 0.201), '.048 .021', paint, 'zaxis="1 0 0"')}`,
   )
   .join('\n')}
 ${blocks.map(cart).join('\n')}`,
    tendon:
      tendon('start', 'left_in', 0.012) +
      (twin
        ? `${tendon('right_out', 'end', 0.012)}${tendon('left_out', 'right_in', 0.015, red)}
 <fixed name="link" stiffness="${alt ? 14 : 4}" springlength="0"><joint joint="left" coef="-1"/><joint joint="right" coef="1"/></fixed>`
        : ''),
    sensors: twin ? jointSensors('left', 'right') : jointSensors('left'),
    key: twin ? 'qpos="-.19 0"' : 'qpos=".36"',
  };
}
function doublePendulum(alt, { paint }) {
  const link = (name, c) => `${hz(name)}
 ${box('0 0 -.21', '.019 .012 .21', c, 'mass=".12"')}
 ${disk('0 0 -.42', '.052 .024', gold, axisY + ' mass=".37"')}
 ${stud('0 -.025 -.42', dark)}
 ${plate('0 -.012 -.21', '.004 .002 .135', dark)}`;
  return {
    center: '0 0 .94',
    extent: 1.87,
    view: '96 -9',
    dt: 0.001,
    integrator: 'RK4',
    body: `${stand(0, 0.94, dark, 0.2)}
 <body name="first" pos="0 0 .94">
 ${link('base', paint)}
 <body name="second" pos="0 -.05 -.42">
 ${link('elbow', '.86 .89 .86')}
 ${pin(['tip', '0 0 -.42'])}
 </body></body>
 ${arc(0, 0.17, 0.94, 0.848, -0.94, 0.094, 21)}`,
    sensors:
      jointSensors('base', 'elbow') +
      '<framepos name="tip_xyz" objtype="site" objname="tip"/>',
    key: `qpos="${alt ? 2.405 : 2.4} -.42"`,
  };
}
function inertia(alt, { paint }) {
  const r = alt ? 0.275 : 0.09;
  return {
    center: '0 0 .414',
    extent: 1.03,
    view: '107 -13',
    integrator: 'RK4',
    body: `${stand(0, 0.43, paint)}
 <body name="balance" pos="0 0 .43">
 ${hz('axle')}
 ${disk(UP, '.325 .028', dark, axisY + ' mass=".4"')}
 ${cap('0 -.03 0', '.303 .003', paint, axisY)}
 ${plate('0 -.035 0', '.026 .003 .29', dark)}
 ${sides(
   (i) => `
 ${disk(xyz(0, i * r, -0.06), '.039 .025', gold, axisY + ' mass=".5"')}
 ${stud(xyz(0, i * r, -0.085), dark)}`,
 )}
 ${plate('-.178 -.038 0', '.118 .002 .008', gold)}
 ${dot('-.272 -.038 0')}
 </body>
 ${arc(0, 0.033, 0.43, 0.35, 0, Math.PI / 12, 24)}`,
    actuator: '<motor name="push" joint="axle"/>',
    sensors: jointSensors('axle'),
    key: 'qpos="0" ctrl=".08"',
  };
}
function gyro(alt, { paint }) {
  const tilt = 1.12;
  return {
    center: '0 0 .55',
    extent: 1.34,
    view: '111 -18',
    integrator: 'RK4',
    dt: 0.001,
    body: `${disk('0 0 .034', '.19 .034', dark)}
 ${disk('0 0 .219', '.034 .18', paint)}
 ${disk('0 0 .4', '.063 .03', dark)}
 ${dot('0 0 .43', 0.029)}
 <body name="spindle" pos="0 0 .43">
 <joint name="pivot" type="ball"/>
 ${disk('0 0 .23', '.016 .23', null, 'mass=".055"')}
 ${disk('0 0 .31', '.184 .039', gold, 'mass="1.2"')}
 ${cap('0 0 .35', '.158 .003', paint)}
 ${plate('0 .09 .354', '.008 .063 .003', dark)}
 ${cap('0 0 .458', '.029 .022', dark)}
 ${pin(['end', '0 0 .48'], 0.019)}
 </body>
 ${at(24, (i) => dot(pos(0.377 * Math.cos((i * Math.PI) / 12), 0.377 * Math.sin((i * Math.PI) / 12), 0.008), i % 6 ? 0.006 : 0.012, i % 6 ? paint : gold))}`,
    sensors:
      '<framepos name="end_xyz" objtype="site" objname="end"/><ballangvel name="omega" joint="pivot"/>',
    key: `qpos="${pos(Math.cos(tilt / 2), 0, Math.sin(tilt / 2), 0)}" qvel="0 0 ${alt ? 84 : 35}"`,
  };
}
function cartpole(alt, { paint }) {
  return {
    center: '0 0 .5',
    extent: 1.64,
    view: '104 -15',
    integrator: 'RK4',
    body: `${sides((i) => stand(0.72 * i, 0.91, dark, 0.18))}
 ${track(0.72, 0.139, 0.846, 24)}
 <body name="crane" pos="0 0 .828">
 ${slide('cart', X, `damping="${alt ? 5 : 0.08}"`)}
 ${box('0 .065 .062', '.101 .112 .064', paint, 'mass="1"')}
 ${cap('0 -.041 0', '.047 .012', dark, axisY)}
 <body name="pendulum" pos="0 -.07 0">
 ${hz('sway', Y, 'damping=".005"')}
 ${bar(UP, '0 0 -.59', 0.014, null, 'mass=".06"')}
 ${geom('sphere', '0 0 -.59', '.074', gold, 'mass=".62"')}
 ${stud('0 -.012 0')}
 </body></body>
 ${plate('0 0 .006', '.004 .15 .005', gold)}`,
    sensors: jointSensors('cart', 'sway'),
    key: 'qpos="0 .84"',
  };
}
function torqueLimit(alt, { paint }) {
  const lim = alt ? 9 : 2;
  return {
    center: '.188 0 .44',
    extent: 1.13,
    view: '102 -14',
    integrator: 'RK4',
    body: `${stand(0, 0.63, dark)}
 ${arc(0, 0.073, 0.63, 0.531, 0, 0.10472, 16)}
 <body name="boom" pos="0 0 .63">
 ${hz('lift', '0 -1 0', 'damping=".18"')}
 ${box('0 0 -.235', '.029 .024 .235', paint, 'mass=".2"')}
 ${disk('0 0 -.47', '.064 .058', gold, axisY + ' mass=".9"')}
 ${stud('0 -.059 -.47', dark)}
 </body>
 ${dot('.47 0 .63', 0.02, red)}`,
    actuator: `<position name="servo" joint="lift" kp="45" kv="4" forcerange="-${lim} ${lim}"/>`,
    sensors:
      jointSensors('lift') + '<actuatorfrc name="torque" actuator="servo"/>',
    key: 'qpos="0" ctrl="1.570796327"',
  };
}

function gearing(alt, { paint }) {
  const ratio = alt ? 3 : 2;
  const r = 0.398 / (ratio + 1);
  function wheel(n, x, r, z, c, phase) {
    const t = (Math.PI * r) / (2 * z);
    return `<body name="${n}_gear" pos="${xyz(x, 0.37)}">
 ${hz(n)}
 ${disk(UP, pos(r - t, 0.032), c, axisY + ' mass=".42"')}
 ${cap('0 -.033 0', pos(0.72 * r, 0.003), dark, axisY)}
 ${at(z, (i) => {
   const a = ((i + phase) * 2 * Math.PI) / z;
   return plate(
     xyz(r * Math.cos(a), r * Math.sin(a)),
     pos(t * 1.36, 0.031, t * 0.93),
     c,
     rot(-a),
   );
 })}
 ${plate(xyz(0, 0.44 * r, -0.038), pos(0.008, 0.002, 0.43 * r), '.972 .96 .898')}
 ${stud('0 -.036 0', gold)}
 </body>`;
  }
  return {
    center: '0 0 .374',
    extent: 0.98,
    view: '103 -13',
    body: `${box('0 .084 .346', '.436 .026 .345', dark)}
 ${box('0 .036 .02', '.46 .158 .02', paint)}
 ${wheel('input', r - 0.398, r, 10, paint, 0)}
 ${wheel('output', r, r * ratio, 10 * ratio, gold, 0.5)}`,
    equality: `<joint joint1="output" joint2="input" polycoef="0 ${-1 / ratio} 0 0 0" solref=".008 1"/>`,
    actuator:
      '<position name="command" joint="input" kp="2.4" kv=".62" forcerange="-2 2"/>',
    sensors: jointSensors('input', 'output'),
    key: 'qpos="0 0" ctrl="6.283185307"',
  };
}
function differential(alt, { paint }) {
  const assembly = (s) => {
    const n = s > 0 ? 'left' : 'right';
    return `<body name="${n}_tire" pos="${xyz(0, 0, 0.138 * s)}">
 ${hz(n)}
 ${disk(UP, '.078 .019', dark, axisY + ' mass=".18" contype="1" conaffinity="1" friction="1.2 .002 .0001"')}
 ${cap(xyz(0, 0, 0.02 * s), '.053 .004', paint, axisY)}
 ${plate(xyz(0, 0.027, 0.025 * s), '.008 .002 .027', gold)}
 ${stud(xyz(0, 0, 0.026 * s), dark)}
 </body>`;
  };
  return {
    center: '.057 .182 .08',
    extent: 1.27,
    view: '102 -54',
    dt: 0.001,
    ground: true,
    option: 'cone="elliptic" impratio="4"',
    body: `<body name="rover" pos="-.4 0 .078">
 <freejoint/>
 ${box('-.031 0 .015', '.135 .107 .029', paint, 'mass=".83"')}
 ${geom('sphere', '-.137 0 -.05', '.028', dark, 'mass=".05" contype="1" conaffinity="1" priority="1" friction=".018 .001 .0001"')}
 ${sides((i) => cap(xyz(-0.018, 0.046, i * 0.08), '.012 .006', gold))}
 ${plate('-.068 0 .058', '.067 .078 .015', dark)}
 ${at(5, (i) => plate(xyz(-0.108 + i * 0.02, 0.074), '.004 .062 .002', gold))}
 ${cap('.072 0 .068', '.032 .026', dark)}
 ${dot('.095 0 .085', 0.017, red)}
 ${assembly(1)}${assembly(-1)}
 </body>
 ${at(13, (i) => plate(xyz(-0.5 + i * 0.1, 0.001, -0.197), '.003 .027 .001', i % 5 ? paint : gold))}`,
    actuator: ['left', 'right']
      .map(
        (n) =>
          `<position name="${n}_motor" joint="${n}" kp=".32" kv=".22" forcerange="-.24 .24"/>`,
      )
      .join(''),
    sensors:
      '<framepos name="xyz" objtype="xbody" objname="rover"/><framequat name="orientation" objtype="xbody" objname="rover"/>' +
      jointSensors('left', 'right'),
    key: `qpos="-.4 0 .078 1 0 0 0 0 0" ctrl="${alt ? '8 16' : '12 12'}"`,
  };
}
function reactionWheel(alt, { paint }) {
  return {
    center: '0 0 .17',
    extent: 0.88,
    view: '118 -44',
    integrator: 'RK4',
    body: `${disk('0 0 .052', '.151 .052', dark)}
 <body name="table" pos="0 0 .147">
 ${hz('base', Z)}
 ${disk(UP, '.3 .041', paint, 'mass="1"')}
 ${plate('.231 0 .042', '.067 .012 .004', dark)}
 ${at(12, (i) => dot(pos(0.28 * Math.cos((i * Math.PI) / 6), 0.28 * Math.sin((i * Math.PI) / 6), 0.045), 0.009, i === 0 ? red : '.8 .88 .89'))}
 <body name="rotor" pos="0 0 .089">
 ${hz('relative', Z)}
 ${disk(UP, '.18 .038', dark, `mass="${alt ? 2 : 0.5}"`)}
 ${plate('.104 0 .04', '.067 .01 .003', gold)}
 ${cap('0 0 .043', '.036 .012', gold)}
 </body></body>
 ${plate('.351 0 .01', '.039 .01 .009', gold)}`,
    actuator: '<velocity name="wheel" joint="relative" kv=".09"/>',
    sensors: jointSensors('base', 'relative'),
    key: 'qpos="0 0" ctrl="5"',
  };
}
function hoist(alt, { paint }) {
  const nd = alt ? 2 : 1;
  const x = alt ? -0.128 : -0.06;
  const fixed = `${disk('0 0 .998', '.061 .033', paint, axisY)}
 ${stud('0 -.038 .998', dark)}`;
  return {
    center: '0 0 .6',
    extent: 1.34,
    view: '102 -12',
    body: `${sides((s) => box(xyz(0.34 * s, 0.58, 0.1), '.024 .042 .58', dark))}
 ${box('0 .06 1.132', '.385 .094 .026', paint)}
 ${box('0 0 .019', '.43 .151 .019', dark)}
 ${box('0 .094 1.017', '.281 .032 .085', dark)}
 ${fixed}${alt ? pin(['anchor', '-.196 0 1.107']) : ''}
 ${pin(['bend', xyz(-0.06, 0.998)])}
 ${pin(['up', xyz(0, 1.057)])}
 ${pin(['across', '.193 0 1.057'])}
 ${disk('.193 0 .998', '.061 .033', gold, axisY)}
 ${stud('.193 -.038 .998', dark)}
 ${pin(['route', '.254 0 .998'])}
 <body name="load" pos="${xyz(x, 0.19)}">
 ${slide('rise', Z)}
 ${disk(UP, '.078 .094', dark, 'mass="1"')}
 ${cap('0 0 0', '.081 .017', gold)}
 ${cap('0 0 .127', '.011 .039', paint)}
 ${
   alt
     ? `${cap('0 0 .192', '.068 .025', gold, axisY)}
 ${stud('0 -.03 .192')}
 ${pin(['leg', '-.068 0 .192'])}
 ${pin(['load_end', '.068 0 .192'])}`
     : pin(['load_end', '0 0 .159'])
 }
 </body>
 <body name="handle" pos=".254 0 .925">
 ${slide('pull', '0 0 -1')}
 ${box(UP, '.048 .04 .029', paint, 'mass=".14"')}
 ${pin(['end', '0 0 .03'])}
 </body>
 ${at(11, (i) => plate(xyz(-0.34, 0.19 + 0.08 * i, 0.055), pos(i % 5 ? 0.014 : 0.035, 0.005, 0.004), gold))}`,
    tendon: `${alt ? tendon('anchor', 'leg') : ''}${tendon('load_end', 'bend')}${tendon('bend', 'up')}${tendon('up', 'across')}${tendon('across', 'route')}${tendon('route', 'end')}`,
    equality: `<joint joint1="rise" joint2="pull" polycoef="0 ${1 / nd} 0 0 0" solref=".006 1"/>`,
    actuator:
      '<position name="winch" joint="pull" kp="240" kv="24" forcerange="-16 16"/>',
    sensors:
      jointSensors('rise', 'pull') +
      '<actuatorfrc name="tension" actuator="winch"/>',
    key: 'qpos="0 0" ctrl=".56"',
  };
}

const solid = 'contype="1" conaffinity="1"';
function rebound(alt, { paint }) {
  const contact =
    solid + ` solref=".014 ${alt ? 0.95 : 0.23}" solimp=".9 .95 .001"`;
  return {
    center: '0 0 .55',
    extent: 1.43,
    view: '107 -11',
    dt: 0.0005,
    body: `${box('0 0 .05', '.37 .262 .05', paint, contact)}
 ${box('-.239 .072 .653', '.024 .022 .553', dark)}
 ${at(21, (i) => plate(xyz(-0.229, 0.177 + 0.05 * i, 0.047), pos(i % 2 ? 0.013 : 0.032, 0.003, 0.003), gold))}
 <body name="ball" pos="0 0 .177">
 ${slide('height', Z)}
 ${geom('sphere', UP, '.077', red, contact + ' mass=".25"')}
 ${dot('0 -.076 0', 0.011, gold)}
 </body>`,
    sensors: jointSensors('height'),
    key: 'qpos=".96"',
  };
}
function incline(alt, { paint }) {
  const angle = -Math.PI / 9;
  const contact =
    solid + ` friction="${alt ? 0.55 : 0.22} .002 .0001" solref=".006 1"`;
  return {
    center: '0 0 .32',
    extent: 1.68,
    view: '108 -19',
    dt: 0.001,
    option: 'cone="elliptic" impratio="8"',
    body: `${box('0 .062 .022', '.778 .175 .022', dark)}
 ${box('.599 .069 .263', '.055 .103 .224', paint)}
 <body name="slope" pos="0 0 .354" ${rot(angle)}>
 ${box('0 0 -.028', '.794 .206 .028', null, contact)}
 ${box('-.767 0 .059', '.024 .206 .059', dark, solid)}
 ${at(29, (i) => plate(xyz((i - 14) * 0.05, -0.028, -0.208), pos(0.002, 0.002, i % 2 ? 0.011 : 0.021), dark))}
 <body name="slider" pos=".48 0 .071">
 ${slide('travel', '-1 0 0')}
 ${slide('normal', Z)}
 ${box(UP, '.104 .107 .071', gold, contact + ' mass=".5"')}
 ${plate('0 0 -.061', '.105 .108 .01', dark)}
 ${stud('0 -.11 0', dark)}
 </body></body>`,
    sensors: jointSensors('travel', 'normal'),
    key: 'qpos="0 0"',
  };
}
function compliance(alt, { paint }) {
  const contact =
    solid + ` solref="${alt ? 0.075 : 0.02} 1" solimp=".75 .75 .001"`;
  return {
    center: '0 0 .337',
    extent: 0.79,
    view: '122 -15',
    dt: 0.001,
    body: `${box('0 0 .034', '.255 .224 .034', dark)}
 ${box('0 0 .137', '.15 .14 .069', paint, contact)}
 ${box('0 .183 .34', '.04 .033 .34', dark)}
 ${box('0 .088 .636', '.065 .152 .044', paint)}
 ${disk('0 0 .551', '.071 .055', dark)}
 <body name="plunger" pos="0 0 .261">
 ${slide('feed', '0 0 -1')}
 ${geom('sphere', UP, '.055', null, contact + ' mass=".72"')}
 ${bar(UP, '0 0 .288', 0.021, dark, 'mass=".28"')}
 ${cap('0 0 .139', '.05 .024', gold)}
 ${cap('0 0 .19', '.029 .002', red)}
 </body>
 ${plate('-.108 0 .206', '.039 .031 .001', gold)}`,
    sensors: jointSensors('feed'),
    key: 'qpos="-.07"',
  };
}
function tipping(alt, { paint }) {
  const h = alt ? 0.52 : 0.2;
  return {
    center: '-.21 0 .37',
    extent: 1.07,
    view: '101 -15',
    dt: 0.001,
    body: `${box('-.212 0 .025', '.542 .244 .025', dark)}
 <body name="sample" pos="0 0 .05">
 ${hz('angle', '0 -1 0', 'range="0 1.570796327" solreflimit=".008 1" damping=".009"')}
 <inertial pos="0.12 0 ${h}" mass="1" diaginertia=".022 .022 .009"/>
 ${box('.12 0 .36', '.12 .093 .36', paint)}
 ${cap(xyz(0.12, h, -0.094), '.057 .009', gold, axisY)}
 ${stud(xyz(0.12, h, -0.105), dark)}
 ${plate('.12 -.094 .36', '.002 .001 .34', dark)}
 ${dot('0 -.11 0', 0.015, red)}
 </body>
 ${plate('0 .143 .425', '.002 .005 .368', gold)}
 `,
    sensors:
      jointSensors('angle') +
      '<framepos name="com_xyz" objtype="body" objname="sample"/>',
    key: 'qpos=".31"',
  };
}
function impact(alt, { paint }) {
  function cart(n, x, s, m, c) {
    return `<body name="cart_${n}" pos="${xyz(x, 0.176)}">
 ${slide(n, X, `range="${s === 1 ? '-.112 1.7' : '-.4 1.085'}" solreflimit=".02 1"`)}
 ${box(UP, '.12 .1 .07', c, `mass="${m}"`)}
 ${geom('sphere', xyz(0.139 * s), '.032', dark, solid + ' mass="0" solref=".015 .2"')}
 ${cap(xyz(0.126 * s), '.024 .018', gold, 'zaxis="1 0 0"')}
 ${at(m, (i) => cap(xyz(0, 0.081 + 0.022 * i), '.057 .011', dark))}
 ${plate('0 -.1 0', '.004 .002 .04', dark)}
 </body>`;
  }
  return {
    center: '.274 0 .164',
    extent: 1.98,
    view: '97 -17',
    dt: 0.0005,
    body: `<body pos=".274 0 0">${track(1.096, 0, 0.048, 36)}</body>
 ${cart('striker', -0.53, 1, 1, paint)}
 ${cart('target', 0.122, -1, alt ? 3 : 1, gold)}`,
    sensors: jointSensors('striker', 'target'),
    key: 'qpos="0 0" qvel=".5 0"',
  };
}
function hardStop(alt, { paint }) {
  return {
    center: '.17 0 .324',
    extent: 0.975,
    view: '98 -17',
    dt: 0.0005,
    body: `${box('.187 .095 .305', '.333 .03 .304', dark)}
 ${box('.187 .064 .02', '.351 .176 .02', paint)}
 ${arc(0, 0.056, 0.509, 0.414, 0, 0.06, 21)}
 <body name="lever" pos="0 0 .509">
 ${hz('arm', '0 -1 0', `range="0 1.2" solreflimit="${alt ? 0.055 : 0.009} 1"`)}
 ${box('0 0 -.183', '.028 .022 .183', paint, 'mass=".34"')}
 ${disk('0 0 -.342', '.044 .035', gold, axisY + ' mass=".38"')}
 ${stud('0 -.036 -.342', dark)}
 </body>
 ${bar('0 .135 .509', '0 -.038 .509', 0.056)}
 ${stud('0 -.038 .509')}
 ${cap(xyz(0.342 * Math.sin(1.42), 0.509 - 0.342 * Math.cos(1.42)), '.029 .063', red, axisY)}`,
    actuator: '<motor name="drive" joint="arm"/>',
    sensors:
      jointSensors('arm') + '<jointlimitfrc name="limit_torque" joint="arm"/>',
    key: 'qpos=".2" qvel="1.5" ctrl="2.1"',
  };
}
function suspension(alt, { paint }) {
  return {
    center: '0 0 .506',
    extent: 1.21,
    view: '109 -14',
    integrator: 'RK4',
    dt: 0.001,
    gravity: '0 0 0',
    body: `${box('0 0 .03', '.391 .24 .03', dark)}
 ${sides((i) => disk(xyz(i * 0.272, 0.555, 0.02), '.021 .515'))}
 <body name="unsprung" pos="0 0 .25">
 ${slide('hub', Z, 'stiffness="390"')}
 ${disk(UP, '.152 .075', dark, axisY + ' mass=".6"')}
 ${cap('0 -.076 0', '.105 .006', paint, axisY)}
 ${stud('0 -.083 0')}
 ${plate('0 .084 0', '.299 .019 .028', paint)}
 ${cap('0 0 .178', '.055 .038', dark)}
 ${cap('0 0 .249', '.025 .071', gold)}
 ${pin(['bottom', '0 0 .211'])}
 </body>
 <body name="sprung" pos="0 0 .817">
 ${slide('chassis', Z)}
 ${box(UP, '.296 .117 .089', paint, 'mass="3"')}
 ${plate('0 0 .04', '.297 .118 .009', dark)}
 ${cap('0 0 -.13', '.066 .045', dark)}
 ${cap('0 0 -.188', '.035 .07', '.805 .82 .85')}
 ${pin(['top', '0 0 -.162'])}
 </body>
 ${at(11, (i) => plate(xyz(0.272, 0.817 + (i - 5) * 0.04, -0.005), pos(i === 5 ? 0.052 : 0.017, 0.003, 0.002), gold))}`,
    tendon: `${tendon('bottom', 'top', 0.015)}
 <fixed name="strut" stiffness="90" damping="${alt ? 16 : 2}" springlength="0">
 <joint joint="hub" coef="-1"/><joint joint="chassis" coef="1"/>
 </fixed>`,
    sensors: jointSensors('hub', 'chassis'),
    key: 'qpos="0 -.115"',
  };
}
function rangeArray(alt, { paint }) {
  return {
    center: '.752 0 .12',
    extent: 1.98,
    view: '109 -57',
    body: `${box('1.484 0 .175', '.034 .787 .175', dark)}
 ${sides((s) => disk(xyz(0.943, 0.169, s * 0.47), '.119 .169', paint))}
 <body name="emitter" pos="0 0 .16">
 ${hz('sweep', Z, 'stiffness=".033" damping=".0004"')}
 ${disk(UP, '.179 .054', dark, 'mass=".42"')}
 ${at(7, (i) => {
   const a = (i - 3) * 0.14;
   const p = (r) => pos(r * Math.cos(a), r * Math.sin(a), 0);
   return `${cap(p(0.178), '.021 .037', paint, `zaxis="${p(1)}"`)}
 <site name="ray${i}" pos="${p(0.22)}" zaxis="${p(1)}" size=".009" rgba="${gold} 1"/>`;
 })}
 ${plate('.065 0 .056', '.062 .009 .002', gold)}
 </body>
 <body name="screen" mocap="true" pos=".802 ${alt ? 0.266 : 0} .172">
 ${box(UP, '.026 .147 .172', gold)}
 </body>
 ${at(15, (i) => plate(pos(1.446, (i - 7) * 0.1, 0.346), '.01 .003 .01', paint))}`,

    sensors:
      at(7, (i) => `<rangefinder name="d${i}" site="ray${i}"/>`) +
      jointSensors('sweep'),
    key: 'qpos="0" qvel=".36"',
  };
}

const studios = {
  spring: (a, p) => oscillators(a, p, false),
  coupling: (a, p) => oscillators(a, p, true),
  'double-pendulum': doublePendulum,
  inertia,
  gyro,
  cartpole,
  'torque-limit': torqueLimit,
  gearing,
  differential,
  'reaction-wheel': reactionWheel,
  hoist,
  rebound,
  incline,
  compliance,
  tipping,
  impact,
  'hard-stop': hardStop,
  suspension,
  'range-array': rangeArray,
};
export function hasStudio(id) {
  return Object.hasOwn(studios, id);
}
export function makeStudio(id, world, alt, p) {
  const {
    body,
    center,
    extent,
    view,
    dt = 0.002,
    option = '',
    gravity = '0 0 -9.81',
    integrator = 'implicitfast',
    ground,
    key,
    ...parts
  } = studios[id](alt, p);
  const group = (tag, children) =>
    children ? `<${tag}>\n${children}\n</${tag}>` : '';
  return (
    `<mujoco model="Feedstar / ${id} / ${alt ? 'B' : 'A'} / ${world}">
 <compiler angle="radian" autolimits="true"/>
 <option timestep="${dt}" integrator="${integrator}" gravity="${gravity}" ${option}/>
 <statistic center="${center}" extent="${extent}"/>
 <visual>
 <global azimuth="${view.split(' ')[0]}" elevation="${view.split(' ')[1]}"/>
 <headlight ambient=".42 .446 .49" diffuse=".68 .68 .69" specular=".28 .28 .27"/>
 <rgba haze="${p.low} 1" rangefinder="1 .6 .16 1"/>
 </visual>
 <default><geom rgba="${p.metal} 1" contype="0" conaffinity="0"/></default>
 <asset>
 <texture type="skybox" builtin="gradient" rgb1="${p.sky}" rgb2="${p.low}" width="128" height="128"/>
 <texture type="2d" name="tile" builtin="checker" mark="edge" rgb1="${p.floor}" rgb2="${p.floor}" markrgb="${p.edge}" width="128" height="128"/>
 <material name="deck" texture="tile" texuniform="true" texrepeat="4 4" reflectance=".06"/>
 </asset>
 <worldbody>
 <geom name="floor" type="plane" size="6 6 .05" material="deck" ${ground ? solid : ''}/>
 <light pos="1 -2 3" dir="-.3 .65 -1" diffuse=".68 .63 .51"/>
 <light pos="-.7 1.2 1.9" dir=".4 -.6 -1" diffuse="${p.rim}" castshadow="false"/>
 ${body}
 </worldbody>
 ${group('tendon', parts.tendon)}
 ${group('equality', parts.equality)}
 ${group('actuator', parts.actuator)}
 ${group('sensor', parts.sensors)}
 <keyframe><key name="start" ${key}/></keyframe>
</mujoco>`
      .replace(/ +\/>/g, '/>')
      .replace(/\n\s*\n/g, '\n') + '\n'
  );
}
