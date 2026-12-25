import type { LatLng, PoiResult, RouteData, RouteUpdateReason, TripState, Waypoint } from '@exomap/shared';
import type { IMapProvider } from '../adapters/map/map.interface';
import type { TripStateStore } from '../repositories/trip-state.redis';

export const REROUTE_COOLDOWN_MS = 10_000;
export const TRAFFIC_CHECK_COOLDOWN_MS = 120_000;

function roundCoord(v: number): string {
  return v.toFixed(3);
}

function buildRouteCacheKey(origin: LatLng, destination: LatLng, waypoints: Waypoint[], avoidTolls: boolean): string {
  const wpKey = waypoints.map((w) => w.placeId).join(',');
  return `${roundCoord(origin.lat)},${roundCoord(origin.lng)}->${roundCoord(destination.lat)},${roundCoord(destination.lng)}|wp:${wpKey}|t:${avoidTolls ? 1 : 0}`;
}

export interface PlanRouteResult {
  route: RouteData | null;
  fromCache: boolean;
  skippedDueToCooldown: boolean;
}

export class RoutePlannerService {
  constructor(
    private readonly mapProvider: IMapProvider,
    private readonly stateStore: TripStateStore
  ) {}

  async planRouteForTrip(
    state: TripState,
    reason: RouteUpdateReason,
    options?: { avoidTolls?: boolean; avoidTraffic?: boolean; waypoints?: Waypoint[]; now?: number }
  ): Promise<PlanRouteResult> {
    const now = options?.now ?? Date.now();
    if (reason === 'off_route' && now - state.lastRerouteAt < REROUTE_COOLDOWN_MS) {
      return { route: null, fromCache: false, skippedDueToCooldown: true };
    }
    if (reason === 'traffic_refresh' && now - state.lastTrafficCheckAt < TRAFFIC_CHECK_COOLDOWN_MS) {
      return { route: null, fromCache: false, skippedDueToCooldown: true };
    }

    const origin = state.currentLocation ?? state.origin;
    const waypoints = options?.waypoints ?? state.route?.waypoints ?? [];
    const avoidTolls = options?.avoidTolls ?? false;
    const cacheKey = buildRouteCacheKey(origin, state.destination, waypoints, avoidTolls);

    if (reason === 'initial' || reason === 'traffic_refresh') {
      const cached = await this.stateStore.getCachedRoute(cacheKey);
      if (cached) {
        return { route: cached, fromCache: true, skippedDueToCooldown: false };
      }
    }

    const route = await this.mapProvider.computeRoute({
      origin,
      destination: state.destination,
      destinationName: state.destinationName,
      waypoints,
      avoidTolls,
      avoidTraffic: options?.avoidTraffic ?? true
    });

    await this.stateStore.setCachedRoute(cacheKey, route);
    return { route, fromCache: false, skippedDueToCooldown: false };
  }

  async findAlternativeRoute(state: TripState, options: { avoidTolls: boolean; avoidTraffic: boolean }): Promise<RouteData | null> {
    const origin = state.currentLocation ?? state.origin;
    const alternatives = await this.mapProvider.computeAlternativeRoutes({
      origin,
      destination: state.destination,
      destinationName: state.destinationName,
      waypoints: state.route?.waypoints ?? [],
      avoidTolls: options.avoidTolls,
      avoidTraffic: options.avoidTraffic
    });
    return alternatives[0] ?? null;
  }

  async searchPlacesAlongRoute(state: TripState, query: string, maxDetourMins: number): Promise<PoiResult[]> {
    return this.mapProvider.searchPlacesAlongRoute({
      query,
      origin: state.currentLocation ?? state.origin,
      destination: state.destination,
      routeCoordinates: state.route?.coordinates ?? [state.origin, state.destination],
      maxDetourMins
    });
  }

  async addWaypointToTrip(state: TripState, waypointInput: { placeId: string; name?: string; lat?: number; lng?: number }): Promise<{ route: RouteData; waypoint: Waypoint }> {
    let resolved = await this.mapProvider.getPlaceDetails(waypointInput.placeId);
    if (!resolved) {
      resolved = {
        placeId: waypointInput.placeId,
        name: waypointInput.name ?? 'จุดแวะพัก',
        location: {
          lat: waypointInput.lat ?? state.currentLocation?.lat ?? state.origin.lat,
          lng: waypointInput.lng ?? state.currentLocation?.lng ?? state.origin.lng
        },
        detourMins: 4
      };
    }

    const existing = state.route?.waypoints ?? [];
    const nextWaypoints = existing.some((w) => w.placeId === resolved.placeId) ? existing : [...existing, resolved];
    const plan = await this.planRouteForTrip(state, 'waypoint_added', { waypoints: nextWaypoints });
    if (!plan.route) throw new Error('Failed to recompute route with waypoint');
    return { route: plan.route, waypoint: resolved };
  }
}
