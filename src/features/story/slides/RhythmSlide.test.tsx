import { render, screen } from '@testing-library/react';

import { buildWrappedFixture } from '../../../../tests/fixtures';
import { RhythmSlide } from './RhythmSlide';

describe('RhythmSlide', () => {
  it('shows the precise peak hour when trustworthy', () => {
    render(
      <RhythmSlide
        data={buildWrappedFixture({
          activityTime: { available: true, value: { kind: 'PEAK_HOUR', utcHour: 22 }, sampleSize: 40, isComplete: true },
        })}
      />,
    );

    expect(screen.getByText(/peak around 22:00 utc/i)).toBeInTheDocument();
  });

  it('shows a broad band when only the band is trustworthy', () => {
    render(
      <RhythmSlide
        data={buildWrappedFixture({
          activityTime: { available: true, value: { kind: 'UTC_BAND', band: 'NIGHT' }, sampleSize: 40, isComplete: false },
        })}
      />,
    );

    expect(screen.getByText(/peak between 22:00 and 04:59 utc/i)).toBeInTheDocument();
    expect(screen.queryByText(/night|morning|evening|afternoon/i)).not.toBeInTheDocument();
  });

  it('centers on the archetype when no timestamp insight is trustworthy', () => {
    render(
      <RhythmSlide
        data={buildWrappedFixture({
          activityTime: { available: false, value: null, sampleSize: 2, isComplete: false, reason: 'INSUFFICIENT_DATA' },
        })}
      />,
    );

    expect(screen.queryByText(/utc/i)).not.toBeInTheDocument();
    expect(screen.getByText('The Builder')).toBeInTheDocument();
  });

  it('names the busiest weekday and sizes each day from the calendar', () => {
    const { container } = render(
      <RhythmSlide
        data={buildWrappedFixture({
          calendar: [
            { date: '2026-01-06', count: 16, weekday: 2 },
            { date: '2026-01-07', count: 4, weekday: 3 },
          ],
          busiestWeekdays: { weekdays: [2], count: 16, isTie: false },
        })}
      />,
    );

    expect(screen.getByText('Tuesday is your busiest day of the week.')).toBeInTheDocument();
    expect(screen.getByRole('listitem', { name: 'Tuesday: 16 contributions' })).toHaveClass('rhythm__dot--peak');
    const scales = [...container.querySelectorAll<HTMLElement>('.rhythm__dot')].map((dot) =>
      Number(dot.style.getPropertyValue('--scale')),
    );
    expect(scales).toEqual([0, 0, 1, 0.5, 0, 0, 0]);
  });

  it('uses neutral tied copy for multiple busiest weekdays', () => {
    render(
      <RhythmSlide data={buildWrappedFixture({ busiestWeekdays: { weekdays: [1, 3, 5], count: 10, isTie: true } })} />,
    );

    expect(screen.getByText(/equally active on monday, wednesday and friday/i)).toBeInTheDocument();
  });

  it("adds the viewer's own clock beside UTC", () => {
    render(
      <RhythmSlide
        data={buildWrappedFixture({
          activityTime: { available: true, value: { kind: 'PEAK_HOUR', utcHour: 22 }, sampleSize: 40, isComplete: true },
        })}
      />,
    );

    // The test runner's zone decides the second clock, so only its presence or absence is checked.
    const line = screen.getByText(/peak around 22:00 utc/i).textContent ?? '';
    const offset = new Date().getTimezoneOffset();
    if (offset === 0) expect(line).not.toMatch(/your time/);
    else expect(line).toMatch(/your time\.$/);
  });

  it('puts a number on the busiest weekday', () => {
    const { container } = render(<RhythmSlide data={buildWrappedFixture()} />);
    const count = container.querySelector('.rhythm__count');

    expect(count?.textContent).toMatch(/^[\d,]+ contributions, \d+% of\s*your year$/);
  });
});
