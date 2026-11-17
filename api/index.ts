import { createProductionApp } from '../server/runtime.js';

/**
 * One Vercel function handles every /api/* route (see vercel.json rewrites)
 * by running the whole Express app. Built once per cold start and reused
 * for every request the warm instance serves afterwards.
 */
export default createProductionApp();
