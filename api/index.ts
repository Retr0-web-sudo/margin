import { createApp } from '../server/app.js';

// Vercel entry: every /api/* request is routed here by vercel.json rewrites.
const app = createApp();
export default app;
