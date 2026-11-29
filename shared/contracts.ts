import { z } from 'zod';
import {
  GITHUB_USERNAME_PATTERN,
  PUBLIC_API_ERROR_CODES,
  PUBLIC_API_ERROR_MESSAGES,
  REPORTING_YEAR,
} from './constants.js';

const nonNegativeInteger = z.number().int().nonnegative();
const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD.')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  }, 'Expected a real calendar date.');
const utcInstant = z
  .string()
  .datetime({ offset: true, message: 'Expected an ISO 8601 UTC instant.' })
  .refine((value) => value.endsWith('Z'), 'Expected a UTC instant ending in Z.');

/** Validates a GitHub login without changing its casing or whitespace. */
export const githubUsernameSchema = z
  .string()
  .min(1)
  .max(39)
  .regex(GITHUB_USERNAME_PATTERN, 'Enter a valid GitHub username.');

export type GitHubUsername = z.infer<typeof githubUsernameSchema>;

export function isGitHubUsername(value: string): value is GitHubUsername {
  return githubUsernameSchema.safeParse(value).success;
}

const unavailableReasonSchema = z.enum([
  'NOT_FETCHED',
  'NOT_SUPPORTED',
  'INSUFFICIENT_DATA',
  'INCOMPLETE_DATA',
  'UPSTREAM_UNAVAILABLE',
]);

export const metricAvailabilitySchema = z.discriminatedUnion('available', [
  z.object({ available: z.literal(true) }).strict(),
  z
    .object({
      available: z.literal(false),
      reason: unavailableReasonSchema,
    })
    .strict(),
]);

const contributionTypeTotalSchema = z.discriminatedUnion('available', [
  z
    .object({
      available: z.literal(true),
      count: nonNegativeInteger,
    })
    .strict(),
  z
    .object({
      available: z.literal(false),
      count: z.null(),
      reason: unavailableReasonSchema,
    })
    .strict(),
]);

const profileSchema = z
  .object({
    login: githubUsernameSchema,
    displayName: z.string().min(1).nullable(),
    avatarUrl: z.string().url(),
    githubUrl: z.string().url(),
  })
  .strict();

const reportingSchema = z
  .object({
    year: z.literal(REPORTING_YEAR),
    from: utcInstant,
    to: utcInstant,
    /** The last day the report covers, in the visitor's calendar. */
    through: calendarDate,
    /** Days from January 1 through `through`. Per-day figures divide by this, never by 365. */
    elapsedDays: z.number().int().min(1).max(366),
    isYearToDate: z.boolean(),
    displayLabel: z.string().min(1),
  })
  .strict();

const calendarEntrySchema = z
  .object({
    date: calendarDate,
    count: nonNegativeInteger,
    weekday: z.number().int().min(0).max(6),
  })
  .strict();

const monthlyActivitySchema = z
  .object({
    month: z.number().int().min(1).max(12),
    count: nonNegativeInteger,
  })
  .strict();

const biggestDaysSchema = z
  .object({
    dates: z.array(calendarDate).min(1),
    count: nonNegativeInteger,
    isTie: z.boolean(),
  })
  .strict();

const longestStreakSchema = z.union([
  z
    .object({
      days: z.literal(0),
      from: z.null(),
      to: z.null(),
    })
    .strict(),
  z
    .object({
      days: z.number().int().positive(),
      from: calendarDate,
      to: calendarDate,
    })
    .strict(),
]);

const busiestWeekdaysSchema = z
  .object({
    weekdays: z.array(z.number().int().min(0).max(6)).min(1),
    count: nonNegativeInteger,
    isTie: z.boolean(),
  })
  .strict();

const activityTimeSchema = z.discriminatedUnion('available', [
  z
    .object({
      available: z.literal(true),
      value: z.discriminatedUnion('kind', [
        z
          .object({
            kind: z.literal('PEAK_HOUR'),
            utcHour: z.number().int().min(0).max(23),
          })
          .strict(),
        z
          .object({
            kind: z.literal('UTC_BAND'),
            band: z.enum(['NIGHT', 'MORNING', 'AFTERNOON', 'EVENING']),
          })
          .strict(),
      ]),
      sampleSize: nonNegativeInteger,
      isComplete: z.boolean(),
    })
    .strict(),
  z
    .object({
      available: z.literal(false),
      value: z.null(),
      sampleSize: nonNegativeInteger,
      isComplete: z.boolean(),
      reason: unavailableReasonSchema,
    })
    .strict(),
]);

const languagesSchema = z.discriminatedUnion('available', [
  z
    .object({
      available: z.literal(true),
      values: z.array(
        z
          .object({
            rank: z.number().int().positive(),
            name: z.string().min(1),
            bytes: nonNegativeInteger,
            percentage: z.number().min(0).max(100),
            color: z.string().min(1).nullable(),
          })
          .strict(),
      ),
      repositorySample: z
        .object({
          examined: nonNegativeInteger,
          totalPublic: nonNegativeInteger,
          isComplete: z.boolean(),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      available: z.literal(false),
      values: z.null(),
      repositorySample: z.null(),
      reason: unavailableReasonSchema,
    })
    .strict(),
]);

const repositoriesSchema = z.discriminatedUnion('available', [
  z
    .object({
      available: z.literal(true),
      values: z.array(
        z
          .object({
            rank: z.number().int().positive(),
            owner: githubUsernameSchema,
            name: z.string().min(1),
            githubUrl: z.string().url(),
            commitContributions: nonNegativeInteger,
          })
          .strict(),
      ),
    })
    .strict(),
  z
    .object({
      available: z.literal(false),
      values: z.null(),
      reason: unavailableReasonSchema,
    })
    .strict(),
]);

const repositoriesCreatedSchema = z.discriminatedUnion('available', [
  z
    .object({
      available: z.literal(true),
      count: nonNegativeInteger,
    })
    .strict(),
  z
    .object({
      available: z.literal(false),
      count: z.null(),
      reason: unavailableReasonSchema,
    })
    .strict(),
]);

const archetypeSchema = z
  .object({
    id: z.enum([
      'weekend-warrior',
      'consistency-champion',
      'open-source-contributor',
      'the-builder',
    ]),
    displayName: z.string().min(1),
    explanation: z.string().min(1),
    evidence: z.array(z.string().min(1)).min(1),
  })
  .strict();

const badgeSchema = z
  .object({
    id: z.enum([
      'daily-driver',
      'ship-it',
      'community-reviewer',
      'project-starter',
      'polyglot',
    ]),
    label: z.string().min(1),
    evidence: z.array(z.string().min(1)).min(1),
  })
  .strict();

/** The versioned, normalized response safe to return to the browser. */
export const wrappedResponseV1Schema = z
  .object({
    schemaVersion: z.literal(1),
    profile: profileSchema,
    reporting: reportingSchema,
    totals: z
      .object({
        contributions: nonNegativeInteger,
        commits: contributionTypeTotalSchema,
        issues: contributionTypeTotalSchema,
        pullRequests: contributionTypeTotalSchema,
        pullRequestReviews: contributionTypeTotalSchema,
        /**
         * Contributions to private repositories, already inside `contributions`.
         * GitHub reports them only when the user opts in on their profile.
         * Optional so reports cached before this field still parse.
         */
        privateContributions: nonNegativeInteger.optional(),
      })
      .strict(),
    calendar: z.array(calendarEntrySchema),
    monthlyActivity: z.array(monthlyActivitySchema).length(12),
    biggestDays: biggestDaysSchema,
    longestStreak: longestStreakSchema,
    busiestWeekdays: busiestWeekdaysSchema,
    activityTime: activityTimeSchema,
    languages: languagesSchema,
    repositories: repositoriesSchema,
    repositoriesCreated: repositoriesCreatedSchema,
    archetype: archetypeSchema,
    badges: z.array(badgeSchema).max(2),
    availability: z
      .object({
        commitTotal: metricAvailabilitySchema,
        issueTotal: metricAvailabilitySchema,
        pullRequestTotal: metricAvailabilitySchema,
        pullRequestReviewTotal: metricAvailabilitySchema,
        activityTime: metricAvailabilitySchema,
        languages: metricAvailabilitySchema,
        repositories: metricAvailabilitySchema,
        repositoriesCreated: metricAvailabilitySchema,
      })
      .strict(),
  })
  .strict();

export type WrappedResponseV1 = z.infer<typeof wrappedResponseV1Schema>;

const retryAfterSeconds = nonNegativeInteger.optional();

/** A deliberately sanitized API error; no upstream payloads or request IDs. */
export const publicApiErrorSchema = z.discriminatedUnion('code', [
  z
    .object({
      code: z.literal(PUBLIC_API_ERROR_CODES[0]),
      message: z.literal(PUBLIC_API_ERROR_MESSAGES.INVALID_USERNAME),
    })
    .strict(),
  z
    .object({
      code: z.literal(PUBLIC_API_ERROR_CODES[1]),
      message: z.literal(PUBLIC_API_ERROR_MESSAGES.NOT_FOUND),
    })
    .strict(),
  z
    .object({
      code: z.literal(PUBLIC_API_ERROR_CODES[2]),
      message: z.literal(PUBLIC_API_ERROR_MESSAGES.UNSUPPORTED_ACCOUNT_TYPE),
    })
    .strict(),
  z
    .object({
      code: z.literal(PUBLIC_API_ERROR_CODES[3]),
      message: z.literal(PUBLIC_API_ERROR_MESSAGES.GITHUB_RATE_LIMITED),
      retryAfterSeconds,
    })
    .strict(),
  z
    .object({
      code: z.literal(PUBLIC_API_ERROR_CODES[4]),
      message: z.literal(PUBLIC_API_ERROR_MESSAGES.UPSTREAM_UNAVAILABLE),
    })
    .strict(),
  z
    .object({
      code: z.literal(PUBLIC_API_ERROR_CODES[5]),
      message: z.literal(PUBLIC_API_ERROR_MESSAGES.REQUEST_RATE_LIMITED),
      retryAfterSeconds,
    })
    .strict(),
  z
    .object({
      code: z.literal(PUBLIC_API_ERROR_CODES[6]),
      message: z.literal(PUBLIC_API_ERROR_MESSAGES.CONFIGURATION_ERROR),
    })
    .strict(),
  z
    .object({
      code: z.literal(PUBLIC_API_ERROR_CODES[7]),
      message: z.literal(PUBLIC_API_ERROR_MESSAGES.UNKNOWN_ERROR),
    })
    .strict(),
  z
    .object({
      code: z.literal(PUBLIC_API_ERROR_CODES[8]),
      message: z.literal(PUBLIC_API_ERROR_MESSAGES.YEAR_NOT_STARTED),
    })
    .strict(),
]);

export type PublicApiError = z.infer<typeof publicApiErrorSchema>;
