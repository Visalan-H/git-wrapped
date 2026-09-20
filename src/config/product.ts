import { REPORTING_YEAR } from '../../shared/constants';

export const productConfig = {
  name: 'Git Wrapped',
  reportingYear: REPORTING_YEAR,
  canonicalBaseUrl: 'https://git-wrapped.example',
  publicDataDisclaimer:
    'Public GitHub data only. Private repositories are not included.',
  socialCard: {
    width: 1080,
    height: 1350,
  },
} as const;

export type ProductConfig = typeof productConfig;
