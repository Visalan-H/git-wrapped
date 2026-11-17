// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchAvatarDataUri } from './avatar.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchAvatarDataUri', () => {
  it('returns a sized avatar as a base64 data URI', async () => {
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/png' } }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchAvatarDataUri('https://avatars.githubusercontent.com/u/1?v=4');

    expect(result).toBe('data:image/png;base64,AQID');
    const [requested] = fetchMock.mock.calls[0] as unknown as [URL];
    expect(requested.searchParams.get('s')).toBe('352');
    expect(requested.searchParams.get('v')).toBe('4');
  });

  it('returns null for a response that is not an image', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>', { headers: { 'content-type': 'text/html' } })));

    expect(await fetchAvatarDataUri('https://avatars.githubusercontent.com/u/1')).toBeNull();
  });

  it('returns null when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))));

    expect(await fetchAvatarDataUri('https://avatars.githubusercontent.com/u/1')).toBeNull();
  });
});
