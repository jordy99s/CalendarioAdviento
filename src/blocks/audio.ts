import { h } from '../ui/dom';
import { icon } from '../ui/icons';
import { ui } from '../ui/strings';
import { caption, registerBlock } from './core';

registerBlock('audio', (block, ctx) => {
  const url = ctx.resolveMedia(block.src);
  const audio = h('audio', {
    class: 'voice__player',
    controls: true,
    preload: 'none',
    src: url,
    'aria-label': block.title || 'Nota de voz',
  });
  // Para navegadores que no pueden reproducirlo.
  audio.append(h('a', { class: 'media-fallback', href: url }, ui.listenAudio));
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
