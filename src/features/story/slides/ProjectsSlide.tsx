import type { CSSProperties } from 'react';

import type { WrappedResponseV1 } from '../../../../shared/contracts';
import { fitSize, order, sizeStyle } from '../art/fit';
import { Rise } from '../art/type';

export interface ProjectsSlideProps {
  data: WrappedResponseV1;
}

function commits(count: number): string {
  return `${count.toLocaleString('en-US')} commit contribution${count === 1 ? '' : 's'}`;
}

/** Lets a long repository name wrap after its separators instead of overflowing. */
function breakable(name: string) {
  return name.split(/(?<=[-_.])/).map((part, index) => (
    <span key={index}>
      {index > 0 ? <wbr /> : null}
      {part}
    </span>
  ));
}

export function ProjectsSlide({ data }: ProjectsSlideProps) {
  const { repositories, repositoriesCreated } = data;
  const ranked = repositories.available ? repositories.values : [];
  const [first, ...rest] = ranked;
  const largest = Math.max(1, ...ranked.map((repository) => repository.commitContributions));
  const longestPart = first ? first.name.split(/[-_.]/).reduce((a, b) => (b.length > a.length ? b : a), '') : '';
  const noneMessage = repositories.available
    ? 'No public repository commits to rank this year.'
    : "We couldn't rank your public repositories this time.";
  const createdCount = repositoriesCreated.available ? repositoriesCreated.count : 0;

  // Same pattern as the code DNA slide: with nothing to show, one plain line instead of an empty chart.
  if (!first && createdCount === 0) {
    return (
      <div className="slide slide--projects slide--projects-empty">
        <p className="voice projects__none">{noneMessage}</p>
      </div>
    );
  }

  return (
    <div className="slide slide--projects">
      {first ? (
        <ol className="slide__repo-list">
          <li className="projects__top">
            <p className="voice">
              <Rise i={1}>Your top repository was</Rise>
            </p>
            <a
              aria-label={`${first.owner}/${first.name}`}
              className="projects__top-link"
              href={first.githubUrl}
              rel="noreferrer"
              style={sizeStyle(fitSize(longestPart, { max: 20, min: 7, emPerChar: 0.66, maxWidth: 84 }))}
              target="_blank"
            >
              <span className="projects__owner">{first.owner}/</span>
              <span className="projects__name">{breakable(first.name)}</span>
            </a>
            <span className="label">{commits(first.commitContributions)}</span>
          </li>
          {rest.map((repository, index) => (
            <li
              className="projects__row"
              key={`${repository.owner}/${repository.name}`}
              style={
                { ...order(index + 3), '--lit': Math.max(1, Math.ceil((repository.commitContributions / largest) * 7)) } as CSSProperties
              }
            >
              <span aria-hidden="true" className="projects__rank">
                {repository.rank}
              </span>
              <a href={repository.githubUrl} rel="noreferrer" target="_blank">
                {repository.owner}/{repository.name}
              </a>
              <span className="label">{commits(repository.commitContributions)}</span>
              <span aria-hidden="true" className="projects__bar cellbar" />
            </li>
          ))}
        </ol>
      ) : (
        <p className="voice projects__none">{noneMessage}</p>
      )}

      {repositoriesCreated.available ? (
        <p className="projects__created">
          <span className="visually-hidden">
            {repositoriesCreated.count} public {repositoriesCreated.count === 1 ? 'repository' : 'repositories'} started
            this year.
          </span>
          <span aria-hidden="true" className="projects__created-count">
            {repositoriesCreated.count}
          </span>
          <span aria-hidden="true">
            public {repositoriesCreated.count === 1 ? 'repository' : 'repositories'} started this year.
          </span>
        </p>
      ) : null}
    </div>
  );
}
