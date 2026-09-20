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

/** Maps the normalized response to the eight fixed story chapters. */
export function buildStorySlides(data: WrappedResponseV1, shareActions?: ReactNode): StorySlideDefinition[] {
  const displayName = data.profile.displayName ?? data.profile.login;

  return [
    { id: 'opening', heading: `Hello, ${displayName}`, render: () => <OpeningSlide data={data} /> },
    { id: 'at-a-glance', heading: 'Your year at a glance', render: () => <AtAGlanceSlide data={data} /> },
    { id: 'momentum', heading: 'Your momentum', render: () => <MomentumSlide data={data} /> },
    { id: 'consistency', heading: 'Your consistency', render: () => <ConsistencySlide data={data} /> },
    { id: 'rhythm', heading: 'Your coding rhythm', render: () => <RhythmSlide data={data} /> },
    { id: 'code-dna', heading: 'Your code DNA', render: () => <CodeDnaSlide data={data} /> },
    { id: 'projects', heading: 'Your projects', render: () => <ProjectsSlide data={data} /> },
    {
      id: 'finale',
      heading: `${displayName}'s ${data.reporting.displayLabel}`,
      render: () => <FinaleSlide data={data} shareActions={shareActions} />,
    },
  ];
}
