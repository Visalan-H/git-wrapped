import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';

import { analytics } from '../../lib/analytics';
import { ContourGlow } from './art/ContourGlow';
import { SlideActiveContext } from './art/motion';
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
}

/** A finger must travel this far before the story treats it as a drag and not a tap. */
const DRAG_START_PX = 10;
/** Share of the screen height a drag must cover to turn the page. */
const DRAG_COMMIT_SHARE = 0.16;
/** A quick flick turns the page even when it is short. In px per ms. */
const FLICK_SPEED = 0.45;
/** Wheel travel that turns one page, and the pause before the wheel can turn another. */
const WHEEL_STEP = 40;
const WHEEL_LOCK_MS = 650;
const PLATE_SWAP_MS = 700;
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

interface PlateProps {
  slide: StorySlideDefinition;
  at: number;
  current: boolean;
  headingRef?: RefObject<HTMLHeadingElement | null>;
}

/** One slide on the track. Memoised, so a drag or a sound toggle never re-renders the slides' charts. */
const Plate = memo(function Plate({ slide, at, current, headingRef }: PlateProps) {
  return (
    <div
      aria-hidden={current ? undefined : true}
      aria-live="off"
      className={current ? 'plate plate--current' : 'plate'}
      data-slide={slide.id}
      inert={!current}
      role={current ? 'group' : undefined}
      style={{ '--at': at } as CSSProperties}
    >
      <ContourGlow seed={slide.id} />
      <h2 className="story__heading" ref={headingRef} tabIndex={-1}>
        {slide.heading}
      </h2>
      <SlideActiveContext.Provider value={current}>{slide.render()}</SlideActiveContext.Provider>
    </div>
  );
});

interface Drag {
  pointerId: number;
  startY: number;
  startAt: number;
  moving: boolean;
}

export function StoryController({ onExit, onReviewAllStats, slides }: StoryControllerProps) {
  const [index, setIndex] = useState(0);
  // The slide the track last came to rest on. Neighbours mount around it, never during a glide.
  const [settled, setSettled] = useState(0);
  const [dragging, setDragging] = useState(false);

  const stageRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const drag = useRef<Drag | null>(null);
  const swallowClick = useRef(false);
  const wheelTravel = useRef(0);
  const wheelLockedUntil = useRef(0);
  const focusHeading = useRef(false);
  const swapTimer = useRef<number | undefined>(undefined);
  const exitArmed = useRef(false);
  const exitTimer = useRef<number | undefined>(undefined);
  const [exitHint, setExitHint] = useState(false);
  const indexRef = useRef(index);
  indexRef.current = index;

  const lastIndex = slides.length - 1;
  const current = slides[index];
  const sound = useSoundtrack(index, dragging);

  const goTo = useCallback(
    (nextIndex: number) => {
      const from = indexRef.current;
      const target = Math.min(Math.max(nextIndex, 0), lastIndex);
      if (target === from) return;

      focusHeading.current = true;
      setIndex(target);
      window.clearTimeout(swapTimer.current);
      swapTimer.current = window.setTimeout(() => setSettled(target), PLATE_SWAP_MS);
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
      // Without preventScroll the browser scrolls the stage to the heading mid-glide, and the page jumps.
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [index, lastIndex]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (isEditableTarget(event.target)) return;

      const forward = ['ArrowDown', 'ArrowRight', 'PageDown'].includes(event.key);
      const back = ['ArrowUp', 'ArrowLeft', 'PageUp'].includes(event.key);
      if (forward || (event.key === ' ' && !isActivatableTarget(event.target))) {
        event.preventDefault();
        next();
      } else if (back) {
        event.preventDefault();
        previous();
      } else if (event.key === 'Escape') {
        // One stray key press should not throw away the story. The first press asks.
        if (exitArmed.current) {
          onExit();
          return;
        }
        exitArmed.current = true;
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
    const stage = stageRef.current;
    if (!stage) return undefined;

    function handleWheel(event: WheelEvent) {
      if (event.ctrlKey) return;
      event.preventDefault();
      const now = performance.now();
      if (now < wheelLockedUntil.current) return;
      wheelTravel.current += event.deltaY;
      if (Math.abs(wheelTravel.current) < WHEEL_STEP) return;
      const forward = wheelTravel.current > 0;
      wheelTravel.current = 0;
      wheelLockedUntil.current = now + WHEEL_LOCK_MS;
      if (forward) next();
      else previous();
    }

    // React attaches wheel listeners as passive, and a passive listener cannot stop the page scrolling.
    stage.addEventListener('wheel', handleWheel, { passive: false });
    return () => stage.removeEventListener('wheel', handleWheel);
  }, [next, previous]);

  /**
   * Places the track on the current slide, plus a finger's offset. It writes the transform straight to the element:
   * going through React or a CSS variable would restyle every slide on every finger move.
   */
  const place = useCallback((offset: number) => {
    const track = trackRef.current;
    if (track) track.style.transform = `translate3d(0, calc(${indexRef.current * -100}% + ${offset.toFixed(1)}px), 0)`;
  }, []);

  useLayoutEffect(() => place(0), [index, place]);

  function handlePointerDown(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0 || drag.current) return;
    const now = performance.now();
    drag.current = { pointerId: event.pointerId, startY: event.clientY, startAt: now, moving: false };
  }

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;

    const offset = event.clientY - active.startY;
    if (!active.moving) {
      if (Math.abs(offset) < DRAG_START_PX) return;
      active.moving = true;
      setDragging(true);
      if (trackRef.current) trackRef.current.style.transition = 'none';
      stageRef.current?.setPointerCapture?.(event.pointerId);
    }

    // Pulling past the first or last slide meets resistance, so the edge is felt.
    const atEdge = (offset > 0 && indexRef.current === 0) || (offset < 0 && indexRef.current === lastIndex);
    place(atEdge ? offset * 0.25 : offset);
  }

  function endDrag(event: PointerEvent<HTMLElement>, cancelled: boolean) {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    drag.current = null;
    if (!active.moving) return;

    swallowClick.current = true;
    setDragging(false);
    // Hand the track back to its CSS transition, so it glides from where the finger let go.
    if (trackRef.current) trackRef.current.style.transition = '';
    place(0);
    if (cancelled) return;

    const offset = event.clientY - active.startY;
    const elapsed = Math.max(1, performance.now() - active.startAt);
    const height = stageRef.current?.clientHeight || window.innerHeight;
    const turns = Math.abs(offset) > height * DRAG_COMMIT_SHARE || Math.abs(offset) / elapsed > FLICK_SPEED;
    if (!turns) return;
    if (offset < 0) next();
    else previous();
  }

  function handleClickCapture(event: MouseEvent<HTMLElement>) {
    // The drag already did its job. The click the browser sends after it must not also press a button or a link.
    if (!swallowClick.current) return;
    swallowClick.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  // The slides either side of the resting one are ready, so a drag shows them and a glide never waits on a mount.
  const mounted = [...new Set([settled - 1, settled, settled + 1, index])]
    .filter((slideIndex) => slideIndex >= 0 && slideIndex <= lastIndex)
    .sort((a, b) => a - b);
  const isLast = index === lastIndex;
  const waitingForTap = index === 0 && sound.supported && sound.soundOn && !sound.started;

  return (
    <section
      aria-label="Your Wrapped story"
      className="story stage"
      data-slide={current.id}
      onClickCapture={handleClickCapture}
      onPointerCancel={(event) => endDrag(event, true)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => endDrag(event, false)}
      ref={stageRef}
    >
      <div className="story__track" ref={trackRef}>
        {mounted.map((slideIndex) => (
          <Plate
            at={slideIndex}
            current={slideIndex === index}
            headingRef={slideIndex === index ? headingRef : undefined}
            key={slides[slideIndex].id}
            slide={slides[slideIndex]}
          />
        ))}
      </div>

      <div className="story__top">
        <button aria-label="Exit story" className="story__icon" onClick={onExit} type="button">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M15 5 8 12l7 7" />
          </svg>
        </button>
        <div className="story__progress visually-hidden" role="status">
          Slide {index + 1} of {slides.length}
        </div>
        {sound.supported ? (
          <button
            aria-label={sound.soundOn ? 'Turn sound off' : 'Turn sound on'}
            aria-pressed={sound.soundOn}
            className={sound.soundOn && !sound.started ? 'story__icon story__icon--waiting' : 'story__icon'}
            onClick={sound.toggleSound}
            type="button"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path className="story__icon-fill" d="M4 9h4l5-4v14l-5-4H4z" />
              {sound.soundOn ? <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /> : <path d="M16 9l5 6M21 9l-5 6" />}
            </svg>
          </button>
        ) : null}
      </div>

      <div className="story__bottom">
        <div className="story__steps">
          <button
            aria-label="Previous slide"
            className="story__round story__round--previous"
            disabled={index === 0}
            onClick={previous}
            type="button"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M12 19V5M6 11l6-6 6 6" />
            </svg>
          </button>
          {isLast ? (
            <button aria-label="Restart story" className="story__round" onClick={restart} type="button">
              <span aria-hidden="true" className="story__round-label">
                Again
              </span>
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M5 12a7 7 0 1 0 2.2-5.1M5 4v4h4" />
              </svg>
            </button>
          ) : (
            <button aria-label="Next slide" className="story__round" onClick={next} type="button">
              <span aria-hidden="true" className="story__round-label">
                Next
              </span>
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M12 5v14M6 13l6 6 6-6" />
              </svg>
            </button>
          )}
        </div>

        {/* Phones only let sound start on a tap, never on a swipe. So the story opens on a tap, like Spotify's. */}
        {waitingForTap ? (
          <button className="story__pill" onClick={next} type="button">
            Let&apos;s go
          </button>
        ) : isLast ? null : (
          <button className="story__pill" onClick={() => goTo(lastIndex)} type="button">
            Share this story
          </button>
        )}

        {onReviewAllStats ? (
          <button aria-label="Review all stats" className="story__badge" onClick={onReviewAllStats} type="button">
            <span aria-hidden="true">All</span>
            <span aria-hidden="true">stats</span>
          </button>
        ) : null}
      </div>

      {exitHint ? (
        <p className="story__hint" role="status">
          Press Esc again to leave the story
        </p>
      ) : null}
    </section>
  );
}
