import { useParams } from 'react-router-dom';

export function WrappedRoute() {
  const { username } = useParams<{ username: string }>();

  return (
    <main className="full-viewport-panel">
      <h1>Building @{username}&apos;s Wrapped</h1>
    </main>
  );
}
