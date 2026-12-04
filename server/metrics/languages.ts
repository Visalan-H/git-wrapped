import { thresholds } from '../../src/config/thresholds.js';

export interface LanguageBytes {
  name: string;
  bytes: number;
  color: string | null;
}

export interface LanguageRepositorySample {
  isPrivate: boolean;
  isFork: boolean;
  /** False when the repository is not owned by the report subject. */
  isOwnedByViewer?: boolean;
  languages: readonly LanguageBytes[];
}

export interface AggregatedLanguage {
  name: string;
  bytes: number;
  color: string;
}

export interface RankedLanguage extends AggregatedLanguage {
  rank: number;
  percentage: number;
}

export interface LanguageComposition {
  values: RankedLanguage[];
  totalBytes: number;
  isPolyglot: boolean;
  repositorySample: {
    examined: number;
    totalPublic: number;
    isComplete: boolean;
  };
}

export interface LanguageCompositionOptions {
  /** Between three and five language entries for the story, inclusive. */
  maximumLanguages?: number;
  /** Total public repositories before the bounded sample was selected. */
  totalPublicRepositories?: number;
  /** Whether the bounded repository query covered every eligible public repository. */
  isComplete?: boolean;
}

const FALLBACK_LANGUAGE_COLORS = [
  '#0B6E4F', '#075A9C', '#6F42C1', '#A23E00', '#8B1E3F',
  '#006D77', '#5C4B00', '#4C3F91', '#8A3D0C', '#245501',
] as const;

function isPublicOwnedNonFork(repository: LanguageRepositorySample): boolean {
  return !repository.isPrivate && !repository.isFork && repository.isOwnedByViewer !== false;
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

function hashLanguageName(name: string): number {
  let hash = 2166136261;
  for (let index = 0; index < name.length; index += 1) {
    hash ^= name.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Returns a stable, high-contrast color when GitHub has no language color. */
export function fallbackLanguageColor(name: string): string {
  return FALLBACK_LANGUAGE_COLORS[hashLanguageName(name) % FALLBACK_LANGUAGE_COLORS.length];
}

function resolveColor(name: string, color: string | null): string {
  return color && color.trim() ? color : fallbackLanguageColor(name);
}

/** Rounds shares using largest remainder so displayed whole percentages total 100. */
function calculatePercentages(values: readonly AggregatedLanguage[], totalBytes: number): number[] {
  if (totalBytes === 0) return values.map(() => 0);

  const exact = values.map((value) => (value.bytes / totalBytes) * 100);
  const roundedDown = exact.map(Math.floor);
  let remainder = 100 - roundedDown.reduce((sum, percentage) => sum + percentage, 0);

  return roundedDown.map((percentage, index) => {
    const laterHasLargerFraction = exact
      .slice(index + 1)
      .some((value) => value - Math.floor(value) > exact[index] - Math.floor(exact[index]));
    const precedingSameFraction = exact
      .slice(0, index)
      .some((value) => value - Math.floor(value) === exact[index] - Math.floor(exact[index]));
    if (remainder > 0 && !laterHasLargerFraction && !precedingSameFraction) {
      remainder -= 1;
      return percentage + 1;
    }
    return percentage;
  });
}

/**
 * Aggregates language bytes from the bounded public, owned, non-fork repository
 * sample. Percentages describe repository composition, not a reporting-year total.
 */
export function calculateLanguageComposition(
  repositories: readonly LanguageRepositorySample[],
  options: LanguageCompositionOptions = {},
): LanguageComposition {
  const maximumLanguages = options.maximumLanguages ?? 5;
  if (!Number.isInteger(maximumLanguages) || maximumLanguages < 3 || maximumLanguages > 5) {
    throw new Error('Language maximum must be an integer between 3 and 5.');
  }

  const sampledRepositories = repositories.filter(isPublicOwnedNonFork);
  const languages = new Map<string, { bytes: number; color: string }>();

  for (const repository of sampledRepositories) {
    for (const language of repository.languages) {
      if (!language.name || !Number.isSafeInteger(language.bytes) || language.bytes <= 0) continue;
      const existing = languages.get(language.name);
      languages.set(language.name, {
        bytes: (existing?.bytes ?? 0) + language.bytes,
        color: existing?.color ?? resolveColor(language.name, language.color),
      });
    }
  }

  const aggregated = [...languages.entries()]
    .map(([name, value]) => ({ name, ...value }))
    .sort((left, right) => right.bytes - left.bytes || compareText(left.name, right.name));
  const totalBytes = aggregated.reduce((sum, language) => sum + language.bytes, 0);
  const percentages = calculatePercentages(aggregated, totalBytes);
  const polyglotMinimum = thresholds.archetypes.polyglot.minimumLanguageShare;

  return {
    values: aggregated.slice(0, maximumLanguages).map((language, index) => ({
      ...language,
      rank: index + 1,
      percentage: percentages[index],
    })),
    totalBytes,
    isPolyglot: totalBytes > 0 && aggregated.filter(
      (language) => language.bytes / totalBytes >= polyglotMinimum,
    ).length >= thresholds.archetypes.polyglot.minimumQualifyingLanguages,
    repositorySample: {
      examined: sampledRepositories.length,
      totalPublic: options.totalPublicRepositories ?? sampledRepositories.length,
      isComplete: options.isComplete ?? true,
    },
  };
}
