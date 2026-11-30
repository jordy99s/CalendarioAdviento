/**
 * Build de producción para las pruebas E2E: usa el contenido de tests/fixtures/content (todos los días
 * publicados, sin filtrar por fecha) y escribe en dist-e2e/, sin tocar dist/.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

process.env.CONTENT_DIR = 'tests/fixtures/content';
process.env.CONTENT_INCLUDE = 'all';
process.env.OUT_DIR = 'dist-e2e';

await build({ root, logLevel: 'warn' });
console.log('[e2e] dist-e2e listo (contenido: tests/fixtures/content)');
