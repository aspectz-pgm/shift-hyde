import { z } from 'zod';

export const LatLngSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180)
});
export type LatLng = z.infer<typeof LatLngSchema>;

export const ManeuverTypeSchema = z.enum([
  'turn_left',
  'turn_right',
  'slight_left',
  'slight_right',
  'sharp_left',
  'sharp_right',
  'uturn',
  'straight',
  'merge',
  'ramp_left',
  'ramp_right',
  'roundabout',
  'arrive',
  'depart'
]);
export type ManeuverType = z.infer<typeof ManeuverTypeSchema>;

export const RouteStepSchema = z.object({
  index: z.number().int().min(0),
  instruction: z.string(),
  roadName: z.string(),
  maneuver: ManeuverTypeSchema,
  distanceMeters: z.number().min(0),
  durationSeconds: z.number().min(0),
  startLocation: LatLngSchema,
  endLocation: LatLngSchema
});
export type RouteStep = z.infer<typeof RouteStepSchema>;

export const WaypointSchema = z.object({
  placeId: z.string().min(1),
  name: z.string().min(1),
  address: z.string().optional(),
  location: LatLngSchema,
  detourMins: z.number().min(0).optional()
});
export type Waypoint = z.infer<typeof WaypointSchema>;

export const TrafficSeveritySchema = z.enum(['free', 'moderate', 'heavy', 'jam']);
export type TrafficSeverity = z.infer<typeof TrafficSeveritySchema>;

export const TrafficSegmentSchema = z.object({
  startPointIndex: z.number().int().min(0),
  endPointIndex: z.number().int().min(0),
  severity: TrafficSeveritySchema,
  delaySeconds: z.number().min(0)
});
export type TrafficSegment = z.infer<typeof TrafficSegmentSchema>;

export const PoiResultSchema = z.object({
  placeId: z.string().min(1),
  name: z.string().min(1),
  category: z.string(),
  address: z.string(),
  location: LatLngSchema,
  distanceMeters: z.number().min(0),
  detourMins: z.number().min(0),
  rating: z.number().min(0).max(5).optional(),
  openNow: z.boolean().optional()
});
export type PoiResult = z.infer<typeof PoiResultSchema>;

export const MapProviderNameSchema = z.enum(['google', 'mapbox', 'osrm', 'mock']);
export type MapProviderName = z.infer<typeof MapProviderNameSchema>;

export const RouteDataSchema = z.object({
  routeId: z.string().min(1),
  provider: MapProviderNameSchema,
  encodedPolyline: z.string(),
  coordinates: z.array(LatLngSchema),
  totalDistanceMeters: z.number().min(0),
  totalDurationSeconds: z.number().min(0),
  trafficDelaySeconds: z.number().min(0),
  steps: z.array(RouteStepSchema),
  trafficSegments: z.array(TrafficSegmentSchema),
  waypoints: z.array(WaypointSchema),
  summary: z.string(),
  computedAt: z.number().int()
});
export type RouteData = z.infer<typeof RouteDataSchema>;

export const TripStatusSchema = z.enum(['idle', 'navigating', 'rerouting', 'arrived', 'cancelled']);
export type TripStatus = z.infer<typeof TripStatusSchema>;

export const TripStateSchema = z.object({
  tripId: z.string().min(1),
  userId: z.string().min(1),
  status: TripStatusSchema,
  origin: LatLngSchema,
  destinationName: z.string().min(1),
  destination: LatLngSchema,
  currentLocation: LatLngSchema.nullable(),
  speedKmh: z.number().min(0),
  heading: z.number().min(0).max(360),
  accuracyMeters: z.number().min(0),
  currentStepIndex: z.number().int().min(0),
  announcedThresholds: z.record(z.string(), z.array(z.number().int())),
  offRouteSinceTs: z.number().int().nullable(),
  route: RouteDataSchema.nullable(),
  lastRerouteAt: z.number().int(),
  lastTrafficCheckAt: z.number().int(),
  updatedAt: z.number().int()
});
export type TripState = z.infer<typeof TripStateSchema>;

export const CompactContextSnapshotSchema = z.object({
  loc: z.tuple([z.number(), z.number()]),
  speed_kmh: z.number().min(0),
  next_turn: z.string(),
  eta_mins: z.number().min(0),
  traffic_delay_mins: z.number().min(0),
  destination: z.string()
});
export type CompactContextSnapshot = z.infer<typeof CompactContextSnapshotSchema>;

export const HazardTypeSchema = z.enum(['speed_camera', 'accident', 'police_checkpoint', 'roadwork']);
export type HazardType = z.infer<typeof HazardTypeSchema>;
