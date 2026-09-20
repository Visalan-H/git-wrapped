/**
 * Provisional beta-calibration thresholds. Do not change these values without
 * validating them against representative public-data fixtures.
 */
export const thresholds = {
  archetypes: {
    nightOwl: {
      minimumTimestampedActivities: 20,
      minimumShare: 0.4,
      utcHours: [22, 23, 0, 1, 2, 3, 4],
    },
    earlyBird: {
      minimumTimestampedActivities: 20,
      minimumShare: 0.4,
      utcHours: [5, 6, 7, 8, 9],
    },
    weekendWarrior: {
      minimumCalendarContributions: 20,
      minimumShare: 0.35,
    },
    consistencyChampion: {
      minimumLongestStreakDays: 30,
    },
    openSourceContributor: {
      minimumExternalPullRequestsOrReviews: 10,
      minimumExternalRepositoryCount: 3,
    },
  },
  badges: {
    dailyDriver: {
      minimumLongestStreakDays: 30,
    },
    shipIt: {
      minimumCommitsOrPullRequests: 100,
    },
    communityReviewer: {
      minimumReviews: 25,
    },
    projectStarter: {
      minimumRepositoriesCreated: 3,
    },
    polyglot: {
      minimumQualifyingLanguages: 5,
      minimumLanguageShare: 0.05,
    },
  },
} as const;

export type Thresholds = typeof thresholds;
