import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type TouchEvent } from 'react';

import { Button } from '../../components/ui/Button';
import { analytics } from '../../lib/analytics';

export interface StorySlideDefinition {
  id: string;
  heading: string;
  render: () => ReactNode;
}

export interface StoryControllerProps {
  onExit: () => void;
  onReviewAllStats?: () => void;
  slides: StorySlideDefinition[];
}

const SWIPE_DISTANCE_THRESHOLD_PX = 48;
const SWIPE_VERTICAL_TOLERANCE_PX = 60;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function StoryController({ onExit, onReviewAllStats, slides }: StoryControllerProps) {
  const [index, setIndex] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const isFirstRender = useRef(true);

  const lastIndex = slides.length - 1;
  const current = slides[index];

  const goTo = useCallback(
    (nextIndex: number) => {
      setIndex(Math.min(Math.max(nextIndex, 0), lastIndex));
    },
    [lastIndex],
  );
  const next = useCallback(() => goTo(index + 1), [goTo, index]);
  const previous = useCallback(() => goTo(index - 1), [goTo, index]);
  const restart = useCallback(() => goTo(0), [goTo]);

  useEffect(() => {
    analytics.track({ name: 'slide_completed', payload: { slide: index + 1 } });
    if (index === lastIndex) analytics.track({ name: 'finale_reached', payload: {} });

    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [index, lastIndex]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (isEditableTarget(event.target)) return;

    if (event.key === 'ArrowRight' || event.key === ' ') {
      event.preventDefault();
      next();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      previous();
    }
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    const touch = event.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;

    const touch = event.changedTouches[0];
    if (!touch) return;

    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaY) > SWIPE_VERTICAL_TOLERANCE_PX) return;
    if (Math.abs(deltaX) < SWIPE_DISTANCE_THRESHOLD_PX) return;

    if (deltaX < 0) next();
    else previous();
  }

  return (
    <section
      aria-label="Your Wrapped story"
      className="story full-viewport-panel"
      onKeyDown={handleKeyDown}
      onTouchEnd={handleTouchEnd}
      onTouchStart={handleTouchStart}
    >
      <div className="story__progress" role="status">
        Slide {index + 1} of {slides.length}
      </div>

      <div aria-live="off" className="story__slide" key={current.id} role="group">
        <h2 className="story__heading" ref={headingRef} tabIndex={-1}>
          {current.heading}
        </h2>
        {current.render()}
      </div>

      <div className="story__controls">
        <Button aria-label="Previous slide" disabled={index === 0} onClick={previous} tone="secondary">
          Previous
        </Button>
        <Button aria-label="Restart story" onClick={restart} tone="quiet">
          Restart
        </Button>
        <Button aria-label="Exit story" onClick={onExit} tone="quiet">
          Exit
        </Button>
        {onReviewAllStats ? (
          <Button onClick={onReviewAllStats} tone="quiet">
            Review all stats
          </Button>
        ) : null}
        <Button aria-label="Next slide" disabled={index === lastIndex} onClick={next} tone="primary">
          Next
        </Button>
      </div>
    </section>
  );
}
