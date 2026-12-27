import { searchEntries } from '../lib/search.mjs';
import type { DirectoryEntry } from '../lib/content-directory';

export function initNavigation() {
  const header = document.querySelector<HTMLElement>('.site-header')!;
  const menu = header.querySelector<HTMLButtonElement>('.nav-menu')!;
  const trigger = header.querySelector<HTMLAnchorElement>('.nav-search')!;
  const shortcut = trigger.querySelector('kbd')!;
  if (/Mac|iPhone|iPad/.test(navigator.platform)) shortcut.textContent = '⌘ K';
  const toggle = (open: boolean) => {
    menu.setAttribute('aria-expanded', String(open));
    header.classList.toggle('menu-open', open);
  };
  document.documentElement.classList.add('has-nav');
  menu.addEventListener('click', () => {
    const open = !header.classList.contains('menu-open');
    toggle(open);
    if (open) header.querySelector<HTMLAnchorElement>('nav a')?.focus();
  });
  const outside = (e: Event) => {
    if (!header.contains(e.target as Node)) toggle(false);
  };
  document.addEventListener('pointerdown', outside);
  document.addEventListener('focusin', outside);
  header.querySelector('nav')!.addEventListener('click', () => toggle(false));
  matchMedia('(max-width:720px)').addEventListener('change', () =>
    toggle(false),
  );
  const dialog = document.querySelector<HTMLDialogElement>('.quick-search');
  const full = document.querySelector<HTMLInputElement>('#search-query');
  const openSearch = () => {
    toggle(false);
    if (full) {
      full.focus();
      full.select();
    } else if (dialog?.showModal) {
      if (!dialog.open) dialog.showModal();
      dialog.querySelector('input')?.focus();
    } else location.assign('/search/');
  };
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && header.classList.contains('menu-open')) {
      toggle(false);
      menu.focus();
    }
    if (
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === 'k' &&
      !event.altKey &&
      !document.querySelector('dialog[open]:not(.quick-search)')
    ) {
      event.preventDefault();
      openSearch();
    }
  });
  if (!dialog || !dialog.showModal) return;
  const input = dialog.querySelector('input')!;
  const list = dialog.querySelector<HTMLElement>('.quick-options')!;
  const more = dialog.querySelector<HTMLAnchorElement>('.quick-more')!;
  const status = dialog.querySelector('p')!;
  const labels = JSON.parse(dialog.dataset.kinds!);
  let entries: DirectoryEntry[] | undefined;
  let loading = false;
  let failed = false;
  const render = () => {
    const q = input.value.trim();
    more.href = q ? '/search/?q=' + encodeURIComponent(q) : '/search/';
    list.replaceChildren();
    if (!entries) {
      status.textContent = failed
        ? '暂时无法加载搜索索引，可打开完整目录。'
        : '正在加载索引…';
      return;
    }
    const available = entries;
    const matches = q
      ? (searchEntries(available, q) as DirectoryEntry[])
      : ['lab', 'journal', 'docs'].flatMap((kind) =>
          available.filter((entry) => entry.kind === kind).slice(0, 2),
        );
    status.textContent = q
      ? matches.length
        ? `找到 ${matches.length} 项内容`
        : '没有匹配项，试试更短的关键词。'
      : '从这里开始';
    for (const match of matches.slice(0, 7)) {
      const link = document.createElement('a');
      const tag = document.createElement('small');
      tag.textContent = labels[match.kind];
      link.href = match.url;
      if (match.cover && /^\/(covers|art)\//.test(match.cover)) {
        const thumb = new Image(43, 32);
        thumb.src = match.cover.replace(
          '.webp',
          match.kind === 'art'
            ? document.documentElement.dataset.theme === 'paper'
              ? '-paper-96.webp'
              : '-96.webp'
            : '-216.webp',
        );
        thumb.alt = '';
        thumb.onerror = () => thumb.remove();
        link.append(thumb);
      }
      link.append(tag, match.title);
      link.addEventListener('click', () => dialog.close());
      list.append(link);
    }
    list.scrollTop = 0;
  };
  const load = async () => {
    if (entries || loading) return;
    loading = true;
    failed = false;
    render();
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch('/search-index.json', {
        signal: controller.signal,
        cache: 'no-cache',
      });
      if (!res.ok) throw Error('Index unavailable');
      const data = await res.json();
      if (
        !Array.isArray(data) ||
        !data.every(
          (item) =>
            item &&
            Object.hasOwn(labels, item.kind) &&
            typeof item.title === 'string' &&
            Array.isArray(item.tags) &&
            typeof item.url === 'string' &&
            /^\/(?:(?:docs|journal|lab)\/|#art-)/.test(item.url),
        )
      )
        throw Error('Invalid index');
      entries = data;
    } catch {
      failed = true;
    } finally {
      loading = false;
      clearTimeout(timer);
      render();
    }
  };
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    openSearch();
  });
  input.addEventListener('focus', () => void load());
  input.addEventListener('input', (e) => {
    if (!(e as InputEvent).isComposing) render();
  });
  input.addEventListener('compositionend', render);
  dialog.addEventListener('keydown', (e) => {
    if (e.isComposing || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    const options = [input, ...list.querySelectorAll('a'), more];
    const index = options.indexOf(document.activeElement as HTMLInputElement);
    if (index === -1) return;
    e.preventDefault();
    options[
      (index + (e.key === 'ArrowDown' ? 1 : -1) + options.length) %
        options.length
    ].focus();
  });
  dialog
    .querySelector('button')!
    .addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  window.addEventListener('pagehide', () => {
    if (dialog.open) dialog.close();
    toggle(false);
  });
}
