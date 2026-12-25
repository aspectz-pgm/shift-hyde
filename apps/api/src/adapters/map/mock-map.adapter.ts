import type { LatLng, PoiResult, RouteData, RouteStep, Waypoint } from '@exomap/shared';
import { encodePolyline, haversineMeters } from '../../utils/geo.util';
import type { IMapProvider, RouteRequest, SearchAlongRouteRequest } from './map.interface';

const BANGKOK_POIS: PoiResult[] = [
  {
    placeId: 'poi_amazon_ladprao101',
    name: 'Café Amazon ลาดพร้าว 101',
    category: 'cafe',
    address: 'ถ.ลาดพร้าว 101 คลองจั่น บางกะปิ',
    location: { lat: 13.7812, lng: 100.6295 },
    distanceMeters: 650,
    detourMins: 4,
    rating: 4.5,
    openNow: true
  },
  {
    placeId: 'poi_ptt_ekamai_ramintra',
    name: 'ปตท. เลียบด่วนเอกมัย-รามอินทรา',
    category: 'gas_station',
    address: 'ถ.ประดิษฐ์มนูธรรม ลาดพร้าว กรุงเทพฯ',
    location: { lat: 13.7968, lng: 100.6194 },
    distanceMeters: 900,
    detourMins: 3,
    rating: 4.4,
    openNow: true
  },
  {
    placeId: 'poi_starbucks_eastville',
    name: 'Starbucks Central EastVille',
    category: 'cafe',
    address: 'เซ็นทรัลอีสต์วิลล์ ชั้น 1',
    location: { lat: 13.8035, lng: 100.6148 },
    distanceMeters: 1100,
    detourMins: 5,
    rating: 4.7,
    openNow: true
  },
  {
    placeId: 'poi_bangchak_kaset',
    name: 'บางจาก ประดิษฐ์มนูธรรม',
    category: 'gas_station',
    address: 'ถ.ประดิษฐ์มนูธรรม วังทองหลาง',
    location: { lat: 13.7890, lng: 100.6225 },
    distanceMeters: 420,
    detourMins: 2,
    rating: 4.3,
    openNow: true
  },
  {
    placeId: 'poi_khao_man_gai_101',
    name: 'ร้านอาหารจานด่วน ปากซอย 101',
    category: 'restaurant',
    address: 'ปากซอยลาดพร้าว 101',
    location: { lat: 13.7764, lng: 100.6348 },
    distanceMeters: 300,
    detourMins: 3,
    rating: 4.6,
    openNow: true
  }
];

function interpolate(a: LatLng, b: LatLng, fraction: number): LatLng {
  return {
    lat: a.lat + (b.lat - a.lat) * fraction,
    lng: a.lng + (b.lng - a.lng) * fraction
  };
}

export class MockMapAdapter implements IMapProvider {
  readonly name = 'mock' as const;

  async computeRoute(req: RouteRequest): Promise<RouteData> {
    const waypoints = req.waypoints ?? [];
    const anchorPoints = [req.origin, ...waypoints.map((w) => w.location), req.destination];
    const coordinates: LatLng[] = [];

    for (let i = 0; i < anchorPoints.length - 1; i++) {
      const start = anchorPoints[i];
      const end = anchorPoints[i + 1];
      if (!start || !end) continue;
      for (let step = 0; step < 5; step++) {
        coordinates.push(interpolate(start, end, step / 5));
      }
    }
    coordinates.push(req.destination);

    let totalDistance = 0;
    for (let i = 0; i < coordinates.length - 1; i++) {
      const a = coordinates[i];
      const b = coordinates[i + 1];
      if (a && b) totalDistance += haversineMeters(a, b);
    }
    totalDistance = Math.max(totalDistance, 1400);

    const p1 = coordinates[Math.floor(coordinates.length * 0.35)] ?? interpolate(req.origin, req.destination, 0.35);
    const p2 = coordinates[Math.floor(coordinates.length * 0.72)] ?? interpolate(req.origin, req.destination, 0.72);

    const steps: RouteStep[] = [
      {
        index: 0,
        instruction: 'เลี้ยวซ้ายเข้า ลาดพร้าว 101',
        roadName: 'ลาดพร้าว 101',
        maneuver: 'turn_left',
        distanceMeters: Math.round(totalDistance * 0.35),
        durationSeconds: Math.round(totalDistance * 0.03),
        startLocation: req.origin,
        endLocation: p1
      },
      {
        index: 1,
        instruction: req.avoidTolls ? 'ตรงไปตามถนนประดิษฐ์มนูธรรม (เลี่ยงทางด่วน)' : 'เบี่ยงขวาเข้าเลียบทางด่วนรามอินทรา',
        roadName: req.avoidTolls ? 'ประดิษฐ์มนูธรรม' : 'เลียบด่วนรามอินทรา',
        maneuver: req.avoidTolls ? 'straight' : 'ramp_right',
        distanceMeters: Math.round(totalDistance * 0.37),
        durationSeconds: Math.round(totalDistance * 0.035),
        startLocation: p1,
        endLocation: p2
      },
      {
        index: 2,
        instruction: `ถึง ${req.destinationName}`,
        roadName: req.destinationName,
        maneuver: 'arrive',
        distanceMeters: Math.round(totalDistance * 0.28),
        durationSeconds: Math.round(totalDistance * 0.025),
        startLocation: p2,
        endLocation: req.destination
      }
    ];

    const detourSecs = waypoints.reduce((sum, wp) => sum + (wp.detourMins ?? 3) * 60, 0);
    const trafficDelaySeconds = req.avoidTraffic ? 180 : 480;
    const baseDuration = Math.round(totalDistance / 9.5) + detourSecs;

    return {
      routeId: `mock_${Date.now()}_${req.avoidTolls ? 'notoll' : 'std'}`,
      provider: 'mock',
      encodedPolyline: encodePolyline(coordinates),
      coordinates,
      totalDistanceMeters: Math.round(totalDistance),
      totalDurationSeconds: baseDuration,
      trafficDelaySeconds,
      steps,
      trafficSegments: [
        { startPointIndex: 0, endPointIndex: 3, severity: 'free', delaySeconds: 0 },
        { startPointIndex: 3, endPointIndex: 6, severity: req.avoidTraffic ? 'moderate' : 'heavy', delaySeconds: trafficDelaySeconds },
        { startPointIndex: 6, endPointIndex: Math.max(6, coordinates.length - 1), severity: 'free', delaySeconds: 0 }
      ],
      waypoints,
      summary: req.avoidTolls ? 'ทางลัดเลียบด่วน (เลี่ยงรถติด)' : 'เส้นทางแนะนำหลัก',
      computedAt: Date.now()
    };
  }

  async computeAlternativeRoutes(req: RouteRequest): Promise<RouteData[]> {
    const primary = await this.computeRoute(req);
    const alt = await this.computeRoute({ ...req, avoidTraffic: true, avoidTolls: req.avoidTolls ?? false });
    alt.routeId = `mock_alt_${Date.now()}`;
    alt.summary = 'ทางลัดเลียบด่วนรามอินทรา (เร็วกว่า 9 นาที)';
    alt.totalDurationSeconds = Math.max(300, primary.totalDurationSeconds - 540);
    alt.trafficDelaySeconds = 60;
    return [alt, primary];
  }

  async searchPlacesAlongRoute(req: SearchAlongRouteRequest): Promise<PoiResult[]> {
    const q = req.query.toLowerCase();
    const matched = BANGKOK_POIS.filter((poi) => {
      if (poi.detourMins > req.maxDetourMins) return false;
      if (q.includes('กาแฟ') || q.includes('coffee') || q.includes('คาเฟ่') || q.includes('cafe') || q.includes('amazon') || q.includes('starbucks')) {
        return poi.category === 'cafe';
      }
      if (q.includes('ปั๊ม') || q.includes('น้ำมัน') || q.includes('gas') || q.includes('fuel') || q.includes('ev')) {
        return poi.category === 'gas_station';
      }
      if (q.includes('ข้าว') || q.includes('อาหาร') || q.includes('food')) {
        return poi.category === 'restaurant';
      }
      return true;
    });
    return matched.length > 0 ? matched : BANGKOK_POIS.filter((p) => p.detourMins <= req.maxDetourMins).slice(0, 3);
  }

  async getPlaceDetails(placeId: string): Promise<Waypoint | null> {
    const found = BANGKOK_POIS.find((p) => p.placeId === placeId);
    if (!found) return null;
    return {
      placeId: found.placeId,
      name: found.name,
      address: found.address,
      location: found.location,
      detourMins: found.detourMins
    };
  }
}
