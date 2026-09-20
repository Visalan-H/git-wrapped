import { Link } from 'react-router-dom';

export function NotFoundRoute() {
  return (
    <main className="full-viewport-panel">
      <h1>Page not found</h1>
      <p>That page doesn&apos;t exist.</p>
      <Link to="/">Back to Git Wrapped</Link>
    </main>
  );
}
