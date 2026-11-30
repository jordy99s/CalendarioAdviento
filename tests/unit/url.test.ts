import { describe, expect, it } from 'vitest';
import { escapeHtml, isSafeMediaPath, safeExternalUrl } from '../../src/content/url';

describe('safeExternalUrl', () => {
  it('accepts http and https and returns href', () => {
    expect(safeExternalUrl('https://a.com')).toBe('https://a.com/');
    expect(safeExternalUrl('http://a.com/x?y=1')).toBe('http://a.com/x?y=1');
    expect(safeExternalUrl('  https://a.com/p  ')).toBe('https://a.com/p');
  });
  it('rejects other schemes and garbage', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'ftp://a.com', 'mailto:a@b.c', '//a.com', 'a.com', '', 'JaVaScRiPt:alert(1)']) {
      expect(safeExternalUrl(bad), bad).toBeNull();
    }
  });
});

describe('isSafeMediaPath', () => {
  it('accepts media/ relative paths', () => {
    expect(isSafeMediaPath('media/day-01/a.jpg')).toBe(true);
    expect(isSafeMediaPath('media/music/cancion.mp3')).toBe(true);
  });
  it('accepts https URLs', () => {
    expect(isSafeMediaPath('https://x.com/a.jpg')).toBe(true);
  });
  it('rejects unsafe paths', () => {
    for (const bad of [
      '../x.jpg',
      '/etc/passwd',
      'media/../../x',
      'media/%2e%2e/x',
      'http://x.com/a.jpg',
      'data:image/png;base64,AA',
      'javascript:alert(1)',
      'media\\day-01\\a.jpg',
      'media//x.jpg',
      'other/a.jpg',
      'media/',
      '',
    ]) {
      expect(isSafeMediaPath(bad), bad).toBe(false);
    }
  });
});

describe('escapeHtml', () => {
  it('escapes the dangerous characters', () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  });
});
