import { z } from 'zod';
import { AiActionCardPayloadSchema, CopilotStateSchema } from './copilot.schema';
import { LatLngSchema, ManeuverTypeSchema, RouteStepSchema, TripStateSchema, WaypointSchema } from './trip.schema';

export const ClientSessionInitEventSchema = z.object({
  type: z.literal('session_init'),
  trip_id: z.string().min(1),
  user_id: z.string().min(1).optional(),
  destination_name: z.string().min(1).optional(),
  origin: LatLngSchema.optional(),
  destination: LatLngSchema.optional()
});

export const ClientGpsTickEventSchema = z.object({
  type: z.literal('gps_tick'),
  trip_id: z.string().min(1),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  speed: z.number().finite().min(0),
  heading: z.number().finite().min(0).max(360),
  accuracy: z.number().finite().min(0),
  ts: z.number().int()
});

export const ClientVoiceStartEventSchema = z.object({
  type: z.literal('voice_start'),
  trip_id: z.string().min(1),
  turn_id: z.string().min(1),
  mime_type: z.string().optional(),
  sample_rate: z.number().int().positive().optional()
});

export const ClientVoiceEndEventSchema = z.object({
  type: z.literal('voice_end'),
  trip_id: z.string().min(1),
  turn_id: z.string().min(1),
  transcript_override: z.string().optional()
});

export const ClientBargeInEventSchema = z.object({
  type: z.literal('barge_in'),
  trip_id: z.string().min(1),
  reason: z.enum(['user_tap', 'user_speech']).optional()
});

export const ClientActionCardResponseEventSchema = z.object({
  type: z.literal('action_card_response'),
  trip_id: z.string().min(1),
  action_id: z.string().min(1),
  accepted: z.boolean()
});

export const ClientPingEventSchema = z.object({
  type: z.literal('ping'),
  ts: z.number().int()
});

export const ClientWsEventSchema = z.discriminatedUnion('type', [
  ClientSessionInitEventSchema,
  ClientGpsTickEventSchema,
  ClientVoiceStartEventSchema,
  ClientVoiceEndEventSchema,
  ClientBargeInEventSchema,
  ClientActionCardResponseEventSchema,
  ClientPingEventSchema
]);
export type ClientWsEvent = z.infer<typeof ClientWsEventSchema>;

export const ServerSessionReadyEventSchema = z.object({
  type: z.literal('session_ready'),
  trip_id: z.string().min(1),
  resumed: z.boolean(),
  state: TripStateSchema.nullable()
});

export const ServerNavAlertEventSchema = z.object({
  type: z.literal('nav_alert'),
  trip_id: z.string().min(1),
  maneuver: ManeuverTypeSchema,
  distance_m: z.number().min(0),
  text: z.string(),
  road_name: z.string(),
  priority: z.enum(['normal', 'urgent']),
  step_index: z.number().int().min(0),
  ts: z.number().int()
});

export const RouteUpdateReasonSchema = z.enum([
  'initial',
  'off_route',
  'traffic_refresh',
  'waypoint_added',
  'user_switch'
]);
export type RouteUpdateReason = z.infer<typeof RouteUpdateReasonSchema>;

export const ServerRouteUpdatedEventSchema = z.object({
  type: z.literal('route_updated'),
  trip_id: z.string().min(1),
  reason: RouteUpdateReasonSchema,
  polyline: z.string(),
  coordinates: z.array(LatLngSchema),
  steps: z.array(RouteStepSchema),
  eta_mins: z.number().min(0),
  distance_km: z.number().min(0),
  traffic_delay_mins: z.number().min(0),
  waypoints: z.array(WaypointSchema)
});

export const ServerCopilotStateEventSchema = z.object({
  type: z.literal('copilot_state'),
  trip_id: z.string().min(1),
  state: CopilotStateSchema,
  turn_id: z.string().optional()
});

export const ServerAiAudioMetaEventSchema = z.object({
  type: z.literal('ai_audio_meta'),
  trip_id: z.string().min(1),
  turn_id: z.string().min(1),
  seq: z.number().int().min(0),
  subtitle_chunk: z.string(),
  is_final: z.boolean(),
  mime_type: z.string(),
  audio_base64: z.string().optional()
});

export const ServerAiActionCardEventSchema = z.object({
  type: z.literal('ai_action_card'),
  trip_id: z.string().min(1),
  card: AiActionCardPayloadSchema
});

export const ServerAudioInterruptEventSchema = z.object({
  type: z.literal('audio_interrupt'),
  trip_id: z.string().min(1),
  reason: z.enum(['barge_in', 'urgent_nav']),
  turn_id: z.string().optional()
});

export const ServerErrorEventSchema = z.object({
  type: z.literal('error'),
  code: z.string(),
  message: z.string()
});

export const ServerPongEventSchema = z.object({
  type: z.literal('pong'),
  ts: z.number().int(),
  server_ts: z.number().int()
});

export const ServerWsEventSchema = z.discriminatedUnion('type', [
  ServerSessionReadyEventSchema,
  ServerNavAlertEventSchema,
  ServerRouteUpdatedEventSchema,
  ServerCopilotStateEventSchema,
  ServerAiAudioMetaEventSchema,
  ServerAiActionCardEventSchema,
  ServerAudioInterruptEventSchema,
  ServerErrorEventSchema,
  ServerPongEventSchema
]);
export type ServerWsEvent = z.infer<typeof ServerWsEventSchema>;
