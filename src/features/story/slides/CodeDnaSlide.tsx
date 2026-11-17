import type { CSSProperties } from 'react';

import type { WrappedResponseV1 } from '../../../../shared/contracts';
import { languageColor, readableInk } from '../../../../shared/yearShape';
import { fitSize } from '../art/fit';
import { Rise } from '../art/type';

export interface CodeDnaSlideProps {
  data: WrappedResponseV1;
}

/** Languages under this share read as 0.0% and still took a full band, so they fold into one "Other" band. */
const SLIVER_PERCENT = 0.5;

type Band = { name: string; percentage: number; color: string | null };

function foldSlivers(values: readonly Band[]): Band[] {
  const kept = values.filter((language) => language.percentage >= SLIVER_PERCENT);
  const slivers = values.filter((language) => language.percentage < SLIVER_PERCENT);
  if (slivers.length === 0) return [...values];
  const other = slivers.reduce((sum, language) => sum + language.percentage, 0);
  return [...kept, { name: 'Other', percentage: other, color: null }];
}

export function CodeDnaSlide({ data }: CodeDnaSlideProps) {
  const { languages } = data;

  if (!languages.available || languages.values.length === 0) {
    return (
      <div className="slide slide--code-dna slide--code-dna-empty">
        <p className="voice">We couldn&apos;t determine a language breakdown from your public repositories.</p>
      </div>
    );
  }

  const top = languages.values[0];
  const bands = foldSlivers(languages.values);

  return (
    <div className="slide slide--code-dna">
      <div className="dna__intro">
        <h3 className="label">Languages in your public repos</h3>
        <p className="voice">
          <Rise i={1}>Mostly {top.name}, by weight of code.</Rise>
        </p>
      </div>

      <ul aria-label="Languages in your public repos" className="dna__strata">
        {bands.map((language, index) => {
          const ground = languageColor(language.color, index);
          return (
            <li
              className="dna__band"
              key={language.name}
              style={
                {
                  '--i': index,
                  '--p': language.percentage.toFixed(2),
                  '--size': Math.min(
                    fitSize(language.name, { max: 30, min: 7, maxWidth: 62, emPerChar: 0.5 }),
                    Math.max(8, language.percentage * 0.62),
                  ).toFixed(2),
                  '--band': ground,
                  '--band-ink': readableInk(ground),
                } as CSSProperties
              }
            >
              <span className="dna__name">{language.name}</span>
              <span className="dna__share">{language.percentage < 0.05 ? '<0.1' : language.percentage.toFixed(1)}%</span>
            </li>
          );
        })}
      </ul>

      <p className="label dna__sample">
        Based on up to {languages.repositorySample.examined} of {languages.repositorySample.totalPublic} public,
        non-fork repos.
      </p>
    </div>
  );
}
