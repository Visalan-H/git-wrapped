import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type AnimationPlaybackControls,
  type MotionValue,
  type Variants,
} from 'motion/react';

import { analytics } from '../../lib/analytics';
import { ContourGlow } from './art/ContourGlow';
import { usePrefersReducedMotion } from './art/motion';
import { StoryPositionContext, useDistance, type StoryPosition } from './art/storyMotion';
import { useSoundtrack } from './music/useSoundtrack';
import { slideTheme, themeStyle } from './storyTheme';

export interface StorySlideDefinition {
  id: string;
  heading: string;
  render: () => ReactNode;
}

export interface StoryIntro {
  title: string;
  subtitle: string;
}

export interface StoryControllerProps {
  onExit: () => void;
  onReviewAllStats?: () => void;
  slides: StorySlideDefinition[];
  /** A first screen to tap. The tap starts the story, and lets the music play on phones, which need a tap for sound. */
  intro?: StoryIntro;
  /** The slide to open on, so a visitor who left mid-story comes back to the same place. */
  initialIndex?: number;
  /** Told each time the story moves to another slide. */
  onIndexChange?: (index: number) => void;
}

/** A finger must travel this far before the story treats it as a drag and not a tap. */
const DRAG_START_PX = 10;
/** How far, in slides, a release must be headed to turn the page. Finger speed counts towards it. */
const TURN_SHARE = 0.16;
/** How many seconds of the finger's speed a release carries forward when it decides where to land. */
const FLING_S = 0.18;
/** Past the first or last slide, the story follows the finger at this share, so the edge is felt. */
const EDGE_GIVE = 0.3;
/** Wheel travel that turns one page, and the pause before the wheel can turn another. */
const WHEEL_STEP = 40;
const WHEEL_LOCK_MS = 650;
/** How long a first Escape waits for a second one before the story carries on. */
const EXIT_CONFIRM_MS = 3000;
/** A soft spring: it carries the finger's speed into the glide, then settles without a bounce. */
const GLIDE = { type: 'spring', stiffness: 120, damping: 23, mass: 1, restDelta: 0.0005 } as const;
/** The words ride a second, softer spring behind the slide, so they drift in a beat after it. */
const WORDS_TRAIL = { stiffness: 120, damping: 22, restDelta: 0.0005 } as const;

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
/**
 * The start screen leaves in two beats: its words lift away one after another, then its ground fades to the first
 * slide. Only opacity and position move. A scale would make phones redraw the full-screen glow on every frame.
 */
const INTRO_LEAVE: Variants = {
  leave: {
    opacity: 0,
    pointerEvents: 'none',
    transition: { duration: 0.4, delay: 0.22, ease: EASE_OUT, staggerChildren: 0.04 },
  },
};
const INTRO_LINE: Variants = {
  leave: { opacity: 0, y: -18, transition: { duration: 0.28, ease: EASE_OUT } },
};
const INTRO_STILL: Variants = { leave: { opacity: 0, transition: { duration: 0 } } };

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function isActivatableTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.tagName === 'BUTTON' || target.tagName === 'A');
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

interface LayerProps {
  slide: StorySlideDefinition;
  position: StoryPosition;
}

/** A slide's glow. It travels with its slide, a little slower, and dims as it leaves, so the light blends between slides. */
const GlowLayer = memo(function GlowLayer({ slide, position }: LayerProps) {
  const distance = useDistance(position);
  // Fully faded one slide away, so a neighbour's glow never shows on a slide at rest.
  const opacity = useTransform(distance, (d) => clamp(1 - Math.abs(d), 0, 1) ** 0.6);
  const y = useTransform(distance, (d) => `${clamp(d, -1, 1) * 80}%`);
  const visibility = useTransform(distance, (d) => (Math.abs(d) >= 0.99 ? 'hidden' : 'visible'));

  return (
    <motion.div aria-hidden="true" className="glow-layer" data-slide={slide.id} style={{ opacity, y, visibility }}>
      <ContourGlow seed={slide.id} />
    </motion.div>
  );
});

interface PlateProps extends LayerProps {
  current: boolean;
  reducedMotion: boolean;
  headingRef?: RefObject<HTMLHeadingElement | null>;
}

/** A slide's words and charts. Memoised, so a drag or a sound toggle never re-renders the charts. */
const Plate = memo(function Plate({ slide, position, current, reducedMotion, headingRef }: PlateProps) {
  const distance = useDistance(position);
  const trailing = useSpring(position.progress, WORDS_TRAIL);
  // Under reduced motion the words sit with the slide instead of drifting in behind it.
  const wordsProgress = reducedMotion ? position.progress : trailing;
  const words = useMemo(() => ({ progress: wordsProgress, at: position.at }), [wordsProgress, position.at]);
  // The slide travels a full screen with the finger, like a feed, and dims only a little as it goes.
  const opacity = useTransform(distance, (d) => clamp(1 - Math.abs(d) * 0.45, 0, 1));
  const y = useTransform(distance, (d) => `${clamp(d, -1, 1) * 100}%`);
  const offScreen = useTransform(distance, (d) => (Math.abs(d) >= 0.99 ? 'hidden' : 'visible'));

  return (
    <motion.div
      aria-hidden={current ? undefined : true}
      aria-live="off"
      className={current ? 'plate plate--current' : 'plate'}
      data-slide={slide.id}
      inert={!current}
      role={current ? 'group' : undefined}
      style={{ ...themeStyle(slide.id), opacity, y, visibility: current ? 'visible' : offScreen }}
    >
      <h2 className="story__heading" ref={headingRef} tabIndex={-1}>
        <span className="story__heading-text">{slide.heading}</span>
      </h2>
      <StoryPositionContext.Provider value={words}>
        {slide.render()}
      </StoryPositionContext.Provider>
    </motion.div>
  );
});

interface Drag {
  pointerId: number;
  startY: number;
  startProgress: number;
  startIndex: number;
  samples: { y: number; at: number }[];
  moving: boolean;
}

/** The finger's speed over its last tenth of a second, in px per ms. Negative is upward. */
function fingerSpeed(samples: Drag['samples']): number {
  const last = samples[samples.length - 1];
  const first = samples.find((sample) => last.at - sample.at <= 100) ?? last;
  const elapsed = last.at - first.at;
  return elapsed > 0 ? (last.y - first.y) / elapsed : 0;
}

function useGround(progress: MotionValue<number>, slides: StorySlideDefinition[]): MotionValue<string> {
  const grounds = slides.map((slide) => slideTheme(slide.id).ground);
  // Motion needs two stops to blend between. A one-slide story simply holds its ground.
  const stops = grounds.length > 1 ? grounds.map((_, index) => index) : [0, 1];
  return useTransform(progress, stops, grounds.length > 1 ? grounds : [grounds[0], grounds[0]]);
}

export function StoryController({
  onExit,
  onReviewAllStats,
  slides,
  intro,
  initialIndex = 0,
  onIndexChange,
}: StoryControllerProps) {
  const openAt = clamp(Math.round(initialIndex), 0, slides.length - 1);
  const [index, setIndex] = useState(openAt);
  const [started, setStarted] = useState(!intro);
  const startedRef = useRef(started);
  startedRef.current = started;
  // The slide the story last came to rest on. Neighbours mount around it, never during a glide.
  const [settled, setSettled] = useState(openAt);
  const [dragging, setDragging] = useState(false);
  // Until the visitor first moves the story, a hint shows them how: swipe up.
  const [moved, setMoved] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  const progress = useMotionValue(openAt);
  const ground = useGround(progress, slides);
  const glide = useRef<AnimationPlaybackControls | null>(null);
  const stageRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const drag = useRef<Drag | null>(null);
  const swallowClick = useRef(false);
  const wheelTravel = useRef(0);
  const wheelLockedUntil = useRef(0);
  const focusHeading = useRef(false);
  const exitArmed = useRef(false);
  const exitTimer = useRef<number | undefined>(undefined);
  const [exitHint, setExitHint] = useState(false);
  const indexRef = useRef(index);
  indexRef.current = index;

  const lastIndex = slides.length - 1;
  const current = slides[index];
  const sound = useSoundtrack(index, dragging);
  const positions = useMemo(() => slides.map((_, at) => ({ progress, at })), [progress, slides]);

  /** Glides to a slide. `velocity`, in slides per second, carries a fling's speed into the glide. */
  const goTo = useCallback(
    (nextIndex: number, velocity = 0) => {
      const target = clamp(nextIndex, 0, lastIndex);
      if (target !== indexRef.current) {
        focusHeading.current = true;
        setMoved(true);
        setIndex(target);
      }
      glide.current?.stop();
      // Only the slides either side are mounted, so a longer jump cuts instead of gliding over empty ground.
      const cut = reducedMotion || Math.abs(target - progress.get()) > 1.5;
      glide.current = animate(progress, target, {
        ...(cut ? { duration: 0 } : { ...GLIDE, velocity }),
        onComplete: () => setSettled(target),
      });
    },
    [lastIndex, progress, reducedMotion],
  );
  const next = useCallback(() => goTo(indexRef.current + 1), [goTo]);
  const previous = useCallback(() => goTo(indexRef.current - 1), [goTo]);
  const restart = useCallback(() => goTo(0), [goTo]);

  useEffect(() => () => glide.current?.stop(), []);
  useEffect(() => () => window.clearTimeout(exitTimer.current), []);

  // The start button unmounts when tapped, so focus moves to the first slide instead of falling to the page.
  const hadIntro = useRef(!started);
  useEffect(() => {
    if (started && hadIntro.current) {
      hadIntro.current = false;
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [started]);

  const onIndexChangeRef = useRef(onIndexChange);
  onIndexChangeRef.current = onIndexChange;

  useEffect(() => {
    onIndexChangeRef.current?.(index);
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
      if (!startedRef.current) {
        // The intro's own button answers Enter and Space. An arrow key starts the story too.
        if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(event.key)) setStarted(true);
        return;
      }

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
      if (!startedRef.current) return;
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

  function stageHeight() {
    return stageRef.current?.clientHeight || window.innerHeight;
  }

  function handlePointerDown(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0 || drag.current || !startedRef.current) return;
    drag.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startProgress: progress.get(),
      startIndex: indexRef.current,
      samples: [{ y: event.clientY, at: performance.now() }],
      moving: false,
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;

    const offset = event.clientY - active.startY;
    if (!active.moving) {
      if (Math.abs(offset) < DRAG_START_PX) return;
      active.moving = true;
      // A finger that lands mid-glide catches the story where it is.
      glide.current?.stop();
      active.startProgress = progress.get();
      active.startY = event.clientY;
      setDragging(true);
      setMoved(true);
      stageRef.current?.setPointerCapture?.(event.pointerId);
    }

    const now = performance.now();
    active.samples.push({ y: event.clientY, at: now });
    if (active.samples.length > 8) active.samples.shift();

    const raw = active.startProgress - (event.clientY - active.startY) / stageHeight();
    const given = raw < 0 ? raw * EDGE_GIVE : raw > lastIndex ? lastIndex + (raw - lastIndex) * EDGE_GIVE : raw;
    progress.set(given);
  }

  function endDrag(event: PointerEvent<HTMLElement>, cancelled: boolean) {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    drag.current = null;
    if (!active.moving) return;

    swallowClick.current = true;
    setDragging(false);
    if (cancelled) {
      goTo(active.startIndex);
      return;
    }

    active.samples.push({ y: event.clientY, at: performance.now() });
    // Slides per second. A finger moving up carries the story forward.
    const velocity = (-fingerSpeed(active.samples) * 1000) / stageHeight();
    const headed = progress.get() + velocity * FLING_S - active.startIndex;
    const step = headed > TURN_SHARE ? 1 : headed < -TURN_SHARE ? -1 : 0;
    goTo(active.startIndex + step, velocity);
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
      style={themeStyle(current.id)}
    >
      <div className="story__top">
        <button aria-label="Exit story" className="story__icon" onClick={onExit} type="button">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M6 6l12 12M18 6 6 18" />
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

      <motion.div aria-hidden="true" className="story__ground" style={{ backgroundColor: ground }}>
        {mounted.map((slideIndex) => (
          <GlowLayer key={slides[slideIndex].id} position={positions[slideIndex]} slide={slides[slideIndex]} />
        ))}
      </motion.div>

      {mounted.map((slideIndex) => (
        <Plate
          current={slideIndex === index}
          headingRef={slideIndex === index ? headingRef : undefined}
          key={slides[slideIndex].id}
          position={positions[slideIndex]}
          reducedMotion={reducedMotion}
          slide={slides[slideIndex]}
        />
      ))}

      {started && !moved && index === 0 ? (
        <div aria-hidden="true" className="story__swipe-hint">
          <span className="story__swipe-arrows">
            <svg viewBox="0 0 24 24">
              <path d="M6 15l6-6 6 6" />
            </svg>
            <svg viewBox="0 0 24 24">
              <path d="M6 15l6-6 6 6" />
            </svg>
          </span>
          <span className="story__swipe-label">Swipe up</span>
        </div>
      ) : null}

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

        {isLast ? null : (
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

      <AnimatePresence>
        {started ? null : intro ? (
          <motion.button
            aria-label={`${intro.title}, ${intro.subtitle}. Tap to start`}
            autoFocus
            className="story__intro"
            exit="leave"
            key="intro"
            onClick={() => setStarted(true)}
            type="button"
            variants={reducedMotion ? INTRO_STILL : INTRO_LEAVE}
          >
            <span aria-hidden="true" className="glow-layer" data-slide="intro">
              <ContourGlow seed="finale" />
            </span>
            <motion.span className="story__intro-kicker" variants={reducedMotion ? INTRO_STILL : INTRO_LINE}>
              Git Wrapped
            </motion.span>
            <motion.span className="story__intro-title" variants={reducedMotion ? INTRO_STILL : INTRO_LINE}>
              {intro.title}
            </motion.span>
            <motion.span className="story__intro-subtitle" variants={reducedMotion ? INTRO_STILL : INTRO_LINE}>
              {intro.subtitle}
            </motion.span>
            <motion.span className="story__intro-lift" variants={reducedMotion ? INTRO_STILL : INTRO_LINE}>
              <span className="story__intro-cta">Tap to start</span>
            </motion.span>
          </motion.button>
        ) : null}
      </AnimatePresence>

      {exitHint ? (
        <p className="story__hint" role="status">
          Press Esc again to leave the story
        </p>
      ) : null}
    </section>
  );
}
