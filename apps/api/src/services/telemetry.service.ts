import type { ManeuverType, ServerWsEvent, TripState } from '@exomap/shared';
import { distanceToPolyline, haversineMeters } from '../utils/geo.util';

export const ALERT_THRESHOLDS_METERS = [500, 200, 50] as const;
export const OFF_ROUTE_DISTANCE_METERS = 40;
export const OFF_ROUTE_DURATION_MS = 3_000;
export const STEP_ADVANCE_RADIUS_METERS = 25;

export interface GpsTickInput {
  trip_id: string;
  lat: number;
  lng: number;
  speed: number;
  heading: number;
  accuracy: number;
  ts: number;
}

export interface TelemetryTickResult {
  state: TripState;
  alerts: Extract<ServerWsEvent, { type: 'nav_alert' }>[];
  shouldReroute: boolean;
  urgentInterrupt: boolean;
  distanceFromRouteMeters: number;
  distanceToNextTurnMeters: number;
  etaMins: number;
  remainingKm: number;
}

const MANEUVER_THAI_LABELS: Record<ManeuverType, string> = {
  turn_left: 'เลี้ยวซ้าย',
  turn_right: 'เลี้ยวขวา',
  slight_left: 'เบี่ยงซ้าย',
  slight_right: 'เบี่ยงขวา',
  sharp_left: 'เลี้ยวซ้ายหักศอก',
  sharp_right: 'เลี้ยวขวาหักศอก',
  uturn: 'กลับรถ',
  straight: 'ตรงไป',
  merge: 'เข้าช่องทางหลัก',
  ramp_left: 'ออกทางลาดซ้าย',
  ramp_right: 'ออกทางลาดขวา',
  roundabout: 'เข้าวงเวียน',
  arrive: 'ถึงจุดหมาย',
  depart: 'ออกเดินทาง'
};

export function formatManeuverAlertText(maneuver: ManeuverType, distanceMeters: number, roadName: string): string {
  const action = MANEUVER_THAI_LABELS[maneuver];
  const roundedDist = distanceMeters <= 60 ? 50 : distanceMeters <= 230 ? 200 : 500;
  if (maneuver === 'arrive') {
    return `อีก ${roundedDist} เมตร จะถึง${roadName || 'จุดหมายปลายทาง'}`;
  }
  const roadSuffix = roadName ? `เข้า ${roadName}` : '';
  return `อีก ${roundedDist} เมตร ${action}${roadSuffix}`;
}

export class TelemetryService {
  processTick(currentState: TripState, tick: GpsTickInput): TelemetryTickResult {
    const location = { lat: tick.lat, lng: tick.lng };
    const speedKmh = Math.max(0, tick.speed);
    const updatedAnnounced: Record<string, number[]> = {};
    for (const [k, v] of Object.entries(currentState.announcedThresholds)) {
      updatedAnnounced[k] = [...v];
    }

    const state: TripState = {
      ...currentState,
      currentLocation: location,
      speedKmh,
      heading: ((tick.heading % 360) + 360) % 360,
      accuracyMeters: tick.accuracy,
      announcedThresholds: updatedAnnounced,
      updatedAt: tick.ts
    };

    const route = state.route;
    if (!route || route.coordinates.length === 0) {
      return {
        state,
        alerts: [],
        shouldReroute: false,
        urgentInterrupt: false,
        distanceFromRouteMeters: 0,
        distanceToNextTurnMeters: 0,
        etaMins: 0,
        remainingKm: 0
      };
    }

    const polyResult = distanceToPolyline(location, route.coordinates);
    let shouldReroute = false;

    if (polyResult.distanceMeters > OFF_ROUTE_DISTANCE_METERS) {
      if (state.offRouteSinceTs === null) {
        state.offRouteSinceTs = tick.ts;
      } else if (tick.ts - state.offRouteSinceTs >= OFF_ROUTE_DURATION_MS) {
        shouldReroute = true;
      }
    } else {
      state.offRouteSinceTs = null;
    }

    const alerts: Extract<ServerWsEvent, { type: 'nav_alert' }>[] = [];
    let urgentInterrupt = false;
    let stepIdx = Math.min(state.currentStepIndex, Math.max(0, route.steps.length - 1));
    let step = route.steps[stepIdx];
    let distanceToNextTurn = 0;

    if (step) {
      distanceToNextTurn = haversineMeters(location, step.endLocation);

      if (distanceToNextTurn <= STEP_ADVANCE_RADIUS_METERS && stepIdx < route.steps.length - 1) {
        stepIdx += 1;
        state.currentStepIndex = stepIdx;
        step = route.steps[stepIdx];
        if (step) {
          distanceToNextTurn = haversineMeters(location, step.endLocation);
        }
      } else if (distanceToNextTurn <= STEP_ADVANCE_RADIUS_METERS && stepIdx === route.steps.length - 1) {
        state.status = 'arrived';
      }
    }

    if (step) {
      const stepKey = String(step.index);
      const announced = state.announcedThresholds[stepKey] ?? [];
      for (const threshold of ALERT_THRESHOLDS_METERS) {
        if (distanceToNextTurn <= threshold && !announced.includes(threshold)) {
          const priority: 'normal' | 'urgent' = threshold <= 50 ? 'urgent' : 'normal';
          const text = formatManeuverAlertText(step.maneuver, threshold, step.roadName);
          announced.push(threshold);
          state.announcedThresholds[stepKey] = announced;
          alerts.push({
            type: 'nav_alert',
            trip_id: state.tripId,
            maneuver: step.maneuver,
            distance_m: Math.round(distanceToNextTurn),
            text,
            road_name: step.roadName,
            priority,
            step_index: step.index,
            ts: tick.ts
          });
          if (priority === 'urgent') urgentInterrupt = true;
          break;
        }
      }
    }

    const remainingKm = Number((polyResult.remainingDistanceMeters / 1000).toFixed(2));
    const avgSpeedMps = speedKmh > 10 ? speedKmh / 3.6 : 8.33;
    const baseEtaMins = route.totalDistanceMeters > 0
      ? (polyResult.remainingDistanceMeters / Math.max(1, route.totalDistanceMeters)) * (route.totalDurationSeconds / 60)
      : polyResult.remainingDistanceMeters / avgSpeedMps / 60;
    const etaMins = Math.max(0, Math.round(baseEtaMins + route.trafficDelaySeconds / 60));

    return {
      state,
      alerts,
      shouldReroute,
      urgentInterrupt,
      distanceFromRouteMeters: Math.round(polyResult.distanceMeters),
      distanceToNextTurnMeters: Math.round(distanceToNextTurn),
      etaMins,
      remainingKm
    };
  }
}
