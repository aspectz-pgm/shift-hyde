import { env } from '../../config/env';
import { GoogleRoutesAdapter } from './google-routes.adapter';
import type { IMapProvider } from './map.interface';
import { MapboxAdapter } from './mapbox.adapter';
import { MockMapAdapter } from './mock-map.adapter';

export function createMapProvider(): IMapProvider {
  if (env.MAP_PROVIDER === 'google' && env.GOOGLE_MAPS_API_KEY) {
    return new GoogleRoutesAdapter(env.GOOGLE_MAPS_API_KEY);
  }
  if (env.MAP_PROVIDER === 'mapbox' && env.MAPBOX_ACCESS_TOKEN) {
    return new MapboxAdapter(env.MAPBOX_ACCESS_TOKEN);
  }
  return new MockMapAdapter();
}

export * from './map.interface';
export * from './mock-map.adapter';
export * from './google-routes.adapter';
export * from './mapbox.adapter';
