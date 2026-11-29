import archivoUrl from '@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2?url';
import martianMonoUrl from '@fontsource-variable/martian-mono/files/martian-mono-latin-wght-normal.woff2?url';
import instrumentSerifUrl from '@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2?url';

import { CARD_HEIGHT, CARD_WIDTH } from '../../../shared/finaleCardSvg';
import { localDateString } from '../../../shared/reportingWindow';

const LOAD_TIMEOUT_MS = 6000;

async function toDataUrl(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Asset request failed');
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Asset could not be read'));
    reader.readAsDataURL(blob);
  });
}

async function fontFaces(): Promise<string> {
  const [archivo, martian, instrument] = await Promise.all([
    toDataUrl(archivoUrl),
    toDataUrl(martianMonoUrl),
    toDataUrl(instrumentSerifUrl),
  ]);
  return `<style>
    @font-face { font-family: 'Archivo Variable'; font-weight: 100 900; font-stretch: 62% 125%; src: url(${archivo}) format('woff2'); }
    @font-face { font-family: 'Martian Mono Variable'; font-weight: 100 800; src: url(${martian}) format('woff2'); }
    @font-face { font-family: 'Instrument Serif'; font-style: italic; font-weight: 400; src: url(${instrument}) format('woff2'); }
  </style>`;
}

const AVATAR_IMAGE = /<image href="([^"]+)"[^>]*\/>/;

/** An SVG drawn through an image element cannot load other files, so the avatar goes inline. */
async function inlineAvatar(svg: string): Promise<string> {
  const match = AVATAR_IMAGE.exec(svg);
  if (!match) return svg;

  const href = match[1].replace(/&amp;/g, '&');
  if (href.startsWith('data:')) return svg;

  try {
    const dataUrl = await toDataUrl(href);
    return svg.replace(match[1], dataUrl);
  } catch {
    // Without the photo the card shows the initial tile that sits underneath it.
    return svg.replace(match[0], '');
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const timer = window.setTimeout(() => reject(new Error('Card image timed out')), LOAD_TIMEOUT_MS);
    image.onload = () => {
      window.clearTimeout(timer);
      resolve(image);
    };
    image.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('Card image failed to load'));
    };
    image.src = url;
  });
}

/**
 * Turns the SVG card into a PNG that social apps accept. The fonts and the
 * avatar are embedded first, so the picture matches the finale slide. Throws
 * when the browser cannot do it; callers fall back to the SVG file.
 */
export async function rasterizeCard(svg: string): Promise<Blob> {
  if (typeof document === 'undefined' || !('fonts' in document)) throw new Error('Canvas export is unavailable');

  const withFonts = svg.replace(/(<svg[^>]*>)/, `$1${await fontFaces()}`);
  const complete = await inlineAvatar(withFonts);
  const objectUrl = URL.createObjectURL(new Blob([complete], { type: 'image/svg+xml' }));

  try {
    const image = await loadImage(objectUrl);
    const canvas = document.createElement('canvas');
    canvas.width = CARD_WIDTH;
    canvas.height = CARD_HEIGHT;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas export is unavailable');
    context.drawImage(image, 0, 0, CARD_WIDTH, CARD_HEIGHT);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Card could not be encoded'))), 'image/png');
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export type CardFile = { blob: Blob; extension: 'png' | 'svg' };

/** Fetches the card and prefers a PNG, which is what social apps accept. Falls back to the SVG. */
async function loadCard(cardUrl: string): Promise<CardFile> {
  const response = await fetch(cardUrl);
  if (!response.ok) throw new Error('Card request failed');

  const svgBlob = await response.blob();
  try {
    return { blob: await rasterizeCard(await svgBlob.text()), extension: 'png' };
  } catch {
    return { blob: svgBlob, extension: 'svg' };
  }
}

const preparedCards = new Map<string, Promise<CardFile>>();

/**
 * Loads each card once per page, for the visitor's own date, so the card ends on the day the story does. The share button prepares the file before
 * the tap, because Safari refuses navigator.share once an await has used up
 * the tap's user activation. A failed load is forgotten so a retry can work.
 */
export function prepareCard(baseUrl: string): Promise<CardFile> {
  const cardUrl = `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}today=${localDateString(new Date())}`;
  let pending = preparedCards.get(cardUrl);
  if (!pending) {
    pending = loadCard(cardUrl);
    preparedCards.set(cardUrl, pending);
    pending.catch(() => preparedCards.delete(cardUrl));
  }
  return pending;
}

/** Test hook: drops every prepared card. */
export function forgetPreparedCards(): void {
  preparedCards.clear();
}
