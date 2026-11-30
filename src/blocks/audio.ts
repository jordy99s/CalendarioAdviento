import { h } from '../ui/dom';
import { icon } from '../ui/icons';
import { caption, registerBlock } from './core';

registerBlock('audio', (block, ctx) => {
  const audio = h('audio', {
    class: 'voice__player',
    controls: true,
    preload: 'none',
    src: ctx.resolveMedia(block.src),
    'aria-label': block.title || 'Nota de voz',
  });
  return h(
    'figure',
    { class: 'block block--audio voice' },
    h(
      'div',
      { class: 'voice__head' },
      h('span', { class: 'voice__badge' }, icon('music', { size: 22 })),
      block.title ? h('p', { class: 'hand voice__title' }, block.title) : null,
    ),
    audio,
    caption(block.caption),
  );
});
