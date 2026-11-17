import { describe, expect, it } from 'vitest';
import {
  calculateLanguageComposition,
  fallbackLanguageColor,
  type LanguageRepositorySample,
} from './languages.js';

const repository = (overrides: Partial<LanguageRepositorySample> = {}): LanguageRepositorySample => ({
  isPrivate: false,
  isFork: false,
  languages: [],
  ...overrides,
});

describe('language metrics', () => {
  it('aggregates public owned non-fork language bytes with stable rank and fallback colors', () => {
    const result = calculateLanguageComposition([
      repository({ languages: [{ name: 'TypeScript', bytes: 60, color: '#3178c6' }] }),
      repository({ languages: [{ name: 'Rust', bytes: 40, color: null }] }),
      repository({ isPrivate: true, languages: [{ name: 'Private', bytes: 1_000, color: '#000000' }] }),
      repository({ isFork: true, languages: [{ name: 'Forked', bytes: 1_000, color: '#000000' }] }),
    ]);

    expect(result.values).toEqual([
      { rank: 1, name: 'TypeScript', bytes: 60, percentage: 60, color: '#3178c6' },
      { rank: 2, name: 'Rust', bytes: 40, percentage: 40, color: fallbackLanguageColor('Rust') },
    ]);
    expect(result.repositorySample).toEqual({ examined: 2, totalPublic: 2, isComplete: true });
  });

  it('makes an empty-byte sample safe and unavailable to percentage calculations', () => {
    const result = calculateLanguageComposition([repository({ languages: [{ name: 'Empty', bytes: 0, color: null }] })]);
    expect(result.values).toEqual([]);
    expect(result.totalBytes).toBe(0);
    expect(result.isPolyglot).toBe(false);
  });

  it('uses largest-remainder rounding so visible percentages total 100', () => {
    const result = calculateLanguageComposition([
      repository({ languages: [
        { name: 'A', bytes: 1, color: null },
        { name: 'B', bytes: 1, color: null },
        { name: 'C', bytes: 1, color: null },
      ] }),
    ]);
    expect(result.values.map((language) => language.percentage)).toEqual([34, 33, 33]);
    expect(result.values.reduce((sum, language) => sum + language.percentage, 0)).toBe(100);
  });

  it('evaluates polyglot eligibility below, at, and above the five-percent threshold', () => {
    const languages = (bytes: number) => [
      { name: 'A', bytes: 100 - bytes * 5, color: null },
      { name: 'B', bytes, color: null }, { name: 'C', bytes, color: null },
      { name: 'D', bytes, color: null }, { name: 'E', bytes, color: null },
      { name: 'F', bytes, color: null },
    ];

    expect(calculateLanguageComposition([repository({ languages: languages(4) })]).isPolyglot).toBe(false);
    expect(calculateLanguageComposition([repository({ languages: languages(5) })]).isPolyglot).toBe(true);
    expect(calculateLanguageComposition([repository({ languages: languages(6) })]).isPolyglot).toBe(true);
  });
});
