import type { LatLng, ManeuverType, RouteStep, Waypoint } from '@exomap/shared';
import { create } from 'zustand';

export type HudMode = 'idle' | 'navigating' | 'copilot' | 'action_card';
export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected';

interface NavigationStoreState {
  hudMode: HudMode;
  connectionStatus: ConnectionStatus;
  tripId: string;
  destinationName: string;
  searchQuery: string;
  currentLocation: LatLng;
  speedKmh: number;
  heading: number;
  etaMins: number;
  remainingKm: number;
  trafficDelayMins: number;
  arrivalTimeLabel: string;
  isMuted: boolean;
  isHeadingUp: boolean;
  currentManeuver: ManeuverType;
  nextRoadName: string;
  distanceToTurnMeters: number;
  lastAlertText: string | null;
  routeCoordinates: LatLng[];
  steps: RouteStep[];
  waypoints: Waypoint[];
  setHudMode: (mode: HudMode) => void;
  setConnectionStatus: (status: ConnectionStatus) => void;
  setSearchQuery: (q: string) => void;
  setTripId: (tripId: string, destinationName: string) => void;
  updateTelemetry: (loc: LatLng, speedKmh: number, heading: number) => void;
  applyRouteUpdate: (payload: {
    coordinates: LatLng[];
    steps: RouteStep[];
    eta_mins: number;
    distance_km: number;
    traffic_delay_mins: number;
    waypoints: Waypoint[];
  }) => void;
  applyNavAlert: (payload: { maneuver: ManeuverType; distance_m: number; road_name: string; text: string }) => void;
  toggleMute: () => void;
  toggleHeadingUp: () => void;
}

function formatArrivalTime(etaMins: number): string {
  const arrival = new Date(Date.now() + etaMins * 60_000);
  const hh = String(arrival.getHours()).padStart(2, '0');
  const mm = String(arrival.getMinutes()).padStart(2, '0');
  return `${hh}:${mm} น.`;
}

const DEFAULT_ORIGIN: LatLng = { lat: 13.7651, lng: 100.6432 };

export const useNavigationStore = create<NavigationStoreState>((set) => ({
  hudMode: 'navigating',
  connectionStatus: 'disconnected',
  tripId: 'demo_ladprao_eastville',
  destinationName: 'เซ็นทรัลอีสต์วิลล์',
  searchQuery: '',
  currentLocation: DEFAULT_ORIGIN,
  speedKmh: 62,
  heading: 342,
  etaMins: 24,
  remainingKm: 14.2,
  trafficDelayMins: 8,
  arrivalTimeLabel: formatArrivalTime(24),
  isMuted: false,
  isHeadingUp: true,
  currentManeuver: 'turn_left',
  nextRoadName: 'ลาดพร้าว 101',
  distanceToTurnMeters: 350,
  lastAlertText: null,
  routeCoordinates: [
    { lat: 13.7651, lng: 100.6432 },
    { lat: 13.7764, lng: 100.6348 },
    { lat: 13.789, lng: 100.6225 },
    { lat: 13.8035, lng: 100.6148 }
  ],
  steps: [],
  waypoints: [],
  setHudMode: (hudMode) => set({ hudMode }),
  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setTripId: (tripId, destinationName) => set({ tripId, destinationName }),
  updateTelemetry: (currentLocation, speedKmh, heading) => set({ currentLocation, speedKmh: Math.round(speedKmh), heading }),
  applyRouteUpdate: (payload) => set({
    routeCoordinates: payload.coordinates,
    steps: payload.steps,
    etaMins: payload.eta_mins,
    remainingKm: payload.distance_km,
    trafficDelayMins: payload.traffic_delay_mins,
    waypoints: payload.waypoints,
    arrivalTimeLabel: formatArrivalTime(payload.eta_mins),
    currentManeuver: payload.steps[0]?.maneuver ?? 'turn_left',
    nextRoadName: payload.steps[0]?.roadName ?? 'ลาดพร้าว 101',
    distanceToTurnMeters: Math.round(payload.steps[0]?.distanceMeters ?? 350)
  }),
  applyNavAlert: (payload) => set({
    currentManeuver: payload.maneuver,
    distanceToTurnMeters: Math.round(payload.distance_m),
    nextRoadName: payload.road_name,
    lastAlertText: payload.text
  }),
  toggleMute: () => set((s) => ({ isMuted: !s.isMuted })),
  toggleHeadingUp: () => set((s) => ({ isHeadingUp: !s.isHeadingUp }))
}));
