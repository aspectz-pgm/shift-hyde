import { createExoMapApp } from './app';
import { env } from './config/env';

const { app, websocket } = createExoMapApp();

const server = Bun.serve({
  port: env.PORT,
  fetch: app.fetch,
  websocket
});

console.log(`ExoMap API listening on http://localhost:${server.port} (WS: /ws/nav, mode: ${env.VOICE_PIPELINE_MODE})`);
