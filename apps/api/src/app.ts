import { Hono } from 'hono';
import { createBunWebSocket } from 'hono/bun';
import { cors } from 'hono/cors';
import { createLlmAdapter } from './adapters/llm';
import { createMapProvider } from './adapters/map';
import { createVoiceAdapters } from './adapters/voice';
import { env } from './config/env';
import { TripHistoryRepository } from './repositories/trip-history.repo';
import { RedisTripStateRepository } from './repositories/trip-state.redis';
import { createHealthRoute } from './routes/health.route';
import { createTripsRoute } from './routes/trips.route';
import { AiCopilotService } from './services/ai-copilot.service';
import { RoutePlannerService } from './services/route-planner.service';
import { TelemetryService } from './services/telemetry.service';
import { VoicePipelineService } from './services/voice-pipeline.service';
import { createNavSocketHandler } from './ws/nav-socket.handler';
import { SessionManager } from './ws/session-manager';

export function createExoMapApp() {
  const { upgradeWebSocket, websocket } = createBunWebSocket();

  const stateStore = new RedisTripStateRepository(env.REDIS_URL);
  const historyRepo = new TripHistoryRepository();
  const mapProvider = createMapProvider();
  const llmAdapter = createLlmAdapter();
  const voiceAdapters = createVoiceAdapters();

  const telemetryService = new TelemetryService();
  const routePlanner = new RoutePlannerService(mapProvider, stateStore);
  const aiCopilot = new AiCopilotService(llmAdapter, routePlanner, stateStore);
  const voicePipeline = new VoicePipelineService(voiceAdapters.stt, voiceAdapters.tts, aiCopilot);
  const sessionManager = new SessionManager();

  const app = new Hono();
  app.use('*', cors());

  app.onError((err, c) => {
    console.error('[exomap-api]', err);
    return c.json({ error: 'Internal Server Error', message: err.message }, 500);
  });

  app.route('/api/health', createHealthRoute({ stateStore, mapProvider }));
  app.route('/api/v1/trips', createTripsRoute({ stateStore, historyRepo, routePlanner }));

  const navSocketHandler = createNavSocketHandler({
    sessionManager,
    stateStore,
    historyRepo,
    telemetryService,
    routePlanner,
    voicePipeline
  });

  app.get('/ws/nav', upgradeWebSocket(() => navSocketHandler));

  return {
    app,
    websocket,
    services: { stateStore, historyRepo, mapProvider, telemetryService, routePlanner, aiCopilot, voicePipeline, sessionManager }
  };
}
