import { z } from 'zod';

export const CopilotStateSchema = z.enum(['idle', 'listening', 'thinking', 'speaking']);
export type CopilotState = z.infer<typeof CopilotStateSchema>;

export const SearchPlacesAlongRouteArgsSchema = z.object({
  query: z.string().min(1),
  max_detour_mins: z.number().min(1).max(30).default(10)
});
export type SearchPlacesAlongRouteArgs = z.infer<typeof SearchPlacesAlongRouteArgsSchema>;

export const RequestAlternativeRouteArgsSchema = z.object({
  avoid_tolls: z.boolean().default(false),
  avoid_traffic: z.boolean().default(true)
});
export type RequestAlternativeRouteArgs = z.infer<typeof RequestAlternativeRouteArgsSchema>;

export const AddWaypointArgsSchema = z.object({
  place_id: z.string().min(1),
  place_name: z.string().optional(),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional()
});
export type AddWaypointArgs = z.infer<typeof AddWaypointArgsSchema>;

export const CopilotToolNameSchema = z.enum([
  'search_places_along_route',
  'request_alternative_route',
  'add_waypoint'
]);
export type CopilotToolName = z.infer<typeof CopilotToolNameSchema>;

export const AiActionCardPayloadSchema = z.object({
  action_id: z.string().min(1),
  action_type: z.enum(['add_waypoint', 'switch_route', 'confirm_poi']),
  title: z.string().min(1),
  subtitle: z.string(),
  primary_label: z.string().min(1),
  secondary_label: z.string().min(1),
  detour_mins: z.number(),
  auto_dismiss_secs: z.number().int().min(1).max(30).default(8),
  payload: z.record(z.string(), z.unknown())
});
export type AiActionCardPayload = z.infer<typeof AiActionCardPayloadSchema>;

export const DomainIntentSchema = z.enum([
  'navigation',
  'traffic',
  'poi',
  'route_change',
  'hazard_report',
  'out_of_domain'
]);
export type DomainIntent = z.infer<typeof DomainIntentSchema>;

export const DomainGuardrailResultSchema = z.object({
  allowed: z.boolean(),
  intent: DomainIntentSchema,
  refusal_text: z.string().optional()
});
export type DomainGuardrailResult = z.infer<typeof DomainGuardrailResultSchema>;

export const OUT_OF_DOMAIN_REFUSAL_TH = 'ขออภัยครับ ผมสามารถช่วยได้เฉพาะเรื่องการนำทาง เส้นทาง สภาพจราจร และสถานที่ระหว่างทางเท่านั้นครับ';
