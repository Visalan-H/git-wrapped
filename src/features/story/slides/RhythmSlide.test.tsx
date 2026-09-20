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

    expect(screen.getByText(/most active around 10:00 pm utc/i)).toBeInTheDocument();
  });

  it('shows a broad band when only the band is trustworthy', () => {
    render(
      <RhythmSlide
        data={buildWrappedFixture({
          activityTime: { available: true, value: { kind: 'UTC_BAND', band: 'NIGHT' }, sampleSize: 40, isComplete: false },
        })}
      />,
    );

    expect(screen.getByText(/most active late at night \(utc\)/i)).toBeInTheDocument();
  });

  it('centers on the archetype when no timestamp insight is trustworthy', () => {
    render(
      <RhythmSlide
        data={buildWrappedFixture({
          activityTime: { available: false, value: null, sampleSize: 2, isComplete: false, reason: 'INSUFFICIENT_DATA' },
        })}
      />,
    );

    expect(screen.queryByText(/most active/i)).not.toBeInTheDocument();
    expect(screen.getByText('The Builder')).toBeInTheDocument();
  });
});
