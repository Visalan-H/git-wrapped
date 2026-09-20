import type { WrappedResponseV1 } from './contracts';
import { productConfig } from '../src/config/product';

export interface FinaleCardModel {
  login: string;
  displayName: string;
  avatarUrl: string;
  headlineTotal: number;
  reportingLabel: string;
  archetypeDisplayName: string;
  badgeLabels: string[];
  productName: string;
}

/**
 * The single source of truth for finale content. The browser finale slide and
 * the server PNG renderer must both build their view from this model so the
 * downloadable card can never drift from what the story shows.
 */
export function buildFinaleCardModel(data: WrappedResponseV1): FinaleCardModel {
  return {
    login: data.profile.login,
    displayName: data.profile.displayName ?? data.profile.login,
    avatarUrl: data.profile.avatarUrl,
    headlineTotal: data.totals.contributions,
    reportingLabel: data.reporting.displayLabel,
    archetypeDisplayName: data.archetype.displayName,
    badgeLabels: data.badges.map((badge) => badge.label),
    productName: productConfig.name,
  };
}
