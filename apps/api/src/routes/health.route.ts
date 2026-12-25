import { Hono } from 'hono';
import { env } from '../config/env';
import type { IMapProvider } from '../adapters/map/map.interface';
import type { TripStateStore } from '../repositories/trip-state.redis';

export function createHealthRoute(deps: { stateStore: TripStateStore; mapProvider: IMapProvider }): Hono {
  const router = new Hono();

  router.get('/', (c) => {
    return c.json({
      status: 'ok',
      service: 'exomap-api',
      runtime: 'bun',
      redis: deps.stateStore.isRedisConnected() ? 'connected' : 'memory_fallback',
      mapProvider: deps.mapProvider.name,
      voiceMode: env.VOICE_PIPELINE_MODE,
      ts: Date.now()
    });
  });

  return router;
}
