/** Keep real image links for script-free visits, modifier clicks and new tabs. */
export function enableReadingImages() {
  const box = document.querySelector<HTMLDialogElement>('.reading-lightbox');
  if (!box?.showModal) return;

  const links = Array.from(
    document.querySelectorAll<HTMLAnchorElement>(
      'a.reading-cover, .prose a.document-image-link',
    ),
  );
  const stage = box.querySelector<HTMLElement>('.image-stage')!;
  const error = stage.querySelector('p')!;
  const original = box.querySelector<HTMLAnchorElement>('.image-original')!;
  const position = box.querySelector<HTMLElement>('.image-position')!;
  const caption = box.querySelector<HTMLElement>('.image-caption')!;
  const closer = box.querySelector<HTMLButtonElement>('.image-close')!;
  const zoom = box.querySelector<HTMLButtonElement>('.image-zoom')!;
  const previous = box.querySelector<HTMLButtonElement>('.image-prev')!;
  const next = box.querySelector<HTMLButtonElement>('.image-next')!;
  const image = new Image();
  // A hidden, sourceless image would be picked up by the first-visit loader.
  previous.hidden = next.hidden = links.length < 2;

  let trigger: HTMLAnchorElement | undefined;
  let current = 0;

  function fit() {
    stage.removeAttribute('data-zoom');
    image.style.removeProperty('width');
    zoom.textContent = '放大';
  }

  function show(index: number) {
    current = (index + links.length) % links.length;
    const link = links[current];
    const title = link.querySelector('img')?.alt || '封面';
    fit();
    position.textContent = `${current + 1} / ${links.length}`;
    caption.textContent = image.alt = title;
    original.href = link.href;
    image.hidden = zoom.disabled = true;
    error.hidden = false;
    error.textContent = '正在载入图片…';
    image.src = link.href;
  }

  image.addEventListener('load', () => {
    image.hidden = zoom.disabled = false;
    error.hidden = true;
  });
  image.addEventListener('error', () => {
    error.textContent = '图片加载失败，请尝试打开原图。';
  });

  function toggleZoom(event?: MouseEvent) {
    if (stage.hasAttribute('data-zoom')) return fit();
    const bounds = image.getBoundingClientRect();
    if (!bounds.width) return;
    const x = event ? (event.clientX - bounds.left) / bounds.width : 0.5;
    const y = event ? (event.clientY - bounds.top) / bounds.height : 0.5;
    stage.setAttribute('data-zoom', '');
    image.style.width = Math.max(image.naturalWidth, bounds.width * 2) + 'px';
    stage.scrollLeft = image.offsetWidth * x - stage.clientWidth / 2;
    stage.scrollTop = image.offsetHeight * y - stage.clientHeight / 2;
    zoom.textContent = '适应';
    stage.focus({ preventScroll: true });
  }

  links.forEach((link, index) => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', (event) => {
      if (
        event.button ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      event.preventDefault();
      trigger = link;
      stage.append(image);
      show(index);
      box.showModal();
    });
  });

  previous.addEventListener('click', () => show(current - 1));
  next.addEventListener('click', () => show(current + 1));
  zoom.addEventListener('click', () => toggleZoom());
  image.addEventListener('click', toggleZoom);
  closer.addEventListener('click', () => box.close());
  box.addEventListener('click', (event) => {
    if (event.target === box || event.target === stage) box.close();
  });
  box.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
      return;
    // While enlarged, arrows scroll the image natively.
    if (stage.hasAttribute('data-zoom') || links.length < 2) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    show(current + (event.key === 'ArrowLeft' ? -1 : 1));
  });
  box.addEventListener('close', () => {
    fit();
    image.remove();
    image.removeAttribute('src');
    trigger?.focus({ preventScroll: true });
  });
}
