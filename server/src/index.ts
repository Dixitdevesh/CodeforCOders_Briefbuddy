import './env.js';
import { createApp } from './app.js';

// BRIEFREADY_PORT avoids clashes with a generic PORT variable set by the host environment.
const port = Number(process.env.BRIEFREADY_PORT) || 8787;
const app = createApp();

export default app;

if (!process.env.VERCEL) {
  app.listen(port, '127.0.0.1', () => {
    console.log(`BriefReady server listening on http://127.0.0.1:${port}`);
    console.log(
      process.env.GEMINI_API_KEY
        ? `AI provider: Gemini (${process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'})`
        : 'AI provider: not configured (set GEMINI_API_KEY in .env). Demo mode is available.',
    );
  });
}
