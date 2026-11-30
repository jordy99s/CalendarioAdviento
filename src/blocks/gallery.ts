import type { MediaImage } from '../content/types';
import { h } from '../ui/dom';
import { icon } from '../ui/icons';
import { ui } from '../ui/strings';
import { caption, fail, registerBlock } from './core';

function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

registerBlock('gallery', (block, ctx) => {
  if (!Array.isArray(block.images) || block.images.length === 0) fail('Galería sin imágenes');

  const images: MediaImage[] = block.images.map((image, i) => ({
    src: ctx.resolveMedia(image.src),
    alt: image.alt || image.caption || `Fotografía ${i + 1} de la sorpresa del día ${ctx.day}`,
    caption: image.caption,
  }));
  const total = images.length;
  const multiple = total > 1;
  let current = 0;

  const slides = images.map((image, i) =>
    h(
      'li',
      { class: 'gallery__slide' },
      h(
        'figure',
        { class: 'polaroid gallery__figure' },
        h(
          'button',
          {
            type: 'button',
            class: 'polaroid__btn',
            'aria-haspopup': 'dialog',
            on: { click: (event) => ctx.openLightbox(images, i, event.currentTarget as HTMLElement) },
          },
          h('img', { src: image.src, alt: image.alt, loading: 'lazy', decoding: 'async' }),
        ),
        caption(image.caption),
      ),
    ),
  );

  const track = h(
    'ul',
    {
      class: 'gallery__track',
      role: 'list',
      tabindex: multiple ? '0' : undefined,
      'aria-label': multiple ? 'Galería de fotos, desliza para ver más' : undefined,
    },
    ...slides,
  );

  const root = h('section', { class: 'block block--gallery gallery', 'aria-label': 'Galería de fotos' }, track);

  if (multiple) {
    const status = h('p', { class: 'gallery__status', 'aria-live': 'polite', 'aria-atomic': 'true' });
    const prev = h(
      'button',
      { type: 'button', class: 'btn btn--icon gallery__nav', 'aria-label': ui.prev },
      icon('chevronLeft'),
    );
    const next = h(
      'button',
      { type: 'button', class: 'btn btn--icon gallery__nav', 'aria-label': ui.next },
      icon('chevronRight'),
    );
    const thumbs = images.map((image, i) =>
      h(
        'button',
        {
          type: 'button',
          class: 'gallery__thumb',
          'aria-label': `Ir a la foto ${i + 1} de ${total}`,
          on: { click: () => goTo(i) },
        },
        h('img', { src: image.src, alt: '', loading: 'lazy', decoding: 'async' }),
      ),
    );
    const thumbStrip = h('div', { class: 'gallery__thumbs' }, ...thumbs);

    const slideTarget = (i: number): number => {
      const slide = slides[i]!;
      return slide.offsetLeft - (track.clientWidth - slide.offsetWidth) / 2;
    };

    function update(index: number): void {
      current = index;
      status.textContent = `${index + 1} / ${total}`;
      // aria-disabled (no `disabled`): si el botón con el foco se desactivara, el foco caería al <body>.
      prev.setAttribute('aria-disabled', String(index === 0));
      next.setAttribute('aria-disabled', String(index === total - 1));
      thumbs.forEach((thumb, i) => {
        if (i === index) thumb.setAttribute('aria-current', 'true');
        else thumb.removeAttribute('aria-current');
      });
      const active = thumbs[index];
      if (active && thumbStrip.scrollWidth > thumbStrip.clientWidth) {
        thumbStrip.scrollLeft = active.offsetLeft - (thumbStrip.clientWidth - active.offsetWidth) / 2;
      }
    }

    function goTo(index: number): void {
      const i = Math.max(0, Math.min(total - 1, index));
      update(i);
      track.scrollTo?.({ left: slideTarget(i), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }

    let frame = 0;
    track.addEventListener(
      'scroll',
      () => {
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          let best = 0;
          let bestDistance = Infinity;
          for (let i = 0; i < total; i++) {
            const distance = Math.abs(track.scrollLeft - slideTarget(i));
            if (distance < bestDistance) {
              best = i;
              bestDistance = distance;
            }
          }
          if (best !== current) update(best);
        });
      },
      { passive: true },
    );

    prev.addEventListener('click', () => goTo(current - 1));
    next.addEventListener('click', () => goTo(current + 1));

    update(0);
    root.append(
      h('div', { class: 'gallery__controls' }, prev, status, next),
      thumbStrip,
    );
  }

  if (block.caption) root.append(h('p', { class: 'hand block__caption gallery__caption' }, block.caption));
  return root;
});
