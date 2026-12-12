/** Reuse the native archive links, ordering and active category in both views. */
export function bindArchiveView(
  root: HTMLElement,
  toolbar: HTMLElement,
  runway: HTMLElement,
  signal: AbortSignal,
  change: (list: boolean) => void,
) {
  toolbar.dataset.interactive = '';
  const key = 'feedstar-view-' + root.dataset.bootScene;
  const buttons = toolbar.querySelectorAll<HTMLButtonElement>('[data-mode]');
  const returnToStart = () => {
    const top = runway.getBoundingClientRect().top;
    const offset = Number.parseFloat(
      getComputedStyle(toolbar).getPropertyValue('--archive-offset'),
    );
    if (top < offset)
      window.scrollTo({ top: top + scrollY - offset, behavior: 'instant' });
  };
  // Filtering a long static list should not leave the first result above the fold.
  toolbar.querySelector('.archive-filters')?.addEventListener(
    'click',
    (event) => {
      const button = (event.target as Element).closest('button');
      if (
        !root.dataset.motion &&
        button?.getAttribute('aria-pressed') === 'false'
      )
        returnToStart();
    },
    { capture: true, signal },
  );
  const select = (mode: string) => {
    root.dataset.archiveView = mode;
    buttons.forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode)),
    );
  };
  let initial = 'gallery';
  try {
    if (sessionStorage.getItem(key) === 'list') initial = 'list';
  } catch {}
  select(initial);
  buttons.forEach((button) =>
    button.addEventListener(
      'click',
      () => {
        const mode = button.dataset.mode!;
        if (root.dataset.archiveView === mode) return;
        // A pinned runway and a short list have very different scroll ranges.
        returnToStart();
        select(mode);
        change(mode === 'list');
        try {
          sessionStorage.setItem(key, mode);
        } catch {}
      },
      { signal },
    ),
  );
}
