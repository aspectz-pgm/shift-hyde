import {
  ServerWsEventSchema,
  type ClientWsEvent,
  type LatLng,
  type ServerWsEvent
} from '@exomap/shared';
import { API_CONFIG } from '../constants/theme';

export type WsEventListener = (event: ServerWsEvent) => void;
export type WsBinaryListener = (chunk: Uint8Array) => void;
export type WsStatusListener = (status: 'disconnected' | 'connecting' | 'connected') => void;

export class NavSocketClient {
  private socket: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectAttempts = 0;
  private shouldReconnect = false;
  private activeTripId: string | null = null;
  private readonly eventListeners = new Set<WsEventListener>();
  private readonly binaryListeners = new Set<WsBinaryListener>();
  private readonly statusListeners = new Set<WsStatusListener>();

  constructor(private readonly url: string = API_CONFIG.wsBaseUrl) {}

  onEvent(listener: WsEventListener): () => void {
    this.eventListeners.add(listener);
    return () => { this.eventListeners.delete(listener); };
  }

  onBinary(listener: WsBinaryListener): () => void {
    this.binaryListeners.add(listener);
    return () => { this.binaryListeners.delete(listener); };
  }

  onStatus(listener: WsStatusListener): () => void {
    this.statusListeners.add(listener);
    return () => { this.statusListeners.delete(listener); };
  }

  private emitStatus(status: 'disconnected' | 'connecting' | 'connected'): void {
    for (const listener of this.statusListeners) listener(status);
  }

  connect(tripId: string, init?: { origin?: LatLng; destination?: LatLng; destinationName?: string }): void {
    this.activeTripId = tripId;
    this.shouldReconnect = true;
    this.clearTimers();
    this.emitStatus('connecting');

    try {
      const ws = new WebSocket(this.url);
      ws.binaryType = 'arraybuffer';
      this.socket = ws;

      ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.emitStatus('connected');
        this.send({
          type: 'session_init',
          trip_id: tripId,
          origin: init?.origin,
          destination: init?.destination,
          destination_name: init?.destinationName
        });
        this.heartbeatTimer = setInterval(() => {
          this.send({ type: 'ping', ts: Date.now() });
        }, 25_000);
      };

      ws.onmessage = (evt) => {
        if (evt.data instanceof ArrayBuffer) {
          const bytes = new Uint8Array(evt.data);
          for (const listener of this.binaryListeners) listener(bytes);
          return;
        }
        if (typeof evt.data !== 'string') return;
        try {
          const json: unknown = JSON.parse(evt.data);
          const parsed = ServerWsEventSchema.safeParse(json);
          if (parsed.success) {
            for (const listener of this.eventListeners) listener(parsed.data);
          }
        } catch {
          // Ignore malformed frame.
        }
      };

      ws.onclose = () => {
        this.clearHeartbeat();
        this.socket = null;
        this.emitStatus('disconnected');
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        // Error precedes onclose where reconnect is scheduled.
      };
    } catch {
      this.emitStatus('disconnected');
      this.scheduleReconnect();
    }
  }

  disconnect(): void {
    this.shouldReconnect = false;
    this.clearTimers();
    this.socket?.close();
    this.socket = null;
    this.emitStatus('disconnected');
  }

  private scheduleReconnect(): void {
    if (!this.shouldReconnect || !this.activeTripId) return;
    const delayMs = Math.min(15_000, 1000 * Math.pow(2, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    const tripId = this.activeTripId;
    this.reconnectTimer = setTimeout(() => {
      if (this.shouldReconnect) this.connect(tripId);
    }, delayMs);
  }

  private clearHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  send(event: ClientWsEvent): boolean {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify(event));
    return true;
  }

  sendAudioChunk(chunk: Uint8Array): boolean {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return false;
    this.socket.send(chunk);
    return true;
  }

  sendGpsTick(tripId: string, loc: LatLng, speedKmh: number, heading: number, accuracy = 5): boolean {
    return this.send({
      type: 'gps_tick',
      trip_id: tripId,
      lat: loc.lat,
      lng: loc.lng,
      speed: speedKmh,
      heading,
      accuracy,
      ts: Date.now()
    });
  }

  sendVoiceStart(tripId: string, turnId: string): boolean {
    return this.send({ type: 'voice_start', trip_id: tripId, turn_id: turnId, mime_type: 'audio/wav', sample_rate: 16000 });
  }

  sendVoiceEnd(tripId: string, turnId: string, transcriptOverride?: string): boolean {
    return this.send({ type: 'voice_end', trip_id: tripId, turn_id: turnId, transcript_override: transcriptOverride });
  }

  sendBargeIn(tripId: string, reason: 'user_tap' | 'user_speech' = 'user_tap'): boolean {
    return this.send({ type: 'barge_in', trip_id: tripId, reason });
  }

  sendActionCardResponse(tripId: string, actionId: string, accepted: boolean): boolean {
    return this.send({ type: 'action_card_response', trip_id: tripId, action_id: actionId, accepted });
  }
}

export const navSocketClient = new NavSocketClient();
