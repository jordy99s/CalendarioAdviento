import { h } from '../ui/dom';
import { caption, registerBlock } from './core';

registerBlock('video', (block, ctx) => {
  const video = h('video', {
    class: 'video__player',
    controls: true,
    preload: 'metadata',
    playsinline: true,
    poster: block.poster ? ctx.resolveMedia(block.poster) : undefined,
  });
  video.append(h('source', { src: ctx.resolveMedia(block.src), type: 'video/mp4' }));
  return h('figure', { class: 'block block--video polaroid' }, video, caption(block.caption));
});
