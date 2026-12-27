// Small host for MuJoCo Live's official Studio build. Only this sandbox
// receives its input. Never run the remote program with the site's origin.
(() => {
  const progress = document.getElementById('progress');
  const params = new URLSearchParams(location.search);
  const model = (() => {
    try {
      return new URL(params.get('model') || '/', location.href);
    } catch {
      return null;
    }
  })();
  if (
    !model ||
    model.origin !== location.origin ||
    !/^\/live\/(bloom|resonance|eclipse)\/[a-z0-9-]+-[ab]\.xml$/.test(
      model.pathname,
    ) ||
    model.username ||
    model.password ||
    model.search ||
    model.hash
  ) {
    progress.textContent = '请从实验室选择模型。';
    return;
  }
  // A standalone window gets exactly the same isolated controls as the bench.
  if (window === window.top || window.origin !== 'null') {
    const frame = document.createElement('iframe');
    frame.title = 'MuJoCo Live';
    frame.sandbox = 'allow-scripts allow-downloads allow-pointer-lock';
    frame.src = location.href;
    document.body.replaceChildren(frame);
    return;
  }
  const canvas = document.getElementById('canvas');
  // Cancel browser defaults only. SDL needs the original button-2 mouse
  // stream. Cancelling pointerdown or stopping propagation would break pan.
  function suppressDefault(e) {
    if (
      e.type === 'contextmenu' ||
      e.type === 'dragstart' ||
      e.button === 2 ||
      e.buttons & 2
    )
      e.preventDefault();
  }
  for (const type of [
    'mousedown',
    'mousemove',
    'mouseup',
    'auxclick',
    'contextmenu',
    'dragstart',
  ])
    window.addEventListener(type, suppressDefault, {
      capture: true,
      passive: false,
    });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 2 && canvas.hasPointerCapture?.(e.pointerId) === false)
      canvas.setPointerCapture(e.pointerId);
  });

  const message = (state) =>
    parent.postMessage({ live: state }, location.origin);
  let stopped = false;
  function say(text) {
    if (stopped) return;
    progress.textContent = text;
    progress.hidden = !text;
  }
  function fail() {
    if (stopped) return;
    say('工作台加载中断，请检查网络和浏览器图形加速后重试。');
    stopped = true;
    message('error');
  }
  canvas.addEventListener('webglcontextlost', fail);
  // Asset filenames follow the public Live launcher's runtime manifest.
  // The engine, viewer, shaders and fonts are all served by MuJoCo Live.
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const base = document.body.dataset.studio + (ios ? '/bin/ios/' : '/bin/');
  const assets = [
    'fontawesome-webfont.ttf',
    'ibl.ktx',
    'AtkinsonHyperlegibleNext[wght].ttf',
    'AtkinsonHyperlegibleMono-Regular.ttf',
    ...[
      'pbr',
      'pbr_reflect',
      'pbr_packed_reflect',
      'pbr_transparent',
      'pbr_packed',
      'pbr_packed_transparent',
      'phong_2d_fade',
      'phong_2d',
      'phong_2d_uv_fade',
      'phong_2d_uv',
      'phong_2d_uv_reflect',
      'phong_color_fade',
      'phong_color',
      'phong_color_reflect',
      'phong_cube_fade',
      'phong_cube',
      'phong_cube_reflect',
      'outline_composite',
      'outline_flatten',
      'outline_jumpflood',
      'decor',
      'decor_fade',
      'haze',
      'unlit_depth',
      'unlit_segmentation',
      'unlit_ui',
    ].map((name) => name + '.filamat'),
  ];
  const pending = [];
  let ready = false;
  // Serialise all calls into the Emscripten runtime. loadUrl and renderFrame
  // can suspend. A concurrent loadFile or paste would interrupt the solver.
  async function draw() {
    if (stopped) return;
    try {
      const action = pending.shift();
      if (action) await action();
      await studio.renderFrame();
      if (!ready) {
        ready = true;
        say('');
        message('ready');
      }
      requestAnimationFrame(draw);
    } catch {
      fail();
    }
  }
  const studio = (window.Module = {
    canvas,
    locateFile: (path) => base + path,
    onAbort: fail,
    async onRuntimeInitialized() {
      try {
        let count = 0;
        // Live can render an empty scene even if loadUrl could not fetch the
        // file. Prime its cache explicitly and only report success after loading
        // this self-contained XML. All catalogue models have the start pose.
        const source = async () => {
          const res = await fetch(model.href, {
            credentials: 'omit',
            redirect: 'error',
          });
          if (!res.ok) throw Error('Model unavailable');
          const bytes = new Uint8Array(await res.arrayBuffer());
          if (
            !new TextDecoder()
              .decode(bytes.subarray(0, 768))
              .includes('<mujoco')
          )
            throw Error('Expected MJCF');
          return bytes;
        };
        const [xml] = await Promise.all([
          source(),
          ...assets.map(async (name) => {
            const res = await fetch(base + 'assets/' + name);
            if (!res.ok) throw Error(name);
            studio.registerAsset(name, new Uint8Array(await res.arrayBuffer()));
            say('正在载入材质与字体  ' + ++count + ' / ' + assets.length);
          }),
        ]);
        if (stopped) return;
        studio.init('MuJoCo Live', true);
        say('正在载入实验模型…');
        studio.primeFetchCache(model.href, xml);
        await studio.loadUrl(model.href);
        studio.loadKeyframe('start');
        requestAnimationFrame(draw);
      } catch {
        fail();
      }
    },
  });
  window.addEventListener(
    'keydown',
    (e) => {
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyV')
        e.stopImmediatePropagation();
    },
    true,
  );
  window.addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text/plain');
    if (ready && text) {
      e.preventDefault();
      pending.push(() => studio.pasteText(text));
    }
  });
  window.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (ready) say('松开以加载模型');
  });
  window.addEventListener('dragleave', () => {
    if (ready) say('');
  });
  window.addEventListener('drop', async (e) => {
    e.preventDefault();
    if (!ready) return;
    say('');
    for (const file of e.dataTransfer.files) {
      const data = await file.arrayBuffer();
      pending.push(() => studio.loadFile(file.name, data));
    }
  });
  const runtime = document.createElement('script');
  runtime.src = studio.locateFile('mujoco_studio.js');
  runtime.crossOrigin = 'anonymous';
  runtime.onerror = fail;
  document.body.appendChild(runtime);
})();
