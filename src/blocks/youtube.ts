import { parseYouTubeId, youtubeEmbedUrl, youtubeThumbnailUrl, youtubeWatchUrl } from '../content/youtube';
import { h } from '../ui/dom';
import { icon } from '../ui/icons';
import { ui } from '../ui/strings';
import { caption, fail, registerBlock } from './core';

registerBlock('youtube', (block) => {
  const id = parseYouTubeId(block.url);
  if (!id) fail('Enlace de YouTube no válido');

  const title = block.title || 'Video de YouTube';
  const isShort = block.url.includes('/shorts/');
  const frame = h('div', { class: isShort ? 'yt__frame yt__frame--short' : 'yt__frame' });

  const facade = h(
    'button',
    {
      type: 'button',
      class: 'yt__facade',
      'aria-label': `Reproducir video: ${title}`,
      on: {
        click: () => {
          const iframe = h('iframe', {
            class: 'yt__iframe',
            // El toque en la fachada es el gesto explícito del usuario: arranca directamente.
            src: `${youtubeEmbedUrl(id)}&autoplay=1`,
            title,
            allow: 'encrypted-media; picture-in-picture; fullscreen',
            allowfullscreen: true,
            referrerpolicy: 'strict-origin-when-cross-origin',
          });
          facade.replaceWith(iframe);
          iframe.focus();
        },
      },
    },
    h('img', { class: 'yt__thumb', src: youtubeThumbnailUrl(id), alt: '', loading: 'lazy', decoding: 'async' }),
    h('span', { class: 'yt__play', 'aria-hidden': 'true' }, icon('play', { size: 30 })),
  );
  frame.append(facade);

  return h(
    'figure',
    { class: 'block block--youtube' },
    frame,
    h(
      'a',
      { class: 'yt__external', href: youtubeWatchUrl(id), target: '_blank', rel: 'noopener noreferrer' },
      ui.openYouTube,
    ),
    caption(block.caption),
  );
});
