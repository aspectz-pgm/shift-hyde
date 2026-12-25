import type { CopilotState, ServerWsEvent } from '@exomap/shared';
import type { WSContext } from 'hono/ws';

export interface ActiveNavSession {
  connectionId: string;
  tripId: string;
  ws: WSContext;
  copilotState: CopilotState;
  activeTurnId: string | null;
  activeTurnAbort: AbortController | null;
  audioChunks: Uint8Array[];
  audioMimeType: string;
  lastHeartbeatAt: number;
}

export class SessionManager {
  private readonly byConnection = new Map<string, ActiveNavSession>();
  private readonly byTrip = new Map<string, ActiveNavSession>();

  register(connectionId: string, tripId: string, ws: WSContext): ActiveNavSession {
    const session: ActiveNavSession = {
      connectionId,
      tripId,
      ws,
      copilotState: 'idle',
      activeTurnId: null,
      activeTurnAbort: null,
      audioChunks: [],
      audioMimeType: 'audio/wav',
      lastHeartbeatAt: Date.now()
    };
    this.byConnection.set(connectionId, session);
    this.byTrip.set(tripId, session);
    return session;
  }

  rebindTrip(connectionId: string, tripId: string): ActiveNavSession | null {
    const session = this.byConnection.get(connectionId);
    if (!session) return null;
    if (session.tripId !== tripId) {
      this.byTrip.delete(session.tripId);
      session.tripId = tripId;
      this.byTrip.set(tripId, session);
    }
    session.lastHeartbeatAt = Date.now();
    return session;
  }

  unregister(connectionId: string): void {
    const session = this.byConnection.get(connectionId);
    if (!session) return;
    session.activeTurnAbort?.abort();
    this.byConnection.delete(connectionId);
    if (this.byTrip.get(session.tripId)?.connectionId === connectionId) {
      this.byTrip.delete(session.tripId);
    }
  }

  getByConnection(connectionId: string): ActiveNavSession | undefined {
    return this.byConnection.get(connectionId);
  }

  getByTrip(tripId: string): ActiveNavSession | undefined {
    return this.byTrip.get(tripId);
  }

  beginVoiceTurn(session: ActiveNavSession, turnId: string, mimeType = 'audio/wav'): AbortController {
    if (session.activeTurnAbort) {
      this.triggerBargeIn(session.tripId, 'barge_in');
    }
    const controller = new AbortController();
    session.activeTurnId = turnId;
    session.activeTurnAbort = controller;
    session.audioChunks = [];
    session.audioMimeType = mimeType;
    session.copilotState = 'listening';
    this.sendJson(session.ws, {
      type: 'copilot_state',
      trip_id: session.tripId,
      state: 'listening',
      turn_id: turnId
    });
    return controller;
  }

  appendAudioChunk(connectionId: string, chunk: Uint8Array): void {
    const session = this.byConnection.get(connectionId);
    if (!session || session.copilotState !== 'listening') return;
    session.audioChunks.push(chunk);
  }

  triggerBargeIn(tripId: string, reason: 'barge_in' | 'urgent_nav'): boolean {
    const session = this.byTrip.get(tripId);
    if (!session) return false;
    const hadActive = session.activeTurnAbort !== null || session.copilotState === 'speaking' || session.copilotState === 'thinking';
    const turnId = session.activeTurnId ?? undefined;
    session.activeTurnAbort?.abort();
    session.activeTurnAbort = null;
    session.activeTurnId = null;
    session.audioChunks = [];
    session.copilotState = 'idle';

    if (hadActive || reason === 'urgent_nav') {
      this.sendJson(session.ws, { type: 'audio_interrupt', trip_id: tripId, reason, turn_id: turnId });
      this.sendJson(session.ws, { type: 'copilot_state', trip_id: tripId, state: 'idle' });
      return true;
    }
    return false;
  }

  sendJson(ws: WSContext, event: ServerWsEvent): void {
    try {
      ws.send(JSON.stringify(event));
    } catch {
      // Connection closed before send completed.
    }
  }

  sendBinary(ws: WSContext, chunk: Uint8Array): void {
    try {
      const copy = new Uint8Array(chunk.byteLength);
      copy.set(chunk);
      ws.send(copy);
    } catch {
      // Connection closed before binary send completed.
    }
  }

  cleanupStaleSessions(maxIdleMs = 120_000): number {
    const now = Date.now();
    let removed = 0;
    for (const [connId, session] of this.byConnection.entries()) {
      if (now - session.lastHeartbeatAt > maxIdleMs) {
        this.unregister(connId);
        removed += 1;
      }
    }
    return removed;
  }
}
