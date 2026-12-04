/**
 * Provisional beta-calibration thresholds. Do not change these values without
 * validating them against representative public-data fixtures.
 *
 * There are no time-of-day archetypes. GitHub reports contribution events in
 * UTC with no author offset, so an hour of the day cannot be placed in the
 * author's local time.
 */
export const thresholds = {
  activityTime: {
    minimumTimestampedActivities: 20,
  },
  archetypes: {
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
    sprinter: {
      minimumCalendarContributions: 20,
      minimumMonthShare: 0.4,
    },
    reviewer: {
      minimumReviews: 25,
    },
    polyglot: {
      minimumQualifyingLanguages: 5,
      minimumLanguageShare: 0.05,
    },
    builder: {
      minimumCommitsOrPullRequests: 100,
    },
    behindTheScenes: {
      minimumTotalContributions: 100,
      minimumPrivateShare: 0.5,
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
  },
} as const;

export type Thresholds = typeof thresholds;
