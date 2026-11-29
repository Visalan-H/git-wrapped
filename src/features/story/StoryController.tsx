import { useCallback, useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react';

import { analytics } from '../../lib/analytics';
import { usePrefersReducedMotion } from './art/motion';
import { useSoundtrack } from './music/useSoundtrack';

export interface StorySlideDefinition {
  id: string;
  heading: string;
  render: () => ReactNode;
}

export interface StoryControllerProps {
  onExit: () => void;
  onReviewAllStats?: () => void;
  slides: StorySlideDefinition[];
  /** Advance on a timer. Always off for visitors who prefer reduced motion. */
  autoPlay?: boolean;
}

const SWIPE_DISTANCE_THRESHOLD_PX = 48;
const SWIPE_VERTICAL_TOLERANCE_PX = 60;
const HOLD_THRESHOLD_MS = 350;
const PLATE_SWAP_MS = 560;
/** How long a first Escape waits for a second one before the story carries on. */
const EXIT_CONFIRM_MS = 3000;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function isActivatableTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.tagName === 'BUTTON' || target.tagName === 'A');
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function StoryController({ onExit, onReviewAllStats, slides, autoPlay = true }: StoryControllerProps) {
  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [direction, setDirection] = useState<'next' | 'previous'>('next');
  const [userPaused, setUserPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  const headingRef = useRef<HTMLHeadingElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const pointerDownAt = useRef(0);
  const wasHold = useRef(false);
  const focusHeading = useRef(false);
  const swapTimer = useRef<number | undefined>(undefined);
  const exitArmed = useRef(false);
  const exitTimer = useRef<number | undefined>(undefined);
  const [exitHint, setExitHint] = useState(false);
  const indexRef = useRef(index);
  indexRef.current = index;

  const lastIndex = slides.length - 1;
  const current = slides[index];
  const canAutoPlay = autoPlay && !reducedMotion;
  const playing = canAutoPlay && !userPaused && !held && index < lastIndex;
  const sound = useSoundtrack(index, userPaused || held);

  const goTo = useCallback(
    (nextIndex: number, options: { byUser?: boolean } = {}) => {
      const from = indexRef.current;
      const target = Math.min(Math.max(nextIndex, 0), lastIndex);
      if (target === from) return;

      focusHeading.current = options.byUser ?? true;
      setDirection(target > from ? 'next' : 'previous');
      setLeaving(from);
      setIndex(target);
      window.clearTimeout(swapTimer.current);
      swapTimer.current = window.setTimeout(() => setLeaving(null), PLATE_SWAP_MS);
    },
    [lastIndex],
  );
  const next = useCallback(() => goTo(indexRef.current + 1), [goTo]);
  const previous = useCallback(() => goTo(indexRef.current - 1), [goTo]);
  const restart = useCallback(() => goTo(0), [goTo]);

  useEffect(() => () => window.clearTimeout(swapTimer.current), []);
  useEffect(() => () => window.clearTimeout(exitTimer.current), []);

  useEffect(() => {
    analytics.track({ name: 'slide_completed', payload: { slide: index + 1 } });
    if (index === lastIndex) analytics.track({ name: 'finale_reached', payload: {} });

    if (focusHeading.current) {
      focusHeading.current = false;
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [index, lastIndex]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (isEditableTarget(event.target)) return;

      if (event.key === 'ArrowRight' || (event.key === ' ' && !isActivatableTarget(event.target))) {
        event.preventDefault();
        setUserPaused(true);
        next();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setUserPaused(true);
        previous();
      } else if (event.key === 'Escape') {
        // One stray key press should not throw away the story. The first press pauses and asks.
        if (exitArmed.current) {
          onExit();
          return;
        }
        exitArmed.current = true;
        setUserPaused(true);
        setExitHint(true);
        window.clearTimeout(exitTimer.current);
        exitTimer.current = window.setTimeout(() => {
          exitArmed.current = false;
          setExitHint(false);
        }, EXIT_CONFIRM_MS);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [next, onExit, previous]);

  useEffect(() => {
    const release = () => setHeld(false);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', release);
    };
  }, []);

  function handleTouchStart(event: TouchEvent<HTMLElement>) {
    const touch = event.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  }

  function handleTouchEnd(event: TouchEvent<HTMLElement>) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;

    const touch = event.changedTouches[0];
    if (!touch) return;

    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaY) > SWIPE_VERTICAL_TOLERANCE_PX) return;
    if (Math.abs(deltaX) < SWIPE_DISTANCE_THRESHOLD_PX) return;

    // The swipe already moved the story, so the tap that follows must not move it again.
    wasHold.current = true;
    if (deltaX < 0) next();
    else previous();
  }

  function handleZonePointerDown() {
    pointerDownAt.current = performance.now();
    wasHold.current = false;
    setHeld(true);
  }

  function handleZonePointerUp() {
    if (performance.now() - pointerDownAt.current > HOLD_THRESHOLD_MS) wasHold.current = true;
  }

  function handleZoneClick(move: () => void) {
    // Releasing a press-and-hold resumes the story. It should not also turn the page.
    if (wasHold.current) {
      wasHold.current = false;
      return;
    }
    move();
  }

  const visible = leaving !== null && leaving !== index ? [leaving, index] : [index];

  return (
    <section
      aria-label="Your Wrapped story"
      className="story stage"
      data-playing={playing}
      data-slide={current.id}
      onTouchEnd={handleTouchEnd}
      onTouchStart={handleTouchStart}
    >
      {visible.map((slideIndex) => {
        const slide = slides[slideIndex];
        const isCurrent = slideIndex === index;
        return (
          <div
            aria-hidden={isCurrent ? undefined : true}
            aria-live="off"
            className={isCurrent ? `plate plate--enter-${direction}` : 'plate plate--leaving'}
            data-slide={slide.id}
            inert={!isCurrent}
            key={slide.id}
            role={isCurrent ? 'group' : undefined}
          >
            <h2 className="story__heading" ref={isCurrent ? headingRef : undefined} tabIndex={-1}>
              <span aria-hidden="true" className="story__heading-number">
                {pad(slideIndex + 1)}
              </span>
              {slide.heading}
            </h2>
            {slide.render()}
          </div>
        );
      })}

      {/* Tap zones sit under the slide. The named buttons at the edges do the same job for keyboards and pointers. */}
      <div
        aria-hidden="true"
        className="story__zone story__zone--previous"
        onClick={() => handleZoneClick(previous)}
        onPointerDown={handleZonePointerDown}
        onPointerUp={handleZonePointerUp}
      />
      <div
        aria-hidden="true"
        className="story__zone story__zone--next"
        onClick={() => handleZoneClick(next)}
        onPointerDown={handleZonePointerDown}
        onPointerUp={handleZonePointerUp}
      />

      <button
        aria-label="Previous slide"
        className="story__step story__step--previous"
        disabled={index === 0}
        onClick={() => handleZoneClick(previous)}
        onPointerDown={handleZonePointerDown}
        onPointerUp={handleZonePointerUp}
        type="button"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="M15 4 7 12l8 8" />
        </svg>
      </button>
      <button
        aria-label="Next slide"
        className="story__step story__step--next"
        disabled={index === lastIndex}
        onClick={() => handleZoneClick(next)}
        onPointerDown={handleZonePointerDown}
        onPointerUp={handleZonePointerUp}
        type="button"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="m9 4 8 8-8 8" />
        </svg>
      </button>

      <div className="story__chrome">
        <ol aria-hidden="true" className="story__segments">
          {slides.map((slide, slideIndex) => (
            <li
              className={
                slideIndex < index
                  ? 'story__segment story__segment--done'
                  : slideIndex === index
                    ? 'story__segment story__segment--current'
                    : 'story__segment'
              }
              key={slide.id}
            >
              {slideIndex === index && canAutoPlay && index < lastIndex ? (
                <span
                  className="story__segment-fill"
                  key={`${slide.id}-fill`}
                  onAnimationEnd={() => goTo(index + 1, { byUser: false })}
                />
              ) : null}
            </li>
          ))}
        </ol>

        <div className="story__bar">
          <p aria-hidden="true" className="story__counter">
            {pad(index + 1)}/{pad(slides.length)}
          </p>
          <div className="story__progress visually-hidden" role="status">
            Slide {index + 1} of {slides.length}
          </div>

          <div className="story__controls">
            {canAutoPlay ? (
              <button
                aria-label={userPaused ? 'Play story' : 'Pause story'}
                aria-pressed={userPaused}
                className="story__control"
                disabled={index === lastIndex}
                onClick={() => setUserPaused((paused) => !paused)}
                type="button"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  {userPaused ? <path d="M8 5v14l11-7z" /> : <path d="M7 5h4v14H7zM13 5h4v14h-4z" />}
                </svg>
              </button>
            ) : null}
            {sound.supported ? (
              <button
                aria-label={sound.soundOn ? 'Turn sound off' : 'Turn sound on'}
                aria-pressed={sound.soundOn}
                className="story__control"
                onClick={sound.toggleSound}
                type="button"
              >
                <svg aria-hidden="true" className="story__control-stroke" viewBox="0 0 24 24">
                  <path className="story__control-fill" d="M4 9h4l5-4v14l-5-4H4z" />
                  {sound.soundOn ? <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /> : <path d="M16 9l5 6M21 9l-5 6" />}
                </svg>
              </button>
            ) : null}
            <button aria-label="Restart story" className="story__control" onClick={restart} type="button">
              <svg aria-hidden="true" className="story__control-stroke" viewBox="0 0 24 24">
                <path d="M5 12a7 7 0 1 0 2.2-5.1M5 4v4h4" />
              </svg>
            </button>
            {onReviewAllStats ? (
              <button
                aria-label="Review all stats"
                className="story__control story__control--text"
                onClick={onReviewAllStats}
                type="button"
              >
                All stats
              </button>
            ) : null}
            <button aria-label="Exit story" className="story__control" onClick={onExit} type="button">
              <svg aria-hidden="true" className="story__control-stroke" viewBox="0 0 24 24">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {exitHint ? (
        <p className="story__hint" role="status">
          Press Esc again to leave the story
        </p>
      ) : null}
    </section>
  );
}
