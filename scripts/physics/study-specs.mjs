// Parameters used to generate the Live starting poses and to check the Python examples.
export const studySpecs = {
  'inverse-kinematics': {
    defaults: {
      x: 0.55,
      y: 0.12,
      z: 0.5,
      damping: 0.04,
      rate: 0.5,
      mode: 'point',
    },
    ranges: [
      ['x', '目标 X', 0.15, 1.1, 0.01, 'm'],
      ['y', '目标 Y', -0.5, 0.5, 0.01, 'm'],
      ['z', '目标 Z', 0.2, 1.15, 0.01, 'm'],
      ['damping', '求解阻尼 λ', 0.01, 0.2, 0.005, ''],
      ['rate', '轨迹角速度', 0.15, 1.2, 0.05, 'rad/s'],
    ],
    modes: [
      ['point', '定点追踪'],
      ['circle', '圆形轨迹'],
    ],
  },
  linkage: {
    defaults: {
      rate: 0.7,
      closed: true,
    },
    ranges: [['rate', '驱动角频率', 0.2, 2.5, 0.1, 'rad/s']],
    modes: [],
  },
  tendon: {
    defaults: {
      stiffness: 120,
      damping: 2,
      mass: 1,
      amplitude: 0.1,
      rate: 1.5,
      mode: 'step',
    },
    ranges: [
      ['stiffness', '腱刚度', 30, 350, 10, 'N/m'],
      ['damping', '腱阻尼', 0, 10, 0.2, 'N·s/m'],
      ['mass', '负载质量', 0.3, 3, 0.1, 'kg'],
      ['amplitude', '驱动行程', 0.03, 0.13, 0.01, 'm'],
      ['rate', '往复角频率', 0.5, 4, 0.1, 'rad/s'],
    ],
    modes: [
      ['step', '单次牵引'],
      ['wave', '周期牵引'],
    ],
  },
  scanner: {
    defaults: {
      x: 0.8,
      y: 0,
      span: 150,
      rate: 0.8,
      mode: 'sweep',
    },
    ranges: [
      ['x', '方块 X', 0.45, 1.1, 0.01, 'm'],
      ['y', '方块 Y', -0.65, 0.65, 0.01, 'm'],
      ['span', '扫描范围', 30, 200, 10, '°'],
      ['rate', '扫描角频率', 0.2, 2, 0.1, 'rad/s'],
    ],
    modes: [
      ['sweep', '往复扫描'],
      ['fixed', '固定朝向 +X'],
    ],
  },
};
