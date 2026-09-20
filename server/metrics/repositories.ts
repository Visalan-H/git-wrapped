export interface RepositoryRecord {
  owner: string;
  name: string;
  githubUrl: string;
  isPrivate: boolean;
  isFork: boolean;
  /** False when the repository is not owned by the report subject. */
  isOwnedByViewer?: boolean;
  createdAt: string;
}

export interface RepositoryContribution extends RepositoryRecord {
  commitContributions: number;
}

export interface RankedRepository {
  rank: number;
  owner: string;
  name: string;
  githubUrl: string;
  commitContributions: number;
}

function compareText(left: string, right: string): number {
  const normalizedLeft = left.toLowerCase();
  const normalizedRight = right.toLowerCase();
  if (normalizedLeft < normalizedRight) return -1;
  if (normalizedLeft > normalizedRight) return 1;
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function isPublicOwnedNonFork(repository: RepositoryRecord): boolean {
  return !repository.isPrivate && !repository.isFork && repository.isOwnedByViewer !== false;
}

/**
 * Ranks only public, owned, non-fork repositories by reporting-window commit
 * contributions. Subsequent fields are display-only, deterministic tie-breakers.
 */
export function rankTopRepositories(
  repositories: readonly RepositoryContribution[],
  limit = 3,
): RankedRepository[] {
  if (!Number.isInteger(limit) || limit < 0) {
    throw new Error('Repository limit must be a non-negative integer.');
  }

  return repositories
    .filter((repository) => (
      isPublicOwnedNonFork(repository)
      && Number.isSafeInteger(repository.commitContributions)
      && repository.commitContributions >= 0
    ))
    .slice()
    .sort((left, right) => (
      right.commitContributions - left.commitContributions
      || compareText(left.owner, right.owner)
      || compareText(left.name, right.name)
      || compareText(left.githubUrl, right.githubUrl)
    ))
    .slice(0, limit)
    .map((repository, index) => ({
      rank: index + 1,
      owner: repository.owner,
      name: repository.name,
      githubUrl: repository.githubUrl,
      commitContributions: repository.commitContributions,
    }));
}

function parseInstant(value: string, label: string): number {
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) throw new Error(`${label} must be a valid ISO date-time.`);
  return timestamp;
}

/** Counts public, owned, non-fork repositories created within inclusive UTC bounds. */
export function countRepositoriesCreated(
  repositories: readonly RepositoryRecord[],
  windowStart: string,
  windowEnd: string,
): number {
  const start = parseInstant(windowStart, 'Reporting window start');
  const end = parseInstant(windowEnd, 'Reporting window end');
  if (start > end) throw new Error('Reporting window start must not be after its end.');

  return repositories.filter((repository) => {
    if (!isPublicOwnedNonFork(repository)) return false;
    const createdAt = Date.parse(repository.createdAt);
    return !Number.isNaN(createdAt) && createdAt >= start && createdAt <= end;
  }).length;
}
