import { useEffect, useMemo, useState } from 'react';

import type { WrappedResponseV1 } from '../../../shared/contracts';
import { usePrefersReducedMotion } from './art/motion';
import { buildStorySlides } from './storyModel';

export interface StoryPreviewProps {
  data: WrappedResponseV1;
  intervalMs?: number;
}

/**
 * A small, silent copy of the real story for the landing page. It renders the
 * same slide components at a reduced size and is hidden from assistive tech.
 */
export function StoryPreview({ data, intervalMs = 3400 }: StoryPreviewProps) {
  const slides = useMemo(() => buildStorySlides(data), [data]);
  const reducedMotion = usePrefersReducedMotion();
  // With reduced motion the preview holds still on the slide with the most to show.
  const [index, setIndex] = useState(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) return;
    const id = window.setInterval(() => setIndex((value) => (value + 1) % slides.length), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs, reducedMotion, slides.length]);

  const current = slides[index];

  return (
    <div aria-hidden="true" className="story-preview stage stage--mini" data-slide={current.id} inert>
      <div className="plate plate--enter-next" data-slide={current.id} key={current.id}>
        <p className="story__heading">
          <span className="story__heading-number">{String(index + 1).padStart(2, '0')}</span>
          {current.heading}
        </p>
        {current.render()}
      </div>
      <ol className="story__segments">
        {slides.map((slide, slideIndex) => (
          <li
            className={slideIndex <= index ? 'story__segment story__segment--done' : 'story__segment'}
            key={slide.id}
          />
        ))}
      </ol>
    </div>
  );
}
