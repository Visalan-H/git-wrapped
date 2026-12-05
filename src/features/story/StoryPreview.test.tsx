import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { sampleReport } from '../landing/sampleReport';
import { StoryPreview } from './StoryPreview';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('StoryPreview', () => {
  it('is hidden from assistive technology and cannot take focus', () => {
    const { container } = render(<StoryPreview data={sampleReport} />);
    const preview = container.querySelector('.story-preview')!;

    expect(preview).toHaveAttribute('aria-hidden', 'true');
    expect(preview).toHaveAttribute('inert');
    expect(preview.querySelector('h2')).not.toBeInTheDocument();
  });

  it('holds on one slide when motion is reduced', () => {
    vi.useFakeTimers();
    const { container } = render(<StoryPreview data={sampleReport} intervalMs={100} />);
    const before = container.querySelector('.story-preview')!.getAttribute('data-slide');

    act(() => void vi.advanceTimersByTime(1000));

    expect(container.querySelector('.story-preview')).toHaveAttribute('data-slide', before!);
  });

  it('cycles through the real slides when motion is allowed', () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const { container } = render(<StoryPreview data={sampleReport} intervalMs={100} />);
    expect(container.querySelector('.story-preview')).toHaveAttribute('data-slide', 'opening');

    act(() => void vi.advanceTimersByTime(100));
    expect(container.querySelector('.story-preview')).toHaveAttribute('data-slide', 'at-a-glance');

    act(() => void vi.advanceTimersByTime(1000));
    expect(container.querySelector('.story-preview')).toHaveAttribute('data-slide', 'opening');
  });
});
