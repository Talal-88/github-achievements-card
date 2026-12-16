import { serve } from '@hono/node-server';
import app from './index.js';

// Local development only. In production Vercel serves the app from src/index.ts.
const port = Number(process.env.PORT ?? 3000);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`github-achievements-card is running on http://localhost:${info.port}`);
});
