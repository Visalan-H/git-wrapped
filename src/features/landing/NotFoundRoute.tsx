import { Link } from 'react-router-dom';

import { productConfig } from '../../config/product';
import { PageGlow } from '../story/art/ContourGlow';

export function NotFoundRoute() {
  return (
    <main className="state state--error state--missing">
      <PageGlow seed="finale" />
      <p className="state__brand">
        <span>{productConfig.name}</span>
        <span>{productConfig.reportingYear}</span>
      </p>

      <div aria-hidden="true" className="error__art">
        <p className="error__handle error__handle--plain">404</p>
      </div>

      <div className="state__copy">
        <h1 className="state__title">Page not found</h1>
        <p className="state__voice">That page doesn&apos;t exist.</p>
        <div className="state__actions">
          <Link className="button button--primary" to="/">
            Back to Git Wrapped
          </Link>
        </div>
      </div>
    </main>
  );
}
