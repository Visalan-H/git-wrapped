const AVATAR_TIMEOUT_MS = 2_500;

/**
 * Fetches a GitHub avatar at the given pixel size and returns it as a data
 * URI, or null on any failure. Renderers that cannot load external files (an
 * SVG drawn onto a canvas, satori) need the image inline, and callers fall
 * back to the initial tile when this returns null.
 */
export async function fetchAvatarDataUri(url: string, size = 352): Promise<string | null> {
  try {
    const sized = new URL(url);
    sized.searchParams.set('s', String(size));
    const response = await fetch(sized, { signal: AbortSignal.timeout(AVATAR_TIMEOUT_MS) });
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || !/^image\/(png|jpeg|gif|webp)/.test(type)) return null;
    return `data:${type};base64,${Buffer.from(await response.arrayBuffer()).toString('base64')}`;
  } catch {
    return null;
  }
}
