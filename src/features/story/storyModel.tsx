import type { ReactNode } from 'react';

import type { WrappedResponseV1 } from '../../../shared/contracts';
import type { StorySlideDefinition } from './StoryController';
import { AtAGlanceSlide } from './slides/AtAGlanceSlide';
import { CodeDnaSlide } from './slides/CodeDnaSlide';
import { ConsistencySlide } from './slides/ConsistencySlide';
import { FinaleSlide } from './slides/FinaleSlide';
import { MomentumSlide } from './slides/MomentumSlide';
import { OpeningSlide } from './slides/OpeningSlide';
import { ProjectsSlide } from './slides/ProjectsSlide';
import { RhythmSlide } from './slides/RhythmSlide';

/** "Ada's", or "Ada Ships'" for a name that already ends in s. */
function possessive(name: string): string {
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}

/** "Ada's 2026 Git Wrapped", or "Ada's 2026 so far" while the year is still running. */
export function reportTitle(data: WrappedResponseV1): string {
  const owner = possessive(data.profile.displayName ?? data.profile.login);
  return data.reporting.isYearToDate
    ? `${owner} ${data.reporting.year} so far`
    : `${owner} ${data.reporting.year} Git Wrapped`;
}

/** Maps the normalized response to the eight fixed story chapters. */
export function buildStorySlides(data: WrappedResponseV1, shareActions?: ReactNode): StorySlideDefinition[] {
  return [
    {
      id: 'opening',
      heading: 'Hello',
      render: () => <OpeningSlide data={data} />,
    },
    {
      id: 'at-a-glance',
      heading: 'Your year at a glance',
      render: () => <AtAGlanceSlide data={data} />,
    },
    {
      id: 'momentum',
      heading: 'Your momentum',
      render: () => <MomentumSlide data={data} />,
    },
    {
      id: 'consistency',
      heading: 'Your consistency',
      render: () => <ConsistencySlide data={data} />,
    },
    {
      id: 'rhythm',
      heading: 'Your coding rhythm',
      render: () => <RhythmSlide data={data} />,
    },
    {
      id: 'code-dna',
      heading: 'Your code DNA',
      render: () => <CodeDnaSlide data={data} />,
    },
    {
      id: 'projects',
      heading: 'Your projects',
      render: () => <ProjectsSlide data={data} />,
    },
    {
      id: 'finale',
      heading: reportTitle(data),
      render: () => <FinaleSlide data={data} shareActions={shareActions} />,
    },
  ];
}
