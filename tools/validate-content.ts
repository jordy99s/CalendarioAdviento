/** CLI: validates content/ (calendar, days, media). Exit 1 on errors; warnings never fail. */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateContentDir } from './content/pipeline';

export function runValidateContent(contentDir: string): { errors: string[]; warnings: string[] } {
  return validateContentDir(contentDir);
}

function main(): void {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const { errors, warnings } = runValidateContent(path.join(root, 'content'));
  for (const w of warnings) console.warn(`AVISO: ${w}`);
  for (const e of errors) console.error(`ERROR: ${e}`);
  if (errors.length > 0) {
    console.error(`validate:content: ${errors.length} error(es), ${warnings.length} aviso(s)`);
    process.exit(1);
  }
  console.log(`validate:content: sin errores (${warnings.length} aviso(s))`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
