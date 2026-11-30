/** Pure helpers (no DOM, no Node): safe URLs, safe media paths, HTML escaping. */

/** Returns `URL.href` only for well-formed http(s) URLs; otherwise null. */
export function safeExternalUrl(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!url.hostname) return null;
    return url.href;
  } catch {
    return null;
  }
}

/**
 * A media reference is either a relative path under `media/` (no `..`, no
 * backslashes, no `//`, no scheme) or an absolute `https:` URL.
 */
export function isSafeMediaPath(raw: string): boolean {
  if (typeof raw !== 'string' || raw.length === 0) return false;
  if (raw.trim() !== raw) return false;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(raw)) return false;

  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) {
    // Any scheme: only https URLs are allowed.
    try {
      const url = new URL(raw);
      return url.protocol === 'https:' && url.hostname !== '';
    } catch {
      return false;
    }
  }

  if (!raw.startsWith('media/') || raw === 'media/') return false;
  if (raw.includes('\\') || raw.includes('//') || raw.includes('..')) return false;
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return false;
  }
  if (decoded.includes('..') || decoded.includes('\\') || decoded.includes('//')) return false;
  return true;
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}
