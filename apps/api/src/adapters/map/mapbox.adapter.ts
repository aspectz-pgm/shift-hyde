import type { LatLng, ManeuverType, PoiResult, RouteData, RouteStep, Waypoint } from '@exomap/shared';
import { encodePolyline, haversineMeters } from '../../utils/geo.util';
import type { IMapProvider, RouteRequest, SearchAlongRouteRequest } from './map.interface';

const MAPBOX_TIMEOUT_MS = 8_000;

function mapMapboxManeuver(type?: string, modifier?: string): ManeuverType {
  if (type === 'arrive') return 'arrive';
  if (type === 'depart') return 'depart';
  if (type === 'roundabout' || type === 'rotary') return 'roundabout';
  if (type === 'merge') return 'merge';
  if (modifier === 'uturn') return 'uturn';
  if (modifier === 'sharp left') return 'sharp_left';
  if (modifier === 'sharp right') return 'sharp_right';
  if (modifier === 'slight left') return 'slight_left';
  if (modifier === 'slight right') return 'slight_right';
  if (modifier === 'left') return 'turn_left';
  if (modifier === 'right') return 'turn_right';
  return 'straight';
}

export class MapboxAdapter implements IMapProvider {
  readonly name = 'mapbox' as const;

  constructor(private readonly accessToken: string) {}

  async computeRoute(req: RouteRequest): Promise<RouteData> {
    const routes = await this.fetchDirections(req, false);
    const first = routes[0];
    if (!first) throw new Error('Mapbox Directions API returned no routes');
    return first;
  }

  async computeAlternativeRoutes(req: RouteRequest): Promise<RouteData[]> {
    return this.fetchDirections(req, true);
  }

  private async fetchDirections(req: RouteRequest, alternatives: boolean): Promise<RouteData[]> {
    const points = [req.origin, ...(req.waypoints ?? []).map((w) => w.location), req.destination];
    const coordStr = points.map((p) => `${p.lng},${p.lat}`).join(';');
    const url = new URL(`https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${coordStr}`);
    url.searchParams.set('geometries', 'geojson');
    url.searchParams.set('overview', 'full');
    url.searchParams.set('steps', 'true');
    url.searchParams.set('language', 'th');
    url.searchParams.set('alternatives', alternatives ? 'true' : 'false');
    if (req.avoidTolls) url.searchParams.set('exclude', 'toll');
    url.searchParams.set('access_token', this.accessToken);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), MAPBOX_TIMEOUT_MS);
    try {
      const res = await fetch(url.toString(), { signal: controller.signal });
      if (!res.ok) throw new Error(`Mapbox Directions API error: ${res.status}`);
      const json = (await res.json()) as {
        routes?: Array<{
          distance: number;
          duration: number;
          duration_typical?: number;
          weight_name?: string;
          geometry?: { coordinates?: Array<[number, number]> };
          legs?: Array<{
            summary?: string;
            steps?: Array<{
              distance: number;
              duration: number;
              name?: string;
              maneuver?: {
                type?: string;
                modifier?: string;
                instruction?: string;
                location?: [number, number];
              };
            }>;
          }>;
        }>;
      };

      const now = Date.now();
      return (json.routes ?? []).map((r, rIdx) => {
        const coords: LatLng[] = (r.geometry?.coordinates ?? []).map(([lng, lat]) => ({ lat, lng }));
        const rawSteps = (r.legs ?? []).flatMap((l) => l.steps ?? []);
        const steps: RouteStep[] = rawSteps.map((s, idx) => {
          const startLoc = s.maneuver?.location
            ? { lat: s.maneuver.location[1], lng: s.maneuver.location[0] }
            : req.origin;
          const next = rawSteps[idx + 1];
          const endLoc = next?.maneuver?.location
            ? { lat: next.maneuver.location[1], lng: next.maneuver.location[0] }
            : req.destination;
          return {
            index: idx,
            instruction: s.maneuver?.instruction ?? 'ตรงไป',
            roadName: s.name ?? '',
            maneuver: mapMapboxManeuver(s.maneuver?.type, s.maneuver?.modifier),
            distanceMeters: Math.round(s.distance),
            durationSeconds: Math.round(s.duration),
            startLocation: startLoc,
            endLocation: endLoc
          };
        });

        const typical = r.duration_typical ?? r.duration;
        return {
          routeId: `mapbox_${now}_${rIdx}`,
          provider: 'mapbox',
          encodedPolyline: encodePolyline(coords),
          coordinates: coords,
          totalDistanceMeters: Math.round(r.distance),
          totalDurationSeconds: Math.round(r.duration),
          trafficDelaySeconds: Math.max(0, Math.round(r.duration - typical)),
          steps,
          trafficSegments: [],
          waypoints: req.waypoints ?? [],
          summary: r.legs?.[0]?.summary ?? req.destinationName,
          computedAt: now
        };
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async searchPlacesAlongRoute(req: SearchAlongRouteRequest): Promise<PoiResult[]> {
    const mid = req.routeCoordinates[Math.floor(req.routeCoordinates.length / 2)] ?? req.origin;
    const url = new URL(`https://api.mapbox.com/search/geocode/v6/forward`);
    url.searchParams.set('q', req.query);
    url.searchParams.set('proximity', `${mid.lng},${mid.lat}`);
    url.searchParams.set('limit', '5');
    url.searchParams.set('language', 'th');
    url.searchParams.set('access_token', this.accessToken);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), MAPBOX_TIMEOUT_MS);
    try {
      const res = await fetch(url.toString(), { signal: controller.signal });
      if (!res.ok) return [];
      const json = (await res.json()) as {
        features?: Array<{
          id?: string;
          properties?: { name?: string; full_address?: string; place_formatted?: string };
          geometry?: { coordinates?: [number, number] };
        }>;
      };
      return (json.features ?? []).map((f) => {
        const lng = f.geometry?.coordinates?.[0] ?? mid.lng;
        const lat = f.geometry?.coordinates?.[1] ?? mid.lat;
        const dist = haversineMeters(mid, { lat, lng });
        return {
          placeId: f.id ?? `mbplace_${Math.round(dist)}`,
          name: f.properties?.name ?? req.query,
          category: 'poi',
          address: f.properties?.full_address ?? f.properties?.place_formatted ?? '',
          location: { lat, lng },
          distanceMeters: Math.round(dist),
          detourMins: Math.min(req.maxDetourMins, Math.max(2, Math.round(dist / 350)))
        };
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async getPlaceDetails(): Promise<Waypoint | null> {
    return null;
  }
}
