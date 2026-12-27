// MuJoCo Live is the only simulator. Keep one cross-origin frame and no
// prefetch, preconnect, background solver, or persistent WebGL context.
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
  const label = live.querySelector<HTMLElement>('[role=status]')!;
  const enlarge = live.querySelector<HTMLButtonElement>('[data-enlarge]')!;
  const exit = live.querySelector<HTMLButtonElement>('[data-close]')!;
  const alternate = live.querySelector<HTMLButtonElement>('[data-alternate]')!;
  const mobile = live.querySelector<HTMLElement>('.mobile-view')!;
  const sides = mobile.querySelectorAll<HTMLButtonElement>('[data-side]');
  const help = root.querySelector<HTMLElement>('.launch-info')!;
  const xml = root.querySelector<HTMLAnchorElement>('[data-xml]')!;
  let variant =
    new URL(location.href).searchParams.get('case') === 'b' ? 'b' : 'a';
  let timer = 0;
  let current: Scene;
  let initiator: HTMLButtonElement;
  let side = 'center';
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
    hosts.forEach((a) => (a.href = current.href));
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
    stage.setAttribute('aria-busy', 'false');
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
      'allow-scripts allow-same-origin allow-downloads allow-pointer-lock',
    );
    frame.src = current.href;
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
    frame.addEventListener('load', () => {
      if (!frame.isConnected) return;
      clearTimeout(timer);
      stage.setAttribute('aria-busy', 'false');
      // The parent cannot inspect a cross-origin simulation or its load status.
      label.textContent = navigator.onLine
        ? '官方工作台 · 如模型未显示，可下载 XML 后拖入。'
        : '当前网络已断开，恢复连接后可点「重新开始」。';
    });
    stage.replaceChildren(frame);
    pan('center');
    if (scroll) {
      live.scrollIntoView({ block: 'start', behavior: 'instant' });
      exit.focus({ preventScroll: true });
    }
  }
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
      '官方工作台需要联网和 WebGL 2，首次启动会下载数 MB 的核心程序。';
  }
  if (!window.WebAssembly || !window.WebGL2RenderingContext) {
    help.textContent =
      '当前浏览器缺少 WebAssembly 或 WebGL 2，建议在支持图形加速的设备上打开 Live。仍可阅读手记、下载模型。';
    buttons.forEach((b) => (b.hidden = true));
  }
  select();
  root.removeAttribute('data-waiting');
}
