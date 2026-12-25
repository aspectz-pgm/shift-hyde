import * as Location from 'expo-location';
import { useEffect } from 'react';
import { navSocketClient } from '../api/nav-socket.client';
import { useNavigationStore } from '../store/navigation.store';

export function useGpsTelemetry(enabled: boolean): void {
  const tripId = useNavigationStore((s) => s.tripId);
  const updateTelemetry = useNavigationStore((s) => s.updateTelemetry);

  useEffect(() => {
    if (!enabled) return;
    let subscription: Location.LocationSubscription | null = null;
    let cancelled = false;

    void (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== 'granted' || cancelled) return;

        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 1000,
            distanceInterval: 1
          },
          (position) => {
            const loc = { lat: position.coords.latitude, lng: position.coords.longitude };
            const speedKmh = Math.max(0, (position.coords.speed ?? 0) * 3.6);
            const heading = Math.max(0, position.coords.heading ?? 0);
            updateTelemetry(loc, speedKmh, heading);
            navSocketClient.sendGpsTick(tripId, loc, speedKmh, heading, position.coords.accuracy ?? 5);
          }
        );
      } catch {
        // Simulator or web fallback keeps demo telemetry active.
      }
    })();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [enabled, tripId, updateTelemetry]);
}
