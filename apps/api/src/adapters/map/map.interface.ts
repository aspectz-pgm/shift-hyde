import type { LatLng, MapProviderName, PoiResult, RouteData, Waypoint } from '@exomap/shared';

export interface RouteRequest {
  origin: LatLng;
  destination: LatLng;
  destinationName: string;
  waypoints?: Waypoint[];
  avoidTolls?: boolean;
  avoidTraffic?: boolean;
}

export interface SearchAlongRouteRequest {
  query: string;
  origin: LatLng;
  destination: LatLng;
  routeCoordinates: LatLng[];
  maxDetourMins: number;
}

export interface IMapProvider {
  readonly name: MapProviderName;
  computeRoute(req: RouteRequest): Promise<RouteData>;
  computeAlternativeRoutes(req: RouteRequest): Promise<RouteData[]>;
  searchPlacesAlongRoute(req: SearchAlongRouteRequest): Promise<PoiResult[]>;
  getPlaceDetails(placeId: string): Promise<Waypoint | null>;
}
