import { describe, expect, test } from 'bun:test';
import { createExoMapApp } from '../src/app';
import { splitIntoSpeakableSentences } from '../src/services/voice-pipeline.service';

describe('Voice Pipeline & Live Bun WebSocket Gateway', () => {
  test('splits Thai and English responses into speakable sentence chunks', () => {
    const parts = splitIntoSpeakableSentences('ข้างหน้ารถติดเพิ่มประมาณ 12 นาทีครับ แนะนำเปลี่ยนไปทางลัดเลียบด่วนครับ');
    expect(parts.length).toBe(2);
    expect(parts[0]).toContain('12 นาทีครับ');
  });

  test('handles HTTP REST and WSS Dual-Path + Barge-in end-to-end', async () => {
    const { app, websocket } = createExoMapApp();
    const server = Bun.serve({ port: 0, fetch: app.fetch, websocket });
    const baseUrl = `http://127.0.0.1:${server.port}`;
    const wsUrl = `ws://127.0.0.1:${server.port}/ws/nav`;

    try {
      const healthRes = await fetch(`${baseUrl}/api/health`);
      expect(healthRes.status).toBe(200);
      const health = (await healthRes.json()) as { status: string; service: string };
      expect(health.status).toBe('ok');
      expect(health.service).toBe('exomap-api');

      const tripRes = await fetch(`${baseUrl}/api/v1/trips`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tripId: 'ws_test_trip',
          origin: { lat: 13.7651, lng: 100.6432 },
          destination: { lat: 13.8035, lng: 100.6148 },
          destinationName: 'เซ็นทรัลอีสต์วิลล์'
        })
      });
      expect(tripRes.status).toBe(201);

      const receivedEvents: Array<Record<string, unknown>> = [];
      let binaryCount = 0;

      await new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(wsUrl);
        ws.binaryType = 'arraybuffer';
        const timeout = setTimeout(() => {
          ws.close();
          reject(new Error('WebSocket integration test timed out'));
        }, 5000);

        let sentTurn = false;
        ws.onopen = () => {
          ws.send(JSON.stringify({ type: 'ping', ts: 123 }));
          ws.send(JSON.stringify({ type: 'session_init', trip_id: 'ws_test_trip' }));
        };

        ws.onmessage = (evt) => {
          if (evt.data instanceof ArrayBuffer) {
            binaryCount += 1;
            return;
          }
          if (typeof evt.data === 'string') {
            const parsed = JSON.parse(evt.data) as Record<string, unknown>;
            receivedEvents.push(parsed);
            if (parsed.type === 'session_ready' && !sentTurn) {
              sentTurn = true;
              ws.send(JSON.stringify({
                type: 'gps_tick',
                trip_id: 'ws_test_trip',
                lat: 13.7660,
                lng: 100.6425,
                speed: 55,
                heading: 340,
                accuracy: 4,
                ts: Date.now()
              }));
              ws.send(JSON.stringify({ type: 'voice_start', trip_id: 'ws_test_trip', turn_id: 't1' }));
              ws.send(new Uint8Array([0, 1, 2, 3, 4]));
              ws.send(JSON.stringify({
                type: 'voice_end',
                trip_id: 'ws_test_trip',
                turn_id: 't1',
                transcript_override: 'หาร้านกาแฟระหว่างทางหน่อย'
              }));
            }
            if (parsed.type === 'ai_audio_meta' && parsed.is_final === true) {
              clearTimeout(timeout);
              ws.close();
              resolve();
            }
          }
        };

        ws.onerror = (err) => {
          clearTimeout(timeout);
          reject(err);
        };
      });

      const types = receivedEvents.map((e) => e.type);
      expect(types).toContain('pong');
      expect(types).toContain('session_ready');
      expect(types).toContain('route_updated');
      expect(types).toContain('ai_action_card');
      expect(types).toContain('ai_audio_meta');
      expect(binaryCount).toBeGreaterThanOrEqual(1);
    } finally {
      server.stop(true);
    }
  });
});
