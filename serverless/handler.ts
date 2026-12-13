import { createApiApp } from '../src/server/app';

// Vercel serverless entry. Bundled to api/index.js by the build (see vercel.json); one function serves every /api/* route.
export default createApiApp();
