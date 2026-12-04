import { useMemo } from 'react';

import { contourRings } from '../../../../shared/contourRings';

/** A soft heat-map glow behind a slide, shaped and coloured by the slide's id so each one differs. */
export function ContourGlow({ seed }: { seed: string }) {
  const rings = useMemo(() => contourRings(seed), [seed]);

  return (
    <div aria-hidden="true" className="glow">
      <svg className="glow__rings" preserveAspectRatio="xMidYMid slice" viewBox="-160 -160 320 320">
        {rings.map((ring, index) => (
          <path d={ring.d} fill={ring.color} key={index} />
        ))}
      </svg>
    </div>
  );
}

/** The same glow, pinned behind a whole page outside the story, such as the landing or an error page. */
export function PageGlow({ seed }: { seed: string }) {
  return (
    <div aria-hidden="true" className="page-glow">
      <ContourGlow seed={seed} />
    </div>
  );
}
