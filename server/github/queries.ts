import {
  GITHUB_EVENT_PAGE_SIZE,
  GITHUB_LANGUAGE_SAMPLE_SIZE,
  GITHUB_REPOSITORY_SAMPLE_SIZE,
} from './types.js';

/**
 * User-controlled values are always variables. This operation deliberately
 * requests public fields only and establishes the first bounded event page.
 */
export const GITHUB_USER_QUERY = /* GraphQL */ `
  query GitWrappedUser(
    $login: String!
    $from: DateTime!
    $to: DateTime!
    $eventPageSize: Int!
    $repositorySampleSize: Int!
    $languageSampleSize: Int!
  ) {
    repositoryOwner(login: $login) {
      __typename
      ... on User {
        id
        login
        name
        avatarUrl
        url
        contributionsCollection(from: $from, to: $to) {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
              }
            }
          }
          totalCommitContributions
          totalIssueContributions
          totalPullRequestContributions
          totalPullRequestReviewContributions
          restrictedContributionsCount
          issueContributions(first: $eventPageSize) {
            totalCount
            pageInfo {
              hasNextPage
              endCursor
            }
            nodes {
              occurredAt
              issue {
                repository {
                  nameWithOwner
                  url
                  owner {
                    login
                  }
                }
              }
            }
          }
          pullRequestContributions(first: $eventPageSize) {
            totalCount
            pageInfo {
              hasNextPage
              endCursor
            }
            nodes {
              occurredAt
              pullRequest {
                repository {
                  nameWithOwner
                  url
                  owner {
                    login
                  }
                }
              }
            }
          }
          pullRequestReviewContributions(first: $eventPageSize) {
            totalCount
            pageInfo {
              hasNextPage
              endCursor
            }
            nodes {
              occurredAt
              repository {
                nameWithOwner
                url
                owner {
                  login
                }
              }
            }
          }
        }
        repositories(
          first: $repositorySampleSize
          privacy: PUBLIC
          ownerAffiliations: [OWNER]
          isFork: false
          orderBy: { field: PUSHED_AT, direction: DESC }
        ) {
          totalCount
          pageInfo {
            hasNextPage
          }
          nodes {
            name
            nameWithOwner
            url
            createdAt
            pushedAt
            isFork
            visibility
            owner {
              login
            }
            languages(first: $languageSampleSize) {
              totalCount
              pageInfo {
                hasNextPage
              }
              edges {
                size
                node {
                  name
                  color
                }
              }
            }
          }
        }
      }
    }
    rateLimit {
      cost
      remaining
      resetAt
    }
  }
`;

/** Fetches the next page of each still-incomplete timestamp event connection. */
export const GITHUB_CONTRIBUTION_EVENTS_PAGE_QUERY = /* GraphQL */ `
  query GitWrappedContributionEventsPage(
    $login: String!
    $from: DateTime!
    $to: DateTime!
    $eventPageSize: Int!
    $issuesAfter: String
    $pullRequestsAfter: String
    $pullRequestReviewsAfter: String
  ) {
    user(login: $login) {
      contributionsCollection(from: $from, to: $to) {
        issueContributions(first: $eventPageSize, after: $issuesAfter) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            occurredAt
            issue {
              repository {
                nameWithOwner
                url
                owner {
                  login
                }
              }
            }
          }
        }
        pullRequestContributions(first: $eventPageSize, after: $pullRequestsAfter) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            occurredAt
            pullRequest {
              repository {
                nameWithOwner
                url
                owner {
                  login
                }
              }
            }
          }
        }
        pullRequestReviewContributions(
          first: $eventPageSize
          after: $pullRequestReviewsAfter
        ) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            occurredAt
            repository {
              nameWithOwner
              url
              owner {
                login
              }
            }
          }
        }
      }
    }
    rateLimit {
      cost
      remaining
      resetAt
    }
  }
`;

/**
 * Commit counts per repository, kept out of GITHUB_USER_QUERY on purpose.
 * GitHub types this list as non-null, so when the token cannot read one of
 * the repositories GitHub nulls the whole list, then every non-null parent up
 * to the nearest nullable field. Inside the user query that wipes the entire
 * profile. On its own it only loses this list.
 */
export const GITHUB_COMMIT_REPOSITORIES_QUERY = /* GraphQL */ `
  query GitWrappedCommitRepositories($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      contributionsCollection(from: $from, to: $to) {
        commitContributionsByRepository(maxRepositories: 100) {
          contributions {
            totalCount
          }
          repository {
            nameWithOwner
            url
            owner {
              login
            }
          }
        }
      }
    }
  }
`;

export const GITHUB_USER_QUERY_VARIABLES = Object.freeze({
  eventPageSize: GITHUB_EVENT_PAGE_SIZE,
  repositorySampleSize: GITHUB_REPOSITORY_SAMPLE_SIZE,
  languageSampleSize: GITHUB_LANGUAGE_SAMPLE_SIZE,
});

export const GITHUB_DEFAULT_BRANCH_COMMITS_QUERY_NAME = 'GitWrappedDefaultBranchCommits';

/**
 * Fallback for GITHUB_COMMIT_REPOSITORIES_QUERY. When a user counts private
 * contributions on their profile, GitHub withholds that whole list from a
 * public-only token. This counts the user's commits on the default branch of
 * each named public repository instead, one alias per repository. Owner and
 * name travel as variables, never inside the query text.
 */
export function buildDefaultBranchCommitsQuery(repositoryCount: number): string {
  const indexes = Array.from({ length: repositoryCount }, (_, index) => index);
  const variables = indexes.map((index) => `$owner${index}: String!, $name${index}: String!`).join(', ');
  const fields = indexes
    .map(
      (index) => `
    repository${index}: repository(owner: $owner${index}, name: $name${index}) {
      defaultBranchRef {
        target {
          ... on Commit {
            history(author: { id: $authorId }, since: $from, until: $to) {
              totalCount
            }
          }
        }
      }
    }`,
    )
    .join('');
  return `query ${GITHUB_DEFAULT_BRANCH_COMMITS_QUERY_NAME}($authorId: ID!, $from: GitTimestamp!, $to: GitTimestamp!, ${variables}) {${fields}
  }`;
}
