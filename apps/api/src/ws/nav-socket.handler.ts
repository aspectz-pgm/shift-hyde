import { ClientWsEventSchema, type RouteData, type RouteUpdateReason, type TripState } from '@exomap/shared';
import type { WSEvents } from 'hono/ws';
import type { TripHistoryRepository } from '../repositories/trip-history.repo';
import type { TripStateStore } from '../repositories/trip-state.redis';
import type { RoutePlannerService } from '../services/route-planner.service';
import type { TelemetryService } from '../services/telemetry.service';
import type { VoicePipelineService } from '../services/voice-pipeline.service';
import { SessionManager } from './session-manager';

export interface NavSocketDependencies {
  sessionManager: SessionManager;
  stateStore: TripStateStore;
  historyRepo: TripHistoryRepository;
  telemetryService: TelemetryService;
  routePlanner: RoutePlannerService;
  voicePipeline: VoicePipelineService;
}

function buildRouteUpdatedEvent(tripId: string, reason: RouteUpdateReason, route: RouteData) {
  return {
    type: 'route_updated' as const,
    trip_id: tripId,
    reason,
    polyline: route.encodedPolyline,
    coordinates: route.coordinates,
    steps: route.steps,
    eta_mins: Math.max(1, Math.round((route.totalDurationSeconds + route.trafficDelaySeconds) / 60)),
    distance_km: Number((route.totalDistanceMeters / 1000).toFixed(1)),
    traffic_delay_mins: Math.round(route.trafficDelaySeconds / 60),
    waypoints: route.waypoints
  };
}

export function createNavSocketHandler(deps: NavSocketDependencies): WSEvents {
  let connCounter = 1;
  const wsToConnId = new WeakMap<object, string>();

  return {
    onOpen(_evt, ws) {
      const connId = `conn_${connCounter++}_${Date.now()}`;
      const socketKey = (ws.raw as object | undefined) ?? ws;
      wsToConnId.set(socketKey, connId);
      deps.sessionManager.register(connId, `pending_${connId}`, ws);
    },

    async onMessage(evt, ws) {
      const socketKey = (ws.raw as object | undefined) ?? ws;
      const connId = wsToConnId.get(socketKey);
      if (!connId) return;
      const session = deps.sessionManager.getByConnection(connId);
      if (!session) return;
      session.lastHeartbeatAt = Date.now();

      if (evt.data instanceof ArrayBuffer) {
        deps.sessionManager.appendAudioChunk(connId, new Uint8Array(evt.data));
        return;
      }
      if (evt.data instanceof Uint8Array) {
        deps.sessionManager.appendAudioChunk(connId, evt.data);
        return;
      }
      if (typeof evt.data !== 'string') return;

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(evt.data);
      } catch {
        deps.sessionManager.sendJson(ws, { type: 'error', code: 'INVALID_JSON', message: 'Malformed JSON payload' });
        return;
      }

      const parsed = ClientWsEventSchema.safeParse(parsedJson);
      if (!parsed.success) {
        deps.sessionManager.sendJson(ws, { type: 'error', code: 'INVALID_EVENT', message: parsed.error.message });
        return;
      }

      const msg = parsed.data;

      if (msg.type === 'ping') {
        deps.sessionManager.sendJson(ws, { type: 'pong', ts: msg.ts, server_ts: Date.now() });
        return;
      }

      if (msg.type === 'session_init') {
        deps.sessionManager.rebindTrip(connId, msg.trip_id);
        let state = await deps.stateStore.get(msg.trip_id);
        const resumed = state !== null;

        if (!state && msg.origin && msg.destination) {
          state = {
            tripId: msg.trip_id,
            userId: msg.user_id ?? 'anonymous',
            status: 'navigating',
            origin: msg.origin,
            destinationName: msg.destination_name ?? 'จุดหมายปลายทาง',
            destination: msg.destination,
            currentLocation: msg.origin,
            speedKmh: 0,
            heading: 0,
            accuracyMeters: 5,
            currentStepIndex: 0,
            announcedThresholds: {},
            offRouteSinceTs: null,
            route: null,
            lastRerouteAt: 0,
            lastTrafficCheckAt: 0,
            updatedAt: Date.now()
          };
          const plan = await deps.routePlanner.planRouteForTrip(state, 'initial');
          state.route = plan.route;
          await deps.stateStore.set(msg.trip_id, state);
          void deps.historyRepo.upsertTrip(state);
        }

        deps.sessionManager.sendJson(ws, {
          type: 'session_ready',
          trip_id: msg.trip_id,
          resumed,
          state
        });
        if (state?.route) {
          deps.sessionManager.sendJson(ws, buildRouteUpdatedEvent(msg.trip_id, 'initial', state.route));
        }
        return;
      }

      if (msg.type === 'gps_tick') {
        deps.sessionManager.rebindTrip(connId, msg.trip_id);
        const current = await deps.stateStore.get(msg.trip_id);
        if (!current) {
          deps.sessionManager.sendJson(ws, { type: 'error', code: 'TRIP_NOT_FOUND', message: `Trip ${msg.trip_id} not initialized` });
          return;
        }

        const result = deps.telemetryService.processTick(current, msg);
        await deps.stateStore.set(msg.trip_id, result.state);

        if (result.urgentInterrupt) {
          deps.sessionManager.triggerBargeIn(msg.trip_id, 'urgent_nav');
        }
        for (const alert of result.alerts) {
          deps.sessionManager.sendJson(ws, alert);
        }

        if (result.shouldReroute) {
          void (async () => {
            const latest = (await deps.stateStore.get(msg.trip_id)) ?? result.state;
            const reroute = await deps.routePlanner.planRouteForTrip(latest, 'off_route');
            if (reroute.route) {
              const updated: TripState = {
                ...latest,
                route: reroute.route,
                currentStepIndex: 0,
                announcedThresholds: {},
                offRouteSinceTs: null,
                lastRerouteAt: Date.now(),
                updatedAt: Date.now()
              };
              await deps.stateStore.set(msg.trip_id, updated);
              deps.sessionManager.sendJson(ws, buildRouteUpdatedEvent(msg.trip_id, 'off_route', reroute.route));
            }
          })();
        }
        return;
      }

      if (msg.type === 'barge_in') {
        deps.sessionManager.triggerBargeIn(msg.trip_id, 'barge_in');
        return;
      }

      if (msg.type === 'voice_start') {
        deps.sessionManager.rebindTrip(connId, msg.trip_id);
        deps.sessionManager.beginVoiceTurn(session, msg.turn_id, msg.mime_type);
        return;
      }

      if (msg.type === 'voice_end') {
        const tripState = await deps.stateStore.get(msg.trip_id);
        if (!tripState) {
          deps.sessionManager.sendJson(ws, { type: 'error', code: 'TRIP_NOT_FOUND', message: `Trip ${msg.trip_id} not initialized` });
          return;
        }
        const abortController = session.activeTurnAbort ?? new AbortController();
        session.activeTurnAbort = abortController;
        session.activeTurnId = msg.turn_id;
        const audioChunks = [...session.audioChunks];
        const mimeType = session.audioMimeType;
        session.audioChunks = [];
        session.copilotState = 'thinking';

        void deps.voicePipeline.handleVoiceTurn({
          tripState,
          turnId: msg.turn_id,
          audioChunks,
          mimeType,
          transcriptOverride: msg.transcript_override,
          signal: abortController.signal,
          emitter: {
            sendJson: (event) => {
              if (event.type === 'copilot_state') session.copilotState = event.state;
              deps.sessionManager.sendJson(ws, event);
            },
            sendBinary: (chunk) => deps.sessionManager.sendBinary(ws, chunk)
          }
        }).finally(() => {
          if (session.activeTurnId === msg.turn_id) {
            session.activeTurnAbort = null;
            session.activeTurnId = null;
          }
        });
        return;
      }

      if (msg.type === 'action_card_response') {
        const card = await deps.stateStore.consumeActionCard(msg.trip_id, msg.action_id);
        if (!msg.accepted || !card) return;
        const tripState = await deps.stateStore.get(msg.trip_id);
        if (!tripState) return;

        if (card.action_type === 'add_waypoint') {
          const p = card.payload as { place_id?: string; place_name?: string; lat?: number; lng?: number };
          const added = await deps.routePlanner.addWaypointToTrip(tripState, {
            placeId: String(p.place_id ?? 'poi_waypoint'),
            name: typeof p.place_name === 'string' ? p.place_name : card.title,
            lat: typeof p.lat === 'number' ? p.lat : undefined,
            lng: typeof p.lng === 'number' ? p.lng : undefined
          });
          const nextState: TripState = { ...tripState, route: added.route, updatedAt: Date.now() };
          await deps.stateStore.set(msg.trip_id, nextState);
          deps.sessionManager.sendJson(ws, buildRouteUpdatedEvent(msg.trip_id, 'waypoint_added', added.route));
        } else if (card.action_type === 'switch_route') {
          const nextRoute = (card.payload as { route?: RouteData }).route;
          if (nextRoute) {
            const nextState: TripState = {
              ...tripState,
              route: nextRoute,
              currentStepIndex: 0,
              announcedThresholds: {},
              offRouteSinceTs: null,
              updatedAt: Date.now()
            };
            await deps.stateStore.set(msg.trip_id, nextState);
            deps.sessionManager.sendJson(ws, buildRouteUpdatedEvent(msg.trip_id, 'user_switch', nextRoute));
          }
        }
      }
    },

    onClose(_evt, ws) {
      const socketKey = (ws.raw as object | undefined) ?? ws;
      const connId = wsToConnId.get(socketKey);
      if (connId) {
        deps.sessionManager.unregister(connId);
      }
    }
  };
}
