import type { CSSProperties } from 'react';

import type { WrappedResponseV1 } from '../../../../shared/contracts';
import { fitSize, sizeStyle } from '../art/fit';
import { Rise } from '../art/type';
import { foldSlivers, formatShare } from '../format';

export interface CodeDnaSlideProps {
  data: WrappedResponseV1;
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
        <p className="dna__lead" style={sizeStyle(fitSize(top.name, { max: 17, min: 7, emPerChar: 0.7 }))}>
          <Rise i={1}>
            <span className="dna__lead-intro">Mostly</span> <span className="dna__lead-name">{top.name}</span>
            <span className="visually-hidden">,</span> <span className="dna__lead-outro">by weight of code.</span>
          </Rise>
        </p>
      </div>

      <ul aria-label="Languages in your public repos" className="dna__strata">
        {bands.map((language, index) => {
          return (
            <li
              className="dna__band"
              key={language.name}
              style={
                {
                  '--i': index,
                  '--p': language.percentage.toFixed(2),
                  '--size': Math.min(
                    fitSize(language.name, { max: 12, min: 5, maxWidth: 62, emPerChar: 0.7 }),
                    Math.max(5.5, 5 + language.percentage * 0.1),
                  ).toFixed(2),
                } as CSSProperties
              }
            >
              <span className="dna__name">{language.name}</span>
              <span className="dna__share">{formatShare(language.percentage)}%</span>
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
