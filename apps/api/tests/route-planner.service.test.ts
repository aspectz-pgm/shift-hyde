import { describe, expect, test } from 'bun:test';
import type { TripState } from '@exomap/shared';
import { MockMapAdapter } from '../src/adapters/map/mock-map.adapter';
import { RedisTripStateRepository } from '../src/repositories/trip-state.redis';
import { REROUTE_COOLDOWN_MS, RoutePlannerService } from '../src/services/route-planner.service';

describe('RoutePlannerService', () => {
  test('caches initial route and enforces off-route cooldown', async () => {
    const store = new RedisTripStateRepository();
    const planner = new RoutePlannerService(new MockMapAdapter(), store);

    const state: TripState = {
      tripId: 'trip_rp_1',
      userId: 'u1',
      status: 'navigating',
      origin: { lat: 13.7651, lng: 100.6432 },
      destinationName: 'เซ็นทรัลอีสต์วิลล์',
      destination: { lat: 13.8035, lng: 100.6148 },
      currentLocation: { lat: 13.7651, lng: 100.6432 },
      speedKmh: 0,
      heading: 0,
      accuracyMeters: 5,
      currentStepIndex: 0,
      announcedThresholds: {},
      offRouteSinceTs: null,
      route: null,
      lastRerouteAt: 10_000,
      lastTrafficCheckAt: 0,
      updatedAt: 10_000
    };

    const first = await planner.planRouteForTrip(state, 'initial');
    expect(first.route).not.toBeNull();
    expect(first.fromCache).toBe(false);

    const second = await planner.planRouteForTrip(state, 'initial');
    expect(second.fromCache).toBe(true);

    const skipped = await planner.planRouteForTrip(state, 'off_route', { now: 10_000 + 2_000 });
    expect(skipped.skippedDueToCooldown).toBe(true);
    expect(skipped.route).toBeNull();

    const allowed = await planner.planRouteForTrip(state, 'off_route', { now: 10_000 + REROUTE_COOLDOWN_MS + 100 });
    expect(allowed.skippedDueToCooldown).toBe(false);
    expect(allowed.route).not.toBeNull();

    const stateWithRoute: TripState = { ...state, route: first.route };
    const added = await planner.addWaypointToTrip(stateWithRoute, { placeId: 'poi_amazon_ladprao101' });
    expect(added.route.waypoints.length).toBe(1);
    expect(added.waypoint.name).toContain('Amazon');
  });
});
