// A single opaque-origin frame loads the official MuJoCo Live runtime only
// after launch. The direct official links also work without JavaScript.
interface Scene {
  world: string;
  variant: string;
  name: string;
  href: string;
  path: string;
}
export function setupLab() {
  const root = document.querySelector<HTMLElement>('[data-lab]')!;
  const scenes: Scene[] = JSON.parse(root.dataset.scenes!);
  const modes = root.querySelectorAll<HTMLButtonElement>('[data-condition]');
  const buttons = root.querySelectorAll<HTMLButtonElement>('[data-launch]');
  const live = root.querySelector<HTMLElement>('#live-stage')!;
  const hosts = root.querySelectorAll<HTMLAnchorElement>('.open-live');
  const stage = live.querySelector<HTMLElement>('.viewer-window')!;
  // Right clicks on the surrounding controls stay inside the workbench too.
  live.addEventListener('contextmenu', (event) => event.preventDefault());
  function blockSecondary(event: MouseEvent) {
    if (event.button === 2) event.preventDefault();
  }
  live.addEventListener('mousedown', blockSecondary);
  live.addEventListener('auxclick', blockSecondary);
  // Some browsers send the release to the host if the pointer leaves an
  // isolated iframe. Let Studio clear its held buttons on real focus loss.
  // A press that starts in this document keeps its normal context menu.
  let externalMenu = false;
  function outsidePointer(event: PointerEvent) {
    if (event.type === 'pointerdown') externalMenu = false;
    const frame = stage.firstElementChild;
    if (
      event.pointerType !== 'mouse' ||
      !(frame instanceof HTMLIFrameElement) ||
      document.activeElement !== frame ||
      event.target === frame
    )
      return;
    frame.blur();
    externalMenu = event.type === 'pointerup' && event.button === 2;
  }
  document.addEventListener('pointerdown', outsidePointer, true);
  document.addEventListener('pointerup', outsidePointer, true);
  document.addEventListener(
    'contextmenu',
    (event) => {
      if (externalMenu && event.button === 2) event.preventDefault();
      externalMenu = false;
    },
    true,
  );
  const label = live.querySelector<HTMLElement>('[role=status]')!;
  const enlarge = live.querySelector<HTMLButtonElement>('[data-enlarge]')!;
  const exit = live.querySelector<HTMLButtonElement>('[data-close]')!;
  const alternate = live.querySelector<HTMLButtonElement>('[data-alternate]')!;
  const mobile = live.querySelector<HTMLElement>('.mobile-view')!;
  const sides = mobile.querySelectorAll<HTMLButtonElement>('[data-side]');
  const help = root.querySelector<HTMLElement>('.launch-info')!;
  const touch = matchMedia('(pointer: coarse)');
  const xml = root.querySelector<HTMLAnchorElement>('[data-xml]')!;
  let variant =
    new URL(location.href).searchParams.get('case') === 'b' ? 'b' : 'a';
  let timer = 0;
  let current: Scene;
  let initiator: HTMLButtonElement;
  let side = 'center';
  function viewer() {
    const url = new URL('/live/viewer/', location.href);
    url.searchParams.set('model', new URL(current.path, location.href).href);
    url.searchParams.set('keyframe', 'start');
    return url.href;
  }
  function select() {
    current =
      scenes.find(
        (s) =>
          s.world === document.documentElement.dataset.world &&
          s.variant === variant,
      ) ?? scenes[0];
    modes.forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.condition === variant)),
    );
    hosts.forEach((a) => (a.href = viewer()));
    xml.href = current.path;
    live.querySelector('[data-selected]')!.textContent =
      variant.toUpperCase() + ' / ' + current.name;
    alternate.textContent = variant === 'a' ? '切换到 B' : '切换到 A';
  }
  function pan(next: string) {
    side = next;
    const distance = Math.max(0, stage.scrollWidth - stage.clientWidth);
    mobile.hidden = distance < 4;
    sides.forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.side === next)),
    );
    stage.scrollLeft =
      next === 'left' ? 0 : next === 'center' ? distance / 2 : distance;
  }
  function detach() {
    clearTimeout(timer);
    externalMenu = false;
    stage.setAttribute('aria-busy', 'false');
    delete stage.dataset.liveState;
    stage.replaceChildren();
  }
  function close(focus = true) {
    detach();
    if (document.fullscreenElement === live)
      void document.exitFullscreen().catch(() => {});
    live.hidden = true;
    buttons.forEach((b) => b.setAttribute('aria-expanded', 'false'));
    buttons[0].querySelector('span')!.textContent = '启动 MuJoCo Live';
    if (focus) initiator?.focus();
  }
  function open(scroll = true) {
    detach();
    const frame = document.createElement('iframe');
    frame.title =
      'MuJoCo Live · ' +
      root.querySelector('h1')!.textContent +
      ' · ' +
      current.name;
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'no-referrer';
    frame.setAttribute(
      'sandbox',
      'allow-scripts allow-downloads allow-pointer-lock',
    );
    frame.src = viewer();
    live.hidden = false;
    buttons.forEach((b) => b.setAttribute('aria-expanded', 'true'));
    stage.setAttribute('aria-busy', 'true');
    buttons[0].querySelector('span')!.textContent = '查看实验台 ↓';
    label.textContent = '正在连接 MuJoCo Live…';
    const report = () => {
      if (!frame.isConnected) return;
      stage.setAttribute('aria-busy', 'false');
      label.textContent =
        '若工作台没有显示，请检查网络与图形加速，或在新窗口打开。';
    };
    timer = window.setTimeout(report, 22000);
    frame.addEventListener('error', report);
    stage.replaceChildren(frame);
    pan('center');
    if (scroll) {
      live.scrollIntoView({ block: 'start', behavior: 'instant' });
      exit.focus({ preventScroll: true });
    }
  }
  window.addEventListener('message', (event) => {
    const frame = stage.querySelector('iframe');
    if (
      !frame ||
      event.source !== frame.contentWindow ||
      event.origin !== 'null'
    )
      return;
    if (event.data?.live !== 'ready' && event.data?.live !== 'error') return;
    clearTimeout(timer);
    stage.setAttribute('aria-busy', 'false');
    stage.dataset.liveState = event.data.live;
    label.textContent =
      event.data.live === 'error'
        ? '工作台加载中断，请检查网络和图形加速后重新开始。'
        : touch.matches
          ? '在画面上拖动可调整视角。'
          : '左键旋转视角，右键平移，滚轮缩放。双击选中物体后，Ctrl + 左键旋转物体，Ctrl + 右键拖动物体。可拖入 XML 更换模型。';
  });
  function choose(next: string) {
    variant = next;
    const url = new URL(location.href);
    if (next === 'a') url.searchParams.delete('case');
    else url.searchParams.set('case', next);
    history.replaceState(history.state, '', url);
    select();
    if (!live.hidden) open(false);
  }
  modes.forEach(
    (b) =>
      (b.onclick = () => {
        if (b.dataset.condition !== variant) choose(b.dataset.condition!);
      }),
  );
  buttons.forEach(
    (b) =>
      (b.onclick = () => {
        initiator = b;
        if (live.hidden) open();
        else {
          live.scrollIntoView({ block: 'start' });
          exit.focus({ preventScroll: true });
        }
      }),
  );
  alternate.onclick = () => choose(variant === 'a' ? 'b' : 'a');
  exit.onclick = () => close();
  live.querySelector<HTMLButtonElement>('[data-restart]')!.onclick = () =>
    open(false);
  if (!document.fullscreenEnabled) enlarge.hidden = true;
  enlarge.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await live.requestFullscreen();
    } catch {
      label.textContent = '当前环境不能全屏，请在新窗口中打开。';
    }
  };
  document.addEventListener(
    'fullscreenchange',
    () =>
      (enlarge.textContent =
        document.fullscreenElement === live ? '退出全屏' : '全屏'),
  );
  sides.forEach((b) => (b.onclick = () => pan(b.dataset.side!)));
  if (typeof ResizeObserver === 'function')
    new ResizeObserver(() => pan(side)).observe(stage);
  else window.addEventListener('resize', () => pan(side));
  window.addEventListener('feedstar:change', (e) => {
    if ((e as CustomEvent).detail.key !== 'world') return;
    select();
    // The native Live UI owns the simulation. Never discard edits on a theme change.
    if (!live.hidden)
      label.textContent = '已保留当前仿真进度。重新开始可应用新的模型配色。';
  });
  window.addEventListener('pagehide', () => close(false));
  window.addEventListener('pageshow', () => select());
  if (document.documentElement.dataset.lite === 'true') {
    help.textContent =
      '官方工作台需要联网和 WebGL 2，首次启动会下载约 25 MB 的核心程序及相关材质。';
  }
  if (!window.WebAssembly || !window.WebGL2RenderingContext) {
    help.textContent =
      '当前浏览器缺少 WebAssembly 或 WebGL 2，建议在支持图形加速的设备上打开 Live。仍可阅读手记、下载模型。';
    buttons.forEach((b) => (b.hidden = true));
  }
  select();
  root.removeAttribute('data-waiting');
}
