import { renderMarkdown } from '../content/markdown';
import { h, html } from '../ui/dom';
import { registerBlock } from './core';

registerBlock('text', (block) => {
  const dedication = block.style === 'dedication';
  return h(
    'div',
    { class: dedication ? 'block block--text block--dedication' : 'block block--text' },
    html(renderMarkdown(block.content)),
  );
});
