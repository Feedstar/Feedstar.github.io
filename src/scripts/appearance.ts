import works from '../data/works.json';
const html = document.documentElement;
const prefs = html.dataset;
const levels = ['lite', 'auto', 'full'];
const worlds = works.map((w) => w.id);

export function initAppearance() {
  const opener = document.querySelector<HTMLButtonElement>(
    '.appearance-trigger',
  )!;
  const panel = document.querySelector<HTMLElement>('#appearance')!;
  const notice = panel.querySelector('.pref-description')!;
  const setOpen = (open: boolean) => {
    opener.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
    opener.closest('header')!.classList.toggle('prefs-open', open);
    if (open) {
      const menu = document.querySelector<HTMLButtonElement>(
        '.nav-menu[aria-expanded="true"]',
      );
      menu?.click();
      panel
        .querySelector<HTMLButtonElement>('[aria-pressed="true"]')
        ?.focus({ preventScroll: true });
    }
  };
  opener.addEventListener('click', () => setOpen(!!panel.hidden));
  const closeOutside = (event: Event) => {
    if (
      !panel.hidden &&
      !panel.contains(event.target as Node) &&
      !opener.contains(event.target as Node)
    )
      setOpen(false);
  };
  window.addEventListener('pointerdown', closeOutside);
  window.addEventListener('focusin', closeOutside);
  document.addEventListener('keydown', (e) => {
    if (!panel.hidden && e.key === 'Escape') {
      setOpen(false);
      opener.focus();
    }
  });
  const pictures = panel.querySelectorAll<HTMLButtonElement>(
    '[data-world-choice]',
  );
  const paper = panel.querySelectorAll<HTMLButtonElement>('[data-ink]');
  const modes = panel.querySelectorAll<HTMLButtonElement>('[data-level]');
  function sync() {
    prefs.lite = String(
      prefs.quality === 'lite' ||
        (prefs.quality === 'auto' && prefs.modest === '1'),
    );
    pictures.forEach((b) => {
      b.setAttribute(
        'aria-pressed',
        String(b.dataset.worldChoice === prefs.world),
      );
      const icon = b.querySelector('img')!;
      const url =
        '/art/' +
        b.dataset.worldChoice +
        (prefs.theme === 'paper' ? '-paper' : '') +
        '-96.webp';
      if (icon.getAttribute('src') !== url) icon.src = url;
    });
    paper.forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.ink === prefs.theme)),
    );
    modes.forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.level === prefs.quality)),
    );
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    notice.textContent =
      prefs.lite === 'true'
        ? '自动动画已暂停，仍可按播放键启动。'
        : reduced
          ? '跟随系统减少动态效果，默认暂停播放。'
          : '页面在可见时播放动画，仿真需要手动启动。';
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute(
        'content',
        getComputedStyle(html).getPropertyValue('--bg').trim(),
      );
    const icon = document.querySelector<HTMLLinkElement>('link[rel=icon]')!;
    const src = '/art/' + prefs.world + '.svg';
    if (icon.getAttribute('href') !== src) icon.href = src;
  }
  function choose(
    key: 'theme' | 'quality' | 'world',
    value: string,
    save = true,
  ) {
    const choices =
      key === 'world' ? worlds : key === 'theme' ? ['ink', 'paper'] : levels;
    if (!choices.includes(value)) return;
    if (save) {
      try {
        localStorage.setItem('feedstar-' + key, value);
      } catch {}
    }
    if (prefs[key] === value) return;
    prefs[key] = value;
    sync();
    window.dispatchEvent(
      new CustomEvent('feedstar:change', { detail: { key, value } }),
    );
  }
  window.addEventListener('feedstar:choose', (e) =>
    choose('world', (e as CustomEvent<string>).detail),
  );
  pictures.forEach(
    (b) =>
      (b.onclick = () => {
        choose('world', b.dataset.worldChoice!);
        setOpen(false);
        opener.focus({ preventScroll: true });
      }),
  );
  paper.forEach((b) => (b.onclick = () => choose('theme', b.dataset.ink!)));
  modes.forEach((b) => (b.onclick = () => choose('quality', b.dataset.level!)));
  const restore = () => {
    try {
      for (const k of ['theme', 'world', 'quality'] as const) {
        const saved = localStorage.getItem('feedstar-' + k);
        if (saved) choose(k, saved, false);
      }
    } catch {}
  };
  window.addEventListener('storage', restore);
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) restore();
  });
  window.addEventListener('pagehide', () => setOpen(false));
  if (location.hash.startsWith('#art-')) choose('world', prefs.world!);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener(
    'change',
    sync,
  );
  sync();
}
