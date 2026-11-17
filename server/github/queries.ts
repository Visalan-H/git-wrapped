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
          issueContributions(first: $eventPageSize) {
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

export const GITHUB_USER_QUERY_VARIABLES = Object.freeze({
  eventPageSize: GITHUB_EVENT_PAGE_SIZE,
  repositorySampleSize: GITHUB_REPOSITORY_SAMPLE_SIZE,
  languageSampleSize: GITHUB_LANGUAGE_SAMPLE_SIZE,
});
