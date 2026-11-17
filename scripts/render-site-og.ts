import { writeFileSync } from 'node:fs';

import { renderSiteOgPng } from '../server/og/renderOg.js';

/** Writes public/og.png, the site-wide link preview. Run after changing its design. */
writeFileSync(new URL('../public/og.png', import.meta.url), await renderSiteOgPng());
console.log('Wrote public/og.png');
