import { useMemo } from 'react';

import { contourRings } from '../../../../shared/contourRings';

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
