import {
  REPORTING_WINDOW_END,
  REPORTING_WINDOW_START,
} from '../../shared/constants';
import { productConfig } from '../config/product';

export type ReportingWindow = {
  year: typeof productConfig.reportingYear;
  from: string;
  to: string;
  isYearToDate: boolean;
  displayLabel: string;
};

const reportingStart = new Date(REPORTING_WINDOW_START);
const reportingEnd = new Date(REPORTING_WINDOW_END);

/**
 * Produces an inclusive UTC reporting window. Instants before 2026 are not a
 * supported preview mode and deliberately throw instead of silently reporting
 * an invalid or empty window.
 */
export function getReportingWindow(now: Date = new Date()): ReportingWindow {
  if (Number.isNaN(now.getTime())) {
    throw new RangeError('A valid date is required to create a reporting window.');
  }

  if (now < reportingStart) {
    throw new RangeError('Git Wrapped reporting begins on 2026-01-01T00:00:00.000Z.');
  }

  const isYearToDate = now < reportingEnd;

  return {
    year: productConfig.reportingYear,
    from: REPORTING_WINDOW_START,
    to: (isYearToDate ? now : reportingEnd).toISOString(),
    isYearToDate,
    displayLabel: isYearToDate
      ? `${productConfig.reportingYear} so far`
      : String(productConfig.reportingYear),
  };
}
