import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../../src/content/markdown';

describe('renderMarkdown', () => {
  it('escapes raw html', () => {
    const out = renderMarkdown('<img src=x onerror=alert(1)>');
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });
  it('escapes html inside emphasis and links', () => {
    const out = renderMarkdown('**<script>x</script>** [<b>a</b>](https://a.com/?q="x")');
    expect(out).not.toContain('<script');
    expect(out).not.toContain('<b>');
    expect(out).not.toContain('"x"');
  });
  it('renders bold', () => {
    expect(renderMarkdown('**hola**')).toContain('<strong>hola</strong>');
  });
  it('renders italics with * and _ without breaking bold', () => {
    const out = renderMarkdown('**negrita** y *cursiva* y _otra_');
    expect(out).toContain('<strong>negrita</strong>');
    expect(out).toContain('<em>cursiva</em>');
    expect(out).toContain('<em>otra</em>');
  });
  it('keeps tags well nested for mixed emphasis', () => {
    expect(renderMarkdown('***todo***')).toContain('<strong><em>todo</em></strong>');
    expect(renderMarkdown('*a **b** c*')).toContain('<em>a <strong>b</strong> c</em>');
  });
  it('does not treat snake_case as emphasis', () => {
    expect(renderMarkdown('mi_variable_larga')).not.toContain('<em>');
  });
  it('drops unsafe link urls but keeps the text', () => {
    const out = renderMarkdown('[x](javascript:alert(1))');
    expect(out).not.toContain('href');
    expect(out).toContain('x');
  });
  it('renders safe links', () => {
    const out = renderMarkdown('[x](https://a.com)');
    expect(out).toContain('href="https://a.com/"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain('target="_blank"');
  });
  it('does not apply emphasis inside link urls', () => {
    const out = renderMarkdown('[x](https://a.com/_a_/b_c)');
    expect(out).toContain('href="https://a.com/_a_/b_c"');
  });
  it('keeps balanced parentheses inside link urls', () => {
    const out = renderMarkdown('mira [x](https://a.com/page_(1)) ya');
    expect(out).toContain('href="https://a.com/page_(1)"');
    expect(out).toContain('</a> ya');
    expect(renderMarkdown('[x](https://a.com/p)) fin')).toContain('</a>) fin');
  });
  it('splits paragraphs and line breaks', () => {
    const out = renderMarkdown('uno\ndos\n\ntres');
    expect(out.match(/<p>/g)).toHaveLength(2);
    expect(out).toContain('uno<br>dos');
  });
  it('renders lists', () => {
    const out = renderMarkdown('- a\n- b');
    expect(out).toContain('<ul>');
    expect(out.match(/<li>/g)).toHaveLength(2);
  });
  it('renders quotes', () => {
    const out = renderMarkdown('> hola\n> mundo');
    expect(out).toContain('<blockquote>');
    expect(out).toContain('hola<br>mundo');
    expect(out).not.toContain('&gt;');
  });
  it('returns empty string for blank input', () => {
    expect(renderMarkdown('')).toBe('');
    expect(renderMarkdown('  \n\n ')).toBe('');
  });
  it('handles CRLF', () => {
    expect(renderMarkdown('a\r\n\r\nb').match(/<p>/g)).toHaveLength(2);
  });
});
