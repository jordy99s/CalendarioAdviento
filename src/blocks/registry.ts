/** Punto de entrada de los bloques: importa los 16 renderers (se registran al importarse). */
export { registerBlock, renderBlock, renderBlocks } from './core';
export type { BlockRenderer, RenderContext } from './core';

import './text';
import './image';
import './gallery';
import './youtube';
import './video';
import './audio';
import './letter';
import './quote';
import './link';
import './question';
import './coupon';
import './cake';
import './counter';
import './flipcards';
import './quiz';
import './recall';
