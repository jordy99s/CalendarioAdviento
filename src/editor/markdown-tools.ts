/** Acciones de la barra de Markdown. Puras: reciben el texto y la selección, devuelven el texto y la nueva selección. */
export type MarkdownAction = 'bold' | 'italic' | 'link' | 'list';
export interface EditResult {
  value: string;
  start: number;
  end: number;
}

function wrap(value: string, start: number, end: number, mark: string): EditResult {
  const selected = value.slice(start, end) || 'texto';
  const out = value.slice(0, start) + mark + selected + mark + value.slice(end);
  return { value: out, start: start + mark.length, end: start + mark.length + selected.length };
}

export function applyMarkdownAction(value: string, start: number, end: number, action: MarkdownAction): EditResult {
  switch (action) {
    case 'bold':
      return wrap(value, start, end, '**');
    case 'italic':
      return wrap(value, start, end, '*');
    case 'link': {
      const label = value.slice(start, end) || 'texto';
      const url = 'https://';
      const out = `${value.slice(0, start)}[${label}](${url})${value.slice(end)}`;
      const urlStart = start + label.length + 3;
      return { value: out, start: urlStart, end: urlStart + url.length };
    }
    case 'list': {
      const from = value.lastIndexOf('\n', start - 1) + 1;
      const nl = value.indexOf('\n', end);
      const to = nl === -1 ? value.length : nl;
      const block = value
        .slice(from, to)
        .split('\n')
        .map((l) => (l.startsWith('- ') ? l : `- ${l}`))
        .join('\n');
      const out = value.slice(0, from) + block + value.slice(to);
      return { value: out, start: from, end: from + block.length };
    }
  }
}
