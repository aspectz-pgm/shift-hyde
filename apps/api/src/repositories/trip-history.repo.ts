import type { HazardType, TripState } from '@exomap/shared';
import { desc, eq } from 'drizzle-orm';
import { getDbRo, getDbRw } from '../db/client';
import { hazardReports, trips } from '../db/schema';

export interface PersistedTripRecord {
  tripUuid: string;
  status: string;
  originLat: number;
  originLng: number;
  destinationName: string;
  destinationLat: number;
  destinationLng: number;
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  startedAt: string;
  endedAt: string | null;
}

export interface HazardReportRecord {
  id: number;
  tripId: string;
  hazardType: HazardType;
  lat: number;
  lng: number;
  heading: number;
  createdAt: string;
}

export class TripHistoryRepository {
  private readonly memoryTrips = new Map<string, PersistedTripRecord>();
  private readonly memoryHazards: HazardReportRecord[] = [];
  private hazardSeq = 1;

  async upsertTrip(state: TripState): Promise<void> {
    const record: PersistedTripRecord = {
      tripUuid: state.tripId,
      status: state.status,
      originLat: state.origin.lat,
      originLng: state.origin.lng,
      destinationName: state.destinationName,
      destinationLat: state.destination.lat,
      destinationLng: state.destination.lng,
      totalDistanceMeters: Math.round(state.route?.totalDistanceMeters ?? 0),
      totalDurationSeconds: Math.round(state.route?.totalDurationSeconds ?? 0),
      startedAt: new Date(state.route?.computedAt ?? state.updatedAt).toISOString(),
      endedAt: state.status === 'arrived' || state.status === 'cancelled' ? new Date(state.updatedAt).toISOString() : null
    };
    this.memoryTrips.set(state.tripId, record);

    const db = getDbRw();
    if (!db) return;
    try {
      await db.insert(trips).values({
        trip_uuid: record.tripUuid,
        status: record.status,
        origin_lat: record.originLat,
        origin_lng: record.originLng,
        destination_name: record.destinationName,
        destination_lat: record.destinationLat,
        destination_lng: record.destinationLng,
        total_distance_meters: record.totalDistanceMeters,
        total_duration_seconds: record.totalDurationSeconds,
        route_snapshot: state.route ?? null,
        ended_at: record.endedAt ? new Date(record.endedAt) : null,
        updated_at: new Date()
      }).onConflictDoUpdate({
        target: trips.trip_uuid,
        set: {
          status: record.status,
          total_distance_meters: record.totalDistanceMeters,
          total_duration_seconds: record.totalDurationSeconds,
          route_snapshot: state.route ?? null,
          ended_at: record.endedAt ? new Date(record.endedAt) : null,
          updated_at: new Date()
        }
      });
    } catch {
      // Fallback already saved in memory during local dev without Postgres running.
    }
  }

  async listRecentTrips(limit = 20): Promise<PersistedTripRecord[]> {
    const db = getDbRo();
    if (db) {
      try {
        const rows = await db.select().from(trips).orderBy(desc(trips.created_at)).limit(limit);
        return rows.map((row) => ({
          tripUuid: row.trip_uuid,
          status: row.status,
          originLat: row.origin_lat,
          originLng: row.origin_lng,
          destinationName: row.destination_name,
          destinationLat: row.destination_lat,
          destinationLng: row.destination_lng,
          totalDistanceMeters: row.total_distance_meters,
          totalDurationSeconds: row.total_duration_seconds,
          startedAt: row.started_at.toISOString(),
          endedAt: row.ended_at ? row.ended_at.toISOString() : null
        }));
      } catch {
        // Fallback to in-memory list.
      }
    }
    return Array.from(this.memoryTrips.values()).slice(-limit).reverse();
  }

  async getByTripUuid(tripUuid: string): Promise<PersistedTripRecord | null> {
    const db = getDbRo();
    if (db) {
      try {
        const [row] = await db.select().from(trips).where(eq(trips.trip_uuid, tripUuid)).limit(1);
        if (row) {
          return {
            tripUuid: row.trip_uuid,
            status: row.status,
            originLat: row.origin_lat,
            originLng: row.origin_lng,
            destinationName: row.destination_name,
            destinationLat: row.destination_lat,
            destinationLng: row.destination_lng,
            totalDistanceMeters: row.total_distance_meters,
            totalDurationSeconds: row.total_duration_seconds,
            startedAt: row.started_at.toISOString(),
            endedAt: row.ended_at ? row.ended_at.toISOString() : null
          };
        }
      } catch {
        // Fallback to in-memory map.
      }
    }
    return this.memoryTrips.get(tripUuid) ?? null;
  }

  async createHazardReport(tripId: string, hazardType: HazardType, lat: number, lng: number, heading = 0): Promise<HazardReportRecord> {
    const fallback: HazardReportRecord = {
      id: this.hazardSeq++,
      tripId,
      hazardType,
      lat,
      lng,
      heading,
      createdAt: new Date().toISOString()
    };
    this.memoryHazards.push(fallback);

    const db = getDbRw();
    if (!db) return fallback;
    try {
      const [inserted] = await db.insert(hazardReports).values({
        hazard_type: hazardType,
        lat,
        lng,
        heading
      }).returning();
      if (inserted) {
        return {
          id: inserted.id,
          tripId,
          hazardType,
          lat: inserted.lat,
          lng: inserted.lng,
          heading: inserted.heading,
          createdAt: inserted.created_at.toISOString()
        };
      }
    } catch {
      // Fallback already persisted in memory.
    }
    return fallback;
  }
}
