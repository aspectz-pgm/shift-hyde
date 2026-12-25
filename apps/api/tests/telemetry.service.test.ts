import { describe, expect, test } from 'bun:test';
import type { TripState } from '@exomap/shared';
import { TelemetryService } from '../src/services/telemetry.service';
import { decodePolyline, encodePolyline, haversineMeters } from '../src/utils/geo.util';

function createTestTripState(): TripState {
  // Straight northward route ~1000m along lng = 100.6400
  const start = { lat: 13.7600, lng: 100.6400 };
  const turn = { lat: 13.7690, lng: 100.6400 }; // ~1000m north
  const dest = { lat: 13.7690, lng: 100.6490 }; // ~975m east
  const coords = [start, turn, dest];
  return {
    tripId: 'trip_geo_test',
    userId: 'u1',
    status: 'navigating',
    origin: start,
    destinationName: 'เซ็นทรัลอีสต์วิลล์',
    destination: dest,
    currentLocation: start,
    speedKmh: 50,
    heading: 0,
    accuracyMeters: 5,
    currentStepIndex: 0,
    announcedThresholds: {},
    offRouteSinceTs: null,
    route: {
      routeId: 'r1',
      provider: 'mock',
      encodedPolyline: encodePolyline(coords),
      coordinates: coords,
      totalDistanceMeters: Math.round(haversineMeters(start, turn) + haversineMeters(turn, dest)),
      totalDurationSeconds: 180,
      trafficDelaySeconds: 60,
      steps: [
        {
          index: 0,
          instruction: 'เลี้ยวขวาเข้า ลาดพร้าว 101',
          roadName: 'ลาดพร้าว 101',
          maneuver: 'turn_right',
          distanceMeters: Math.round(haversineMeters(start, turn)),
          durationSeconds: 90,
          startLocation: start,
          endLocation: turn
        },
        {
          index: 1,
          instruction: 'ถึง เซ็นทรัลอีสต์วิลล์',
          roadName: 'เซ็นทรัลอีสต์วิลล์',
          maneuver: 'arrive',
          distanceMeters: Math.round(haversineMeters(turn, dest)),
          durationSeconds: 90,
          startLocation: turn,
          endLocation: dest
        }
      ],
      trafficSegments: [],
      waypoints: [],
      summary: 'Test route',
      computedAt: Date.now()
    },
    lastRerouteAt: 0,
    lastTrafficCheckAt: 0,
    updatedAt: Date.now()
  };
}

describe('TelemetryService (Fast Path < 50ms, Zero-LLM)', () => {
  const service = new TelemetryService();

  test('polyline encode/decode round-trip stays within 2 meters', () => {
    const pts = [
      { lat: 13.76512, lng: 100.64321 },
      { lat: 13.78123, lng: 100.62954 },
      { lat: 13.80351, lng: 100.61482 }
    ];
    const decoded = decodePolyline(encodePolyline(pts));
    expect(decoded.length).toBe(pts.length);
    for (let i = 0; i < pts.length; i++) {
      expect(haversineMeters(pts[i]!, decoded[i]!)).toBeLessThan(2);
    }
  });

  test('emits 500m, 200m, 50m nav_alerts once each and triggers urgent interrupt at 50m', () => {
    let state = createTestTripState();
    const t0 = 1_700_000_000_000;

    // ~450m before turn (lat 13.7690)
    let r = service.processTick(state, { trip_id: state.tripId, lat: 13.7650, lng: 100.6400, speed: 50, heading: 0, accuracy: 4, ts: t0 });
    expect(r.alerts.length).toBe(1);
    expect(r.alerts[0]?.priority).toBe('normal');
    expect(r.urgentInterrupt).toBe(false);
    state = r.state;

    // Same ~440m -> no duplicate alert
    r = service.processTick(state, { trip_id: state.tripId, lat: 13.7651, lng: 100.6400, speed: 50, heading: 0, accuracy: 4, ts: t0 + 1000 });
    expect(r.alerts.length).toBe(0);
    state = r.state;

    // ~170m before turn -> 200m threshold
    r = service.processTick(state, { trip_id: state.tripId, lat: 13.7675, lng: 100.6400, speed: 45, heading: 0, accuracy: 4, ts: t0 + 2000 });
    expect(r.alerts.length).toBe(1);
    expect(r.alerts[0]?.priority).toBe('normal');
    state = r.state;

    // ~44m before turn -> 50m urgent threshold
    const startPerf = performance.now();
    r = service.processTick(state, { trip_id: state.tripId, lat: 13.7686, lng: 100.6400, speed: 30, heading: 0, accuracy: 4, ts: t0 + 3000 });
    const elapsedMs = performance.now() - startPerf;

    expect(r.alerts.length).toBe(1);
    expect(r.alerts[0]?.priority).toBe('urgent');
    expect(r.urgentInterrupt).toBe(true);
    expect(elapsedMs).toBeLessThan(50);
  });

  test('triggers off-route reroute only after > 40m deviation for >= 3 seconds', () => {
    let state = createTestTripState();
    const baseTs = 1_700_000_010_000;
    // Offset ~108m east (0.001 deg lng at lat 13.76)
    const offLoc = { lat: 13.7630, lng: 100.6410 };

    let r = service.processTick(state, { trip_id: state.tripId, ...offLoc, speed: 40, heading: 90, accuracy: 5, ts: baseTs });
    expect(r.distanceFromRouteMeters).toBeGreaterThan(40);
    expect(r.shouldReroute).toBe(false);
    state = r.state;

    r = service.processTick(state, { trip_id: state.tripId, ...offLoc, speed: 40, heading: 90, accuracy: 5, ts: baseTs + 2000 });
    expect(r.shouldReroute).toBe(false);
    state = r.state;

    r = service.processTick(state, { trip_id: state.tripId, ...offLoc, speed: 40, heading: 90, accuracy: 5, ts: baseTs + 3500 });
    expect(r.shouldReroute).toBe(true);
  });
});
