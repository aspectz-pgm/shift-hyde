import { bigint, bigserial, boolean, doublePrecision, index, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  email: text('email').notNull().unique(),
  display_name: text('display_name').notNull(),
  preferred_language: text('preferred_language').notNull().default('th'),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export const savedPlaces = pgTable('saved_places', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  user_id: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  label: text('label').notNull(),
  place_id: text('place_id').notNull(),
  name: text('name').notNull(),
  address: text('address').notNull().default(''),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('idx_saved_places_user_id').on(table.user_id)
]);

export const trips = pgTable('trips', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  trip_uuid: text('trip_uuid').notNull().unique(),
  user_id: bigint('user_id', { mode: 'number' }).references(() => users.id, { onDelete: 'set null' }),
  status: text('status').notNull().default('navigating'),
  origin_lat: doublePrecision('origin_lat').notNull(),
  origin_lng: doublePrecision('origin_lng').notNull(),
  destination_name: text('destination_name').notNull(),
  destination_lat: doublePrecision('destination_lat').notNull(),
  destination_lng: doublePrecision('destination_lng').notNull(),
  total_distance_meters: integer('total_distance_meters').notNull().default(0),
  total_duration_seconds: integer('total_duration_seconds').notNull().default(0),
  route_snapshot: jsonb('route_snapshot'),
  started_at: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  ended_at: timestamp('ended_at', { withTimezone: true }),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('idx_trips_user_id').on(table.user_id),
  index('idx_trips_status').on(table.status)
]);

export const aiPreferences = pgTable('ai_preferences', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  user_id: bigint('user_id', { mode: 'number' }).notNull().unique().references(() => users.id, { onDelete: 'cascade' }),
  voice_name: text('voice_name').notNull().default('Fola'),
  avoid_tolls: boolean('avoid_tolls').notNull().default(false),
  avoid_highways: boolean('avoid_highways').notNull().default(false),
  proactive_detour_alerts: boolean('proactive_detour_alerts').notNull().default(true),
  max_detour_mins: integer('max_detour_mins').notNull().default(10),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export const hazardReports = pgTable('hazard_reports', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  user_id: bigint('user_id', { mode: 'number' }).references(() => users.id, { onDelete: 'set null' }),
  hazard_type: text('hazard_type').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  heading: doublePrecision('heading').notNull().default(0),
  confidence_score: integer('confidence_score').notNull().default(1),
  is_active: boolean('is_active').notNull().default(true),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('idx_hazard_reports_active_geo').on(table.is_active, table.lat, table.lng)
]);
