import { describe, expect, test } from 'bun:test';
import { OUT_OF_DOMAIN_REFUSAL_TH, type TripState } from '@exomap/shared';
import { GeminiCopilotAdapter } from '../src/adapters/llm/gemini-copilot.adapter';
import { MockMapAdapter } from '../src/adapters/map/mock-map.adapter';
import { RedisTripStateRepository } from '../src/repositories/trip-state.redis';
import { AiCopilotService, evaluateDomainGuardrail } from '../src/services/ai-copilot.service';
import { RoutePlannerService } from '../src/services/route-planner.service';

async function buildService() {
  const store = new RedisTripStateRepository();
  const map = new MockMapAdapter();
  const planner = new RoutePlannerService(map, store);
  const llm = new GeminiCopilotAdapter('gemini-helium'); // offline fallback mode
  const copilot = new AiCopilotService(llm, planner, store);
  const origin = { lat: 13.7651, lng: 100.6432 };
  const destination = { lat: 13.8035, lng: 100.6148 };
  const state: TripState = {
    tripId: 'trip_ai_1',
    userId: 'u1',
    status: 'navigating',
    origin,
    destinationName: 'เซ็นทรัลอีสต์วิลล์',
    destination,
    currentLocation: origin,
    speedKmh: 45,
    heading: 340,
    accuracyMeters: 5,
    currentStepIndex: 0,
    announcedThresholds: {},
    offRouteSinceTs: null,
    route: await map.computeRoute({ origin, destination, destinationName: 'เซ็นทรัลอีสต์วิลล์' }),
    lastRerouteAt: 0,
    lastTrafficCheckAt: 0,
    updatedAt: Date.now()
  };
  await store.set(state.tripId, state);
  return { copilot, state };
}

describe('AiCopilotService & Strict Domain Guardrails', () => {
  test('rejects off-domain chatter immediately with standard Thai refusal', async () => {
    const check = evaluateDomainGuardrail('เย็นนี้กินอะไรดี');
    expect(check.allowed).toBe(false);
    expect(check.intent).toBe('out_of_domain');

    const { copilot, state } = await buildService();
    const res = await copilot.handleUserUtterance(state, 'เย็นนี้กินอะไรดี', new AbortController().signal);
    expect(res.allowed).toBe(false);
    expect(res.text).toBe(OUT_OF_DOMAIN_REFUSAL_TH);
    expect(res.toolCallsExecuted.length).toBe(0);
  });

  test('searches POI along route and emits AiActionCardPayload', async () => {
    const { copilot, state } = await buildService();
    const res = await copilot.handleUserUtterance(state, 'หาร้านกาแฟระหว่างทางหน่อย', new AbortController().signal);
    expect(res.allowed).toBe(true);
    expect(res.toolCallsExecuted).toContain('search_places_along_route');
    expect(res.actionCard).not.toBeNull();
    expect(res.actionCard?.action_type).toBe('add_waypoint');
    expect(res.actionCard?.auto_dismiss_secs).toBe(8);
  });

  test('requests alternative route and emits switch_route action card', async () => {
    const { copilot, state } = await buildService();
    const res = await copilot.handleUserUtterance(state, 'ข้างหน้ารถติดไหม มีทางเลี่ยงไหม', new AbortController().signal);
    expect(res.allowed).toBe(true);
    expect(res.toolCallsExecuted).toContain('request_alternative_route');
    expect(res.actionCard?.action_type).toBe('switch_route');
  });
});
