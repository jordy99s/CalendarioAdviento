import { h } from '../ui/dom';
import { registerBlock } from './core';

registerBlock('quote', (block) =>
  h(
    'blockquote',
    { class: 'block block--quote' },
    h('p', { class: 'quote__text' }, block.text),
    block.author ? h('cite', { class: 'quote__cite' }, block.author) : null,
  ),
);
