import { describe, expect, it } from 'vitest';

import { wrappedResponseV1Schema } from '../../../shared/contracts';
import { sampleReport } from './sampleReport';

describe('landing sample report', () => {
  it('is a valid wrapped response, so the preview exercises the real slides', () => {
    expect(wrappedResponseV1Schema.safeParse(sampleReport).success).toBe(true);
  });

  it('adds up: every headline figure is derived from the sample calendar', () => {
    const total = sampleReport.calendar.reduce((sum, day) => sum + day.count, 0);
    const { commits, issues, pullRequests, pullRequestReviews } = sampleReport.totals;
    const parts = [commits, issues, pullRequests, pullRequestReviews].map((part) => (part.available ? part.count : 0));

    expect(sampleReport.totals.contributions).toBe(total);
    expect(parts.reduce((sum, part) => sum + part, 0)).toBe(total);
    expect(sampleReport.monthlyActivity.reduce((sum, month) => sum + month.count, 0)).toBe(total);
    expect(sampleReport.longestStreak.days).toBeGreaterThanOrEqual(30);
  });

  it('is the same on every load', async () => {
    const again = await import('./sampleReport');
    expect(again.sampleReport.calendar).toEqual(sampleReport.calendar);
  });
});
