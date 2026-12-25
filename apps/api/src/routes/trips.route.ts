import { HazardTypeSchema, LatLngSchema, type TripState } from '@exomap/shared';
import { Hono } from 'hono';
import { z } from 'zod';
import type { TripHistoryRepository } from '../repositories/trip-history.repo';
import type { TripStateStore } from '../repositories/trip-state.redis';
import type { RoutePlannerService } from '../services/route-planner.service';

const CreateTripRequestSchema = z.object({
  tripId: z.string().min(1).optional(),
  userId: z.string().min(1).default('demo_driver'),
  origin: LatLngSchema,
  destination: LatLngSchema,
  destinationName: z.string().min(1),
  avoidTolls: z.boolean().optional()
});

const ReportHazardRequestSchema = z.object({
  hazardType: HazardTypeSchema,
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  heading: z.number().finite().min(0).max(360).default(0)
});

export function createTripsRoute(deps: {
  stateStore: TripStateStore;
  historyRepo: TripHistoryRepository;
  routePlanner: RoutePlannerService;
}): Hono {
  const router = new Hono();

  router.get('/', async (c) => {
    const trips = await deps.historyRepo.listRecentTrips(20);
    return c.json({ trips });
  });

  router.post('/', async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = CreateTripRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid trip request', details: parsed.error.flatten() }, 400);
    }

    const input = parsed.data;
    const tripId = input.tripId ?? `trip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const now = Date.now();
    const state: TripState = {
      tripId,
      userId: input.userId,
      status: 'navigating',
      origin: input.origin,
      destinationName: input.destinationName,
      destination: input.destination,
      currentLocation: input.origin,
      speedKmh: 0,
      heading: 0,
      accuracyMeters: 5,
      currentStepIndex: 0,
      announcedThresholds: {},
      offRouteSinceTs: null,
      route: null,
      lastRerouteAt: 0,
      lastTrafficCheckAt: now,
      updatedAt: now
    };

    const plan = await deps.routePlanner.planRouteForTrip(state, 'initial', {
      avoidTolls: input.avoidTolls
    });
    state.route = plan.route;
    await deps.stateStore.set(tripId, state);
    await deps.historyRepo.upsertTrip(state);

    return c.json({ tripId, state, route: plan.route, fromCache: plan.fromCache }, 201);
  });

  router.get('/:tripId', async (c) => {
    const tripId = c.req.param('tripId');
    const live = await deps.stateStore.get(tripId);
    if (live) return c.json({ source: 'hot_state', state: live });
    const history = await deps.historyRepo.getByTripUuid(tripId);
    if (history) return c.json({ source: 'history', trip: history });
    return c.json({ error: 'Trip not found' }, 404);
  });

  router.post('/:tripId/hazards', async (c) => {
    const tripId = c.req.param('tripId');
    const body = await c.req.json().catch(() => null);
    const parsed = ReportHazardRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid hazard report', details: parsed.error.flatten() }, 400);
    }

    const report = await deps.historyRepo.createHazardReport(
      tripId,
      parsed.data.hazardType,
      parsed.data.lat,
      parsed.data.lng,
      parsed.data.heading
    );
    return c.json({ report }, 201);
  });

  return router;
}
