import { h } from '../ui/dom';
import { caption, registerBlock } from './core';

registerBlock('image', (block, ctx) => {
  const src = ctx.resolveMedia(block.src);
  const alt = block.alt || block.caption || `Fotografía de la sorpresa del día ${ctx.day}`;
  const img = h('img', { src, alt, loading: 'lazy', decoding: 'async' });
  const open = h(
    'button',
    {
      type: 'button',
      class: 'polaroid__btn',
      'aria-haspopup': 'dialog',
      on: {
        click: (event) =>
          ctx.openLightbox([{ src, alt, caption: block.caption }], 0, event.currentTarget as HTMLElement),
      },
    },
    img,
  );
  return h('figure', { class: 'block block--image polaroid' }, open, caption(block.caption));
});
