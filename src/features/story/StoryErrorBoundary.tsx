import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { productConfig } from '../../config/product';
import { PageGlow } from './art/ContourGlow';

export interface StoryErrorBoundaryProps {
  children: ReactNode;
}

interface StoryErrorBoundaryState {
  failed: boolean;
}

/** Keeps one broken slide from blanking the whole page. */
export class StoryErrorBoundary extends Component<StoryErrorBoundaryProps, StoryErrorBoundaryState> {
  state: StoryErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): StoryErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('The story failed to render.', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <main className="state state--error state--down">
        <PageGlow seed="consistency" />
        <p className="state__brand">
          <span>{productConfig.name}</span>
          <span>{productConfig.reportingYear}</span>
        </p>

        <div aria-hidden="true" className="error__art">
          <p className="error__handle error__handle--plain">No signal</p>
        </div>

        <div className="state__copy">
          <div className="error__message" role="alert">
            <h1 className="state__title">Something went wrong</h1>
            <p className="state__voice">This story could not be shown. Please try again from the start.</p>
          </div>
          <div className="state__actions">
            <Link className="button button--primary" to="/">
              Back to Git Wrapped
            </Link>
          </div>
        </div>
      </main>
    );
  }
}

/** Starts the boundary fresh on each story path, so a new username gets a clean render. */
export function StoryRouteBoundary({ children }: StoryErrorBoundaryProps) {
  const { pathname } = useLocation();
  return <StoryErrorBoundary key={pathname}>{children}</StoryErrorBoundary>;
}
