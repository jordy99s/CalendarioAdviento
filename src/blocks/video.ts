import { h } from '../ui/dom';
import { ui } from '../ui/strings';
import { caption, registerBlock } from './core';

registerBlock('video', (block, ctx) => {
  const video = h('video', {
    class: 'video__player',
    controls: true,
    preload: 'metadata',
    playsinline: true,
    poster: block.poster ? ctx.resolveMedia(block.poster) : undefined,
  });
  const url = ctx.resolveMedia(block.src);
  video.append(
    h('source', { src: url, type: 'video/mp4' }),
    // Para navegadores que no pueden reproducirlo.
    h('a', { class: 'media-fallback', href: url, download: true }, ui.downloadVideo),
  );
  return h('figure', { class: 'block block--video polaroid' }, video, caption(block.caption));
});
