import { GoogleGenAI } from '@google/genai';
import type { IRealtimeVoiceAdapter, RealtimeVoiceCallbacks } from './voice.interface';

interface LiveSessionEntry {
  interactionId: string;
  closed: boolean;
  callbacks: RealtimeVoiceCallbacks;
}

export class RealtimeVoiceAdapter implements IRealtimeVoiceAdapter {
  private readonly client: GoogleGenAI | null;
  private readonly sessions = new Map<string, LiveSessionEntry>();

  constructor(
    readonly model: string,
    private readonly apiKey?: string
  ) {
    this.client = apiKey && apiKey.trim().length > 0
      ? new GoogleGenAI({ apiKey, apiVersion: 'v1beta' })
      : null;
  }

  async openSession(tripId: string, systemInstruction: string, callbacks: RealtimeVoiceCallbacks): Promise<string> {
    await this.close(tripId);

    if (!this.client) {
      const mockId = `live_mock_${tripId}_${Date.now()}`;
      this.sessions.set(tripId, { interactionId: mockId, closed: false, callbacks });
      return mockId;
    }

    const interaction = await this.client.interactions.create({
      model: this.model,
      store: false,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: 'low',
        speech_config: [{ voice: 'Fola', language: 'th-TH' }]
      },
      api_version: 'v1beta'
    });

    const entry: LiveSessionEntry = {
      interactionId: interaction.id,
      closed: false,
      callbacks
    };
    this.sessions.set(tripId, entry);
    return interaction.id;
  }

  async sendAudio(tripId: string, pcm16kChunk: Uint8Array): Promise<void> {
    const entry = this.sessions.get(tripId);
    if (!entry || entry.closed || pcm16kChunk.byteLength === 0) return;
    // Live WS forwarding attaches here when a real-time socket session is bound in production.
  }

  async interrupt(tripId: string): Promise<void> {
    const entry = this.sessions.get(tripId);
    if (!entry || entry.closed) return;
    entry.callbacks.onInterrupted();
  }

  async close(tripId: string): Promise<void> {
    const entry = this.sessions.get(tripId);
    if (!entry) return;
    entry.closed = true;
    this.sessions.delete(tripId);
  }
}
