/**
 * Tiny, safe Markdown renderer (no DOM, no Node, no dependencies).
 *
 * Security model: ALL html in the source is escaped first; only then are the
 * supported constructs turned into a fixed set of tags we generate ourselves.
 * Links only survive when `safeExternalUrl` accepts the target.
 *
 * Supported: paragraphs (blank line), line breaks, **bold**, *italic*, _italic_,
 * "- " lists, "> " quotes, [text](https://url) (the url may contain one level of balanced parentheses).
 */
import { escapeHtml, safeExternalUrl } from './url';

function unescapeHtml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

// Italic content may contain plain text or whole <strong>/<em> pairs, never a stray tag,
// so emphasis can't produce mis-nested HTML.
const STAR_ITALIC = /\*((?:[^*<]|<strong>[^<]*<\/strong>)+)\*/g;
const UNDERSCORE_ITALIC = /(^|[^\w])_((?:[^_<]|<strong>[^<]*<\/strong>|<em>[^<]*<\/em>)+)_(?!\w)/g;

/** Bold / italic on already-escaped text. */
function emphasis(s: string): string {
  let out = s.replace(/\*\*\*(\S(?:.*?\S)?)\*\*\*/g, '<strong><em>$1</em></strong>');
  out = out.replace(/\*\*(\S(?:.*?\S)?)\*\*/g, '<strong>$1</strong>');
  out = out.replace(STAR_ITALIC, (m, c: string) => (/^\s|\s$/.test(c) ? m : `<em>${c}</em>`));
  out = out.replace(UNDERSCORE_ITALIC, (m, pre: string, c: string) => (/^\s|\s$/.test(c) ? m : `${pre}<em>${c}</em>`));
  return out;
}

/** Inline formatting on already-escaped text. */
function inline(escaped: string): string {
  const tokens: string[] = [];
  // Links first, swapped for opaque placeholders so emphasis never touches hrefs.
  const withTokens = escaped.replace(/\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g, (_m, text: string, target: string) => {
    const href = safeExternalUrl(unescapeHtml(target));
    const label = emphasis(text);
    const html = href
      ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`
      : label;
    tokens.push(html);
    return `\u0000${tokens.length - 1}\u0000`;
  });
  return emphasis(withTokens).replace(/\u0000(\d+)\u0000/g, (_m, i: string) => tokens[Number(i)] ?? '');
}

export function renderMarkdown(src: string): string {
  if (typeof src !== 'string') return '';
  const text = escapeHtml(src.replace(/\u0000/g, '')).replace(/\r\n?/g, '\n');
  const lines = text.split('\n').map((l) => l.replace(/\s+$/, ''));

  const out: string[] = [];
  let para: string[] = [];
  let list: string[] = [];
  let quote: string[] = [];

  const flush = (): void => {
    if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`);
    if (list.length) out.push(`<ul>${list.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`);
    if (quote.length) out.push(`<blockquote><p>${quote.map(inline).join('<br>')}</p></blockquote>`);
    para = [];
    list = [];
    quote = [];
  };

  for (const line of lines) {
    if (line.trim() === '') {
      flush();
      continue;
    }
    const item = /^\s{0,3}-\s+(.*)$/.exec(line);
    // ">" has already been escaped to "&gt;"
    const quoted = /^\s{0,3}&gt;\s?(.*)$/.exec(line);
    if (item) {
      if (!list.length) flush();
      list.push(item[1] ?? '');
    } else if (quoted) {
      if (!quote.length) flush();
      quote.push(quoted[1] ?? '');
    } else {
      if (!para.length) flush();
      para.push(line.trim());
    }
  }
  flush();
  return out.join('');
}
