export interface ParsedVideoSource {
  kind: 'youtube' | 'direct' | 'external' | 'invalid';
  embedUrl: string | null;
  originalUrl: string;
}

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function parseVideoUrl(rawUrl: string): ParsedVideoSource {
  const trimmed = rawUrl.trim();
  if (!trimmed || !isSafeHttpUrl(trimmed)) {
    return { kind: 'invalid', embedUrl: null, originalUrl: trimmed };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { kind: 'invalid', embedUrl: null, originalUrl: trimmed };
  }

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

  // YouTube formats: watch?v=ID, youtu.be/ID, embed/ID, shorts/ID
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    const watchId = parsed.searchParams.get('v');
    if (watchId && /^[\w-]{6,20}$/.test(watchId)) {
      return {
        kind: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${watchId}?rel=0`,
        originalUrl: trimmed,
      };
    }
    const pathMatch = parsed.pathname.match(/^\/(embed|shorts|live)\/([\w-]{6,20})/);
    if (pathMatch) {
      return {
        kind: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${pathMatch[2]}?rel=0`,
        originalUrl: trimmed,
      };
    }
  }

  if (host === 'youtu.be') {
    const shortId = parsed.pathname.replace(/^\//, '').split('/')[0];
    if (shortId && /^[\w-]{6,20}$/.test(shortId)) {
      return {
        kind: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${shortId}?rel=0`,
        originalUrl: trimmed,
      };
    }
  }

  // Direct HTML5 video files
  if (/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(parsed.pathname + parsed.search)) {
    return {
      kind: 'direct',
      embedUrl: trimmed,
      originalUrl: trimmed,
    };
  }

  return {
    kind: 'external',
    embedUrl: trimmed,
    originalUrl: trimmed,
  };
}
