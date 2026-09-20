import type { WrappedResponseV1 } from '../../../../shared/contracts';

export interface ProjectsSlideProps {
  data: WrappedResponseV1;
}

export function ProjectsSlide({ data }: ProjectsSlideProps) {
  const { repositories, repositoriesCreated } = data;

  return (
    <div className="slide slide--projects">
      {repositories.available && repositories.values.length > 0 ? (
        <ol className="slide__repo-list">
          {repositories.values.map((repository) => (
            <li key={`${repository.owner}/${repository.name}`}>
              <a href={repository.githubUrl} rel="noreferrer" target="_blank">
                {repository.owner}/{repository.name}
              </a>
              <span>{repository.commitContributions} commit contributions</span>
            </li>
          ))}
        </ol>
      ) : (
        <p>No ranked public repository commits yet this year.</p>
      )}

      {repositoriesCreated.available ? (
        <p>{repositoriesCreated.count} public repositories started this year.</p>
      ) : null}
    </div>
  );
}
