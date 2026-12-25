import type { LatLng, ManeuverType, PoiResult, RouteData, RouteStep, Waypoint } from '@exomap/shared';
import { decodePolyline, haversineMeters } from '../../utils/geo.util';
import type { IMapProvider, RouteRequest, SearchAlongRouteRequest } from './map.interface';

const GOOGLE_TIMEOUT_MS = 8_000;

function parseGoogleDurationSeconds(value?: string): number {
  if (!value) return 0;
  const match = value.match(/^(\d+(?:\.\d+)?)s$/);
  return match?.[1] ? Math.round(Number(match[1])) : 0;
}

function mapGoogleManeuver(raw?: string): ManeuverType {
  switch (raw) {
    case 'TURN_LEFT': return 'turn_left';
    case 'TURN_RIGHT': return 'turn_right';
    case 'TURN_SLIGHT_LEFT': return 'slight_left';
    case 'TURN_SLIGHT_RIGHT': return 'slight_right';
    case 'TURN_SHARP_LEFT': return 'sharp_left';
    case 'TURN_SHARP_RIGHT': return 'sharp_right';
    case 'UTURN_LEFT':
    case 'UTURN_RIGHT': return 'uturn';
    case 'MERGE': return 'merge';
    case 'RAMP_LEFT': return 'ramp_left';
    case 'RAMP_RIGHT': return 'ramp_right';
    case 'ROUNDABOUT_LEFT':
    case 'ROUNDABOUT_RIGHT': return 'roundabout';
    case 'DEPART': return 'depart';
    default: return 'straight';
  }
}

export class GoogleRoutesAdapter implements IMapProvider {
  readonly name = 'google' as const;

  constructor(private readonly apiKey: string) {}

  async computeRoute(req: RouteRequest): Promise<RouteData> {
    const routes = await this.fetchRoutes(req, false);
    const first = routes[0];
    if (!first) throw new Error('Google Routes API returned no routes');
    return first;
  }

  async computeAlternativeRoutes(req: RouteRequest): Promise<RouteData[]> {
    return this.fetchRoutes(req, true);
  }

  private async fetchRoutes(req: RouteRequest, alternatives: boolean): Promise<RouteData[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GOOGLE_TIMEOUT_MS);
    try {
      const body = {
        origin: { location: { latLng: { latitude: req.origin.lat, longitude: req.origin.lng } } },
        destination: { location: { latLng: { latitude: req.destination.lat, longitude: req.destination.lng } } },
        intermediates: (req.waypoints ?? []).map((wp) => ({
          location: { latLng: { latitude: wp.location.lat, longitude: wp.location.lng } }
        })),
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE',
        computeAlternativeRoutes: alternatives,
        routeModifiers: { avoidTolls: req.avoidTolls ?? false },
        languageCode: 'th'
      };

      const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': this.apiKey,
          'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.staticDuration,routes.polyline.encodedPolyline,routes.legs.steps,routes.description'
        },
        body: JSON.stringify(body),
        signal: controller.signal
      });

      if (!res.ok) {
        throw new Error(`Google Routes API error: ${res.status}`);
      }

      const json = (await res.json()) as {
        routes?: Array<{
          distanceMeters?: number;
          duration?: string;
          staticDuration?: string;
          description?: string;
          polyline?: { encodedPolyline?: string };
          legs?: Array<{
            steps?: Array<{
              distanceMeters?: number;
              staticDuration?: string;
              startLocation?: { latLng?: { latitude: number; longitude: number } };
              endLocation?: { latLng?: { latitude: number; longitude: number } };
              navigationInstruction?: { maneuver?: string; instructions?: string };
            }>;
          }>;
        }>;
      };

      const now = Date.now();
      return (json.routes ?? []).map((r, rIdx) => {
        const encoded = r.polyline?.encodedPolyline ?? '';
        const coordinates = encoded ? decodePolyline(encoded) : [req.origin, req.destination];
        const totalDuration = parseGoogleDurationSeconds(r.duration);
        const staticDuration = parseGoogleDurationSeconds(r.staticDuration);
        const rawSteps = (r.legs ?? []).flatMap((leg) => leg.steps ?? []);
        const steps: RouteStep[] = rawSteps.map((s, idx) => ({
          index: idx,
          instruction: s.navigationInstruction?.instructions ?? 'ตรงไป',
          roadName: s.navigationInstruction?.instructions ?? '',
          maneuver: mapGoogleManeuver(s.navigationInstruction?.maneuver),
          distanceMeters: s.distanceMeters ?? 0,
          durationSeconds: parseGoogleDurationSeconds(s.staticDuration),
          startLocation: {
            lat: s.startLocation?.latLng?.latitude ?? req.origin.lat,
            lng: s.startLocation?.latLng?.longitude ?? req.origin.lng
          },
          endLocation: {
            lat: s.endLocation?.latLng?.latitude ?? req.destination.lat,
            lng: s.endLocation?.latLng?.longitude ?? req.destination.lng
          }
        }));

        return {
          routeId: `google_${now}_${rIdx}`,
          provider: 'google',
          encodedPolyline: encoded,
          coordinates,
          totalDistanceMeters: r.distanceMeters ?? 0,
          totalDurationSeconds: totalDuration,
          trafficDelaySeconds: Math.max(0, totalDuration - staticDuration),
          steps,
          trafficSegments: [],
          waypoints: req.waypoints ?? [],
          summary: r.description ?? req.destinationName,
          computedAt: now
        };
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async searchPlacesAlongRoute(req: SearchAlongRouteRequest): Promise<PoiResult[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GOOGLE_TIMEOUT_MS);
    try {
      const mid = req.routeCoordinates[Math.floor(req.routeCoordinates.length / 2)] ?? req.origin;
      const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': this.apiKey,
          'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.primaryType'
        },
        body: JSON.stringify({
          textQuery: req.query,
          languageCode: 'th',
          maxResultCount: 5,
          locationBias: { circle: { center: { latitude: mid.lat, longitude: mid.lng }, radius: 5000 } }
        }),
        signal: controller.signal
      });
      if (!res.ok) return [];
      const json = (await res.json()) as {
        places?: Array<{
          id?: string;
          displayName?: { text?: string };
          formattedAddress?: string;
          location?: { latitude: number; longitude: number };
          rating?: number;
          primaryType?: string;
        }>;
      };
      return (json.places ?? []).map((p) => {
        const loc: LatLng = { lat: p.location?.latitude ?? mid.lat, lng: p.location?.longitude ?? mid.lng };
        const dist = haversineMeters(mid, loc);
        return {
          placeId: p.id ?? `gplace_${Math.round(dist)}`,
          name: p.displayName?.text ?? req.query,
          category: p.primaryType ?? 'poi',
          address: p.formattedAddress ?? '',
          location: loc,
          distanceMeters: Math.round(dist),
          detourMins: Math.min(req.maxDetourMins, Math.max(2, Math.round(dist / 350))),
          rating: p.rating
        };
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async getPlaceDetails(placeId: string): Promise<Waypoint | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GOOGLE_TIMEOUT_MS);
    try {
      const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
        headers: {
          'X-Goog-Api-Key': this.apiKey,
          'X-Goog-FieldMask': 'id,displayName,formattedAddress,location'
        },
        signal: controller.signal
      });
      if (!res.ok) return null;
      const p = (await res.json()) as {
        id?: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        location?: { latitude: number; longitude: number };
      };
      if (!p.location) return null;
      return {
        placeId: p.id ?? placeId,
        name: p.displayName?.text ?? placeId,
        address: p.formattedAddress,
        location: { lat: p.location.latitude, lng: p.location.longitude }
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
