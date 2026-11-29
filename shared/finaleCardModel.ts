import type { WrappedResponseV1 } from './contracts.js';
import { fillYear, futureWeeks, isFutureMonth, languageColor, weeklyTotals } from './yearShape.js';
import { productConfig } from '../src/config/product.js';

export interface FinaleCardLanguage {
  name: string;
  percentage: number;
  color: string;
}

export interface FinaleCardModel {
  login: string;
  displayName: string;
  avatarUrl: string;
  headlineTotal: number;
  /** Private contributions inside headlineTotal. Zero unless the user shows them on their profile. */
  privateContributions: number;
  reportingLabel: string;
  year: number;
  isYearToDate: boolean;
  archetypeDisplayName: string;
  badgeLabels: string[];
  /** Contributions per calendar week. This is the artwork on the card. */
  weeklyContributions: number[];
  /** Weeks entirely after the last covered day, parallel to weeklyContributions. */
  futureWeeks: boolean[];
  /** Twelve flags, January first, true for months that have not started yet. */
  futureMonths: boolean[];
  longestStreakDays: number;
  languages: FinaleCardLanguage[];
  productName: string;
}

/**
 * The single source of truth for finale content. The browser finale slide and
 * the server card renderer both build their view from this model, so the
 * downloadable card can never drift from what the story shows.
 */
export function buildFinaleCardModel(data: WrappedResponseV1): FinaleCardModel {
  const { year, through } = data.reporting;
  const days = fillYear(data.calendar, year, through);
  return {
    login: data.profile.login,
    displayName: data.profile.displayName ?? data.profile.login,
    avatarUrl: data.profile.avatarUrl,
    headlineTotal: data.totals.contributions,
    privateContributions: data.totals.privateContributions ?? 0,
    reportingLabel: data.reporting.displayLabel,
    year: data.reporting.year,
    isYearToDate: data.reporting.isYearToDate,
    archetypeDisplayName: data.archetype.displayName,
    badgeLabels: data.badges.map((badge) => badge.label),
    weeklyContributions: weeklyTotals(days),
    futureWeeks: futureWeeks(days),
    futureMonths: Array.from({ length: 12 }, (_, index) => isFutureMonth(year, index + 1, through)),
    longestStreakDays: data.longestStreak.days,
    languages: data.languages.available
      ? data.languages.values.map((language, index) => ({
          name: language.name,
          percentage: language.percentage,
          color: languageColor(language.color, index),
        }))
      : [],
    productName: productConfig.name,
  };
}
