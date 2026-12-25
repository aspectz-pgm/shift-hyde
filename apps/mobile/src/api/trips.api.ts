import type { HazardType, LatLng, RouteData, TripState } from '@exomap/shared';
import { API_CONFIG } from '../constants/theme';

export const tripsApi = {
  async checkHealth(): Promise<{ status: string; mapProvider: string; redis: string }> {
    const res = await fetch(`${API_CONFIG.httpBaseUrl}/api/health`);
    if (!res.ok) throw new Error(`Health check failed: ${res.status}`);
    return res.json() as Promise<{ status: string; mapProvider: string; redis: string }>;
  },

  async createTrip(input: {
    origin: LatLng;
    destination: LatLng;
    destinationName: string;
    avoidTolls?: boolean;
  }): Promise<{ tripId: string; state: TripState; route: RouteData | null }> {
    const res = await fetch(`${API_CONFIG.httpBaseUrl}/api/v1/trips`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input)
    });
    if (!res.ok) throw new Error(`Create trip failed: ${res.status}`);
    return res.json() as Promise<{ tripId: string; state: TripState; route: RouteData | null }>;
  },

  async reportHazard(tripId: string, input: { hazardType: HazardType; lat: number; lng: number; heading: number }): Promise<void> {
    await fetch(`${API_CONFIG.httpBaseUrl}/api/v1/trips/${encodeURIComponent(tripId)}/hazards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input)
    });
  }
};
