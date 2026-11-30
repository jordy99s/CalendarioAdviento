import { safeExternalUrl } from '../content/url';
import { h } from '../ui/dom';
import { fail, registerBlock } from './core';

registerBlock('link', (block) => {
  const href = safeExternalUrl(block.url);
  if (!href) fail('URL de enlace no válida');
  return h(
    'div',
    { class: 'block block--link' },
    h(
      'a',
      { class: 'btn btn--ribbon', href, target: '_blank', rel: 'noopener noreferrer' },
      h('span', { class: 'ribbon__label' }, block.label),
      block.description ? h('span', { class: 'ribbon__desc' }, block.description) : null,
    ),
  );
});
