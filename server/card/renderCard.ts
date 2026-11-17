/**
 * The card markup lives in shared/ because the finale slide inlines the very
 * same SVG. This module keeps the server-side import path stable.
 */
export { escapeXml, renderFinaleCardSvg } from '../../shared/finaleCardSvg.js';
