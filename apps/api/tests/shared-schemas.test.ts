import { describe, expect, test } from 'bun:test';
import {
  AiActionCardPayloadSchema,
  ClientWsEventSchema,
  CompactContextSnapshotSchema,
  OUT_OF_DOMAIN_REFUSAL_TH,
  ServerWsEventSchema
} from '@exomap/shared';

describe('@exomap/shared schemas', () => {
  test('validates ClientWsEventSchema gps_tick and voice events', () => {
    const gps = ClientWsEventSchema.safeParse({
      type: 'gps_tick',
      trip_id: 'trip_1',
      lat: 13.7651,
      lng: 100.6432,
      speed: 55,
      heading: 180,
      accuracy: 4,
      ts: Date.now()
    });
    expect(gps.success).toBe(true);

    const invalid = ClientWsEventSchema.safeParse({
      type: 'gps_tick',
      trip_id: 'trip_1',
      lat: 120,
      lng: 100.6432,
      speed: 55,
      heading: 180,
      accuracy: 4,
      ts: Date.now()
    });
    expect(invalid.success).toBe(false);

    const voiceStart = ClientWsEventSchema.safeParse({
      type: 'voice_start',
      trip_id: 'trip_1',
      turn_id: 'turn_1',
      mime_type: 'audio/wav',
      sample_rate: 16000
    });
    expect(voiceStart.success).toBe(true);
  });

  test('validates ServerWsEventSchema nav_alert and audio_interrupt', () => {
    const alert = ServerWsEventSchema.safeParse({
      type: 'nav_alert',
      trip_id: 'trip_1',
      maneuver: 'turn_left',
      distance_m: 200,
      text: 'อีก 200 เมตร เลี้ยวซ้ายเข้า ลาดพร้าว 101',
      road_name: 'ลาดพร้าว 101',
      priority: 'normal',
      step_index: 0,
      ts: Date.now()
    });
    expect(alert.success).toBe(true);

    const interrupt = ServerWsEventSchema.safeParse({
      type: 'audio_interrupt',
      trip_id: 'trip_1',
      reason: 'barge_in'
    });
    expect(interrupt.success).toBe(true);
  });

  test('validates CompactContextSnapshotSchema and AiActionCardPayloadSchema', () => {
    const snap = CompactContextSnapshotSchema.safeParse({
      loc: [13.7651, 100.6432],
      speed_kmh: 42,
      next_turn: 'เลี้ยวซ้ายเข้าลาดพร้าว 101 ในอีก 350 เมตร',
      eta_mins: 24,
      traffic_delay_mins: 8,
      destination: 'เซ็นทรัลอีสต์วิลล์'
    });
    expect(snap.success).toBe(true);

    const card = AiActionCardPayloadSchema.safeParse({
      action_id: 'act_1',
      action_type: 'add_waypoint',
      title: 'Café Amazon',
      subtitle: 'อ้อม 4 นาที',
      primary_label: '+ แวะเลย',
      secondary_label: 'ข้าม',
      detour_mins: 4,
      payload: { place_id: 'poi_1' }
    });
    expect(card.success).toBe(true);
    expect(OUT_OF_DOMAIN_REFUSAL_TH.length).toBeGreaterThan(10);
  });
});
