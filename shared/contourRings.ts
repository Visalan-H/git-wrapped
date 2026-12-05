/**
 * Heat-map palettes, outermost band first: a deep edge that warms toward a bright core, like a contour map
 * coloured by height. Each slide takes the family of its accent.
 */
const HEAT = {
  lilac: ['#24198a', '#3f33e0', '#6c7dff', '#76cdf0', '#9fe36b', '#ffd36b'],
  coral: ['#4a1230', '#a3224a', '#f0485a', '#ff8a6b', '#ffbd6b', '#ffe8a3'],
  lime: ['#0f3326', '#1d6e44', '#36b062', '#9fe03a', '#def36b', '#fff4b0'],
  pink: ['#350d45', '#7d1d8a', '#d23c9c', '#ff78bd', '#ffb0d6', '#ffe6f2'],
  cyan: ['#0c2546', '#1c56a0', '#3698dc', '#6ad9ee', '#b0f2dc', '#f2ffd2'],
} as const;

const PALETTE_FOR: Record<string, keyof typeof HEAT> = {
  opening: 'coral',
  'at-a-glance': 'lilac',
  momentum: 'lime',
  'biggest-day': 'coral',
  'showed-up': 'lilac',
  consistency: 'pink',
  break: 'lime',
  rhythm: 'cyan',
  'code-dna': 'coral',
  projects: 'lime',
  finale: 'coral',
};

const POINTS = 56;

export interface ContourRing {
  d: string;
  color: string;
}

function seeded(text: string): () => number {
  let state = 2166136261;
  for (const char of text) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507);
    state = Math.imul(state ^ (state >>> 13), 3266489909);
    return ((state ^= state >>> 16) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** The colour `share` of the way along the palette, blended between its two nearest stops. */
function along(palette: readonly string[], share: number): string {
  const position = share * (palette.length - 1);
  const low = Math.floor(position);
  const high = Math.min(palette.length - 1, low + 1);
  const mix = position - low;
  const [r1, g1, b1] = hexToRgb(palette[low]);
  const [r2, g2, b2] = hexToRgb(palette[high]);
  const channel = (a: number, b: number) => Math.round(a + (b - a) * mix).toString(16).padStart(2, '0');
  return `#${channel(r1, r2)}${channel(g1, g2)}${channel(b1, b2)}`;
}

/** A closed Catmull-Rom curve through the points, written as cubic Béziers. */
function closedCurve(points: readonly [number, number][]): string {
  const count = points.length;
  const at = (index: number) => points[(index + count) % count];
  let path = `M${at(0)[0].toFixed(2)} ${at(0)[1].toFixed(2)}`;
  for (let index = 0; index < count; index += 1) {
    const [x0, y0] = at(index - 1);
    const [x1, y1] = at(index);
    const [x2, y2] = at(index + 1);
    const [x3, y3] = at(index + 2);
    path += `C${(x1 + (x2 - x0) / 6).toFixed(2)} ${(y1 + (y2 - y0) / 6).toFixed(2)} ${(x2 - (x3 - x1) / 6).toFixed(2)} ${(
      y2 -
      (y3 - y1) / 6
    ).toFixed(2)} ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }
  return `${path}Z`;
}

/**
 * Nested wobbly bands, like a contour map coloured by height, centred on 0,0 in a box 320 units wide. Fill them in
 * order and they stack into a heat map. The seed is a slide id: it shapes the bands and picks the palette, so each
 * slide differs and the share card matches the finale slide. More bands give smoother colour steps.
 */
export function contourRings(seed: string, bands = 7): ContourRing[] {
  const palette = HEAT[PALETTE_FOR[seed] ?? 'lilac'];
  const random = seeded(seed);
  const phaseA = random() * Math.PI * 2;
  const phaseB = random() * Math.PI * 2;
  const outer = 150;

  return Array.from({ length: bands }, (_, band) => {
    const share = band / Math.max(1, bands - 1);
    const radius = outer * (1 - share * 0.88);
    // Outer bands wobble more and lie flatter, like the slopes at the foot of a hill.
    const wobble = 0.1 + (1 - share) * 0.1;
    const points = Array.from({ length: POINTS }, (_, step): [number, number] => {
      const angle = (step / POINTS) * Math.PI * 2;
      const r = radius * (1 + wobble * Math.sin(2 * angle + phaseA + share * 2) + wobble * 0.6 * Math.sin(3 * angle + phaseB));
      return [Math.cos(angle) * r * 1.5, Math.sin(angle) * r * 0.62];
    });
    return { d: closedCurve(points), color: along(palette, share) };
  });
}
