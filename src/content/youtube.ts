/** Pure YouTube URL helpers (no DOM, no Node). */

const ID_RE = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);
const PATH_PREFIXES = ['shorts', 'embed', 'live', 'v'];

function validId(candidate: string | null | undefined): string | null {
  return candidate && ID_RE.test(candidate) ? candidate : null;
}

/** Extracts the 11-char video ID from watch / youtu.be / shorts / embed URLs; null otherwise. */
export function parseYouTubeId(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    return validId(segments[0]);
  }
  if (!HOSTS.has(host)) return null;
  if (segments[0] === 'watch') return validId(url.searchParams.get('v'));
  if (segments[0] && PATH_PREFIXES.includes(segments[0])) return validId(segments[1]);
  return null;
}

export function youtubeEmbedUrl(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`;
}

export function youtubeWatchUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`;
}

export function youtubeThumbnailUrl(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}
