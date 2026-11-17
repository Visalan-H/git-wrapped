import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';

import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/martian-mono';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import './styles/globals.css';
import './styles/story.css';
import './styles/pages.css';

const rootElement = document.getElementById('root');

if (rootElement === null) {
  throw new Error('The application root is missing.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
