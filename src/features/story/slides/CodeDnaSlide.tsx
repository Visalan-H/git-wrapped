import type { WrappedResponseV1 } from '../../../../shared/contracts';

export interface CodeDnaSlideProps {
  data: WrappedResponseV1;
}

const FALLBACK_COLOR = '#8f8f8f';

export function CodeDnaSlide({ data }: CodeDnaSlideProps) {
  const { languages } = data;

  if (!languages.available) {
    return (
      <div className="slide slide--code-dna">
        <p>We couldn&apos;t determine a language breakdown from your public repositories.</p>
      </div>
    );
  }

  return (
    <div className="slide slide--code-dna">
      <h3 className="visually-hidden">Languages in your public repos</h3>
      <p className="eyebrow">Languages in your public repos</p>

      <ul aria-label="Languages in your public repos" className="slide__language-bar">
        {languages.values.map((language) => (
          <li
            key={language.name}
            style={{ width: `${language.percentage}%`, background: language.color ?? FALLBACK_COLOR }}
          >
            <span className="visually-hidden">
              {language.name}: {language.percentage.toFixed(1)}%
            </span>
          </li>
        ))}
      </ul>

      <dl className="slide__language-legend">
        {languages.values.map((language) => (
          <div key={language.name}>
            <dt>{language.name}</dt>
            <dd>{language.percentage.toFixed(1)}%</dd>
          </div>
        ))}
      </dl>

      <p>
        Based on up to {languages.repositorySample.examined} of {languages.repositorySample.totalPublic} public,
        non-fork repos.
      </p>
    </div>
  );
}
