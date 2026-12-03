import { useMemo } from 'react';

const RING_COLORS = ['#b9a8ff', '#7fe6f2', '#c8f53c', '#ff8a6b', '#ff5fbf'];
const RING_COUNT = 11;
const POINTS = 56;

function seeded(text: string): () => number {
  let state = 2166136261;
  for (const char of text) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507);
    state = Math.imul(state ^ (state >>> 13), 3266489909);
    return ((state ^= state >>> 16) >>> 0) / 4294967296;
  };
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

function contourRings(seed: string): { d: string; color: string }[] {
  const random = seeded(seed);
  const phaseA = random() * Math.PI * 2;
  const phaseB = random() * Math.PI * 2;
  const offset = Math.floor(random() * RING_COLORS.length);

  return Array.from({ length: RING_COUNT }, (_, ring) => {
    const radius = 14 + ring * 13;
    // Outer rings wobble more, like contour lines spreading down a hill.
    const wobble = 0.05 + ring * 0.012;
    const points = Array.from({ length: POINTS }, (_, step): [number, number] => {
      const angle = (step / POINTS) * Math.PI * 2;
      const r = radius * (1 + wobble * Math.sin(2 * angle + phaseA + ring * 0.35) + wobble * 0.6 * Math.sin(3 * angle + phaseB));
      return [Math.cos(angle) * r * 1.35, Math.sin(angle) * r];
    });
    return { d: closedCurve(points), color: RING_COLORS[(ring + offset) % RING_COLORS.length] };
  }).reverse();
}

/** Soft, glowing contour rings behind a slide, shaped by the slide's id so each one differs. */
export function ContourGlow({ seed }: { seed: string }) {
  const rings = useMemo(() => contourRings(seed), [seed]);

  return (
    <div aria-hidden="true" className="glow">
      <svg className="glow__rings" preserveAspectRatio="xMidYMid slice" viewBox="-160 -160 320 320">
        {rings.map((ring, index) => (
          <path d={ring.d} key={index} stroke={ring.color} />
        ))}
      </svg>
    </div>
  );
}
