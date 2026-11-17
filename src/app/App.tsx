import { Analytics } from '@vercel/analytics/react';
import { RouterProvider } from 'react-router-dom';

import { scrubAnalyticsEvent } from '../lib/analytics';
import { router } from './router';

export function App() {
  return (
    <>
      <RouterProvider router={router} />
      {/* Production only: development would load a debug script from a third-party host. */}
      {import.meta.env.PROD ? <Analytics beforeSend={scrubAnalyticsEvent} /> : null}
    </>
  );
}
