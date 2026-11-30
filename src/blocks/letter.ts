import { renderMarkdown } from '../content/markdown';
import { h, html } from '../ui/dom';
import { icon } from '../ui/icons';
import { registerBlock, renderBlocks } from './core';

registerBlock('letter', (block, ctx) => {
  const nested = block.blocks && block.blocks.length > 0 ? renderBlocks(block.blocks, ctx) : null;
  return h(
    'article',
    { class: 'block block--letter letter' },
    h('span', { class: 'seal letter__seal', 'aria-hidden': 'true' }, icon('heartFilled')),
    block.greeting ? h('p', { class: 'hand letter__greeting' }, block.greeting) : null,
    h('div', { class: 'letter__body' }, html(renderMarkdown(block.content))),
    nested ? h('div', { class: 'letter__blocks' }, nested) : null,
    block.signature ? h('p', { class: 'hand letter__signature' }, block.signature) : null,
  );
});
