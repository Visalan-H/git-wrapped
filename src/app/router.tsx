import { createBrowserRouter, type RouteObject } from 'react-router-dom';

import { Landing } from '../features/landing/Landing';
import { NotFoundRoute } from '../features/landing/NotFoundRoute';
import { WrappedRoute } from '../features/story/WrappedRoute';

export const routes: RouteObject[] = [
  { path: '/', element: <Landing /> },
  { path: '/wrapped/:username', element: <WrappedRoute /> },
  { path: '*', element: <NotFoundRoute /> },
];

export const router = createBrowserRouter(routes);
