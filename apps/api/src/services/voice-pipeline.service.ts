import type { ServerWsEvent, TripState } from '@exomap/shared';
import type { ISttAdapter, ITtsAdapter } from '../adapters/voice/voice.interface';
import type { AiCopilotService } from './ai-copilot.service';

export interface VoicePipelineEmitter {
  sendJson(event: ServerWsEvent): void;
  sendBinary(chunk: Uint8Array): void;
}

export function splitIntoSpeakableSentences(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const rawParts = trimmed
    .split(/(?<=[.!?。\n])|(?<=ครับ)|(?<=ค่ะ)/u)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  const merged: string[] = [];
  let buffer = '';

  for (const part of rawParts) {
    if (!buffer) {
      buffer = part;
      continue;
    }
    if (buffer.length < 18 && buffer.length + part.length <= 72) {
      buffer = `${buffer} ${part}`;
    } else {
      merged.push(buffer);
      buffer = part;
    }
  }
  if (buffer) merged.push(buffer);

  return merged.length > 0 ? merged : [trimmed];
}

export class VoicePipelineService {
  constructor(
    private readonly stt: ISttAdapter,
    private readonly tts: ITtsAdapter,
    private readonly copilot: AiCopilotService
  ) {}

  async handleVoiceTurn(params: {
    tripState: TripState;
    turnId: string;
    audioChunks: Uint8Array[];
    mimeType: string;
    transcriptOverride?: string;
    signal: AbortSignal;
    emitter: VoicePipelineEmitter;
  }): Promise<void> {
    const { tripState, turnId, audioChunks, mimeType, transcriptOverride, signal, emitter } = params;

    if (signal.aborted) return;
    emitter.sendJson({ type: 'copilot_state', trip_id: tripState.tripId, state: 'thinking', turn_id: turnId });

    const utterance = transcriptOverride && transcriptOverride.trim().length > 0
      ? transcriptOverride.trim()
      : await this.stt.transcribe(audioChunks, mimeType, signal);

    if (signal.aborted || !utterance) {
      if (!signal.aborted) {
        emitter.sendJson({ type: 'copilot_state', trip_id: tripState.tripId, state: 'idle', turn_id: turnId });
      }
      return;
    }

    const output = await this.copilot.handleUserUtterance(tripState, utterance, signal);
    if (signal.aborted) return;

    if (output.updatedRoute) {
      const r = output.updatedRoute;
      emitter.sendJson({
        type: 'route_updated',
        trip_id: tripState.tripId,
        reason: 'waypoint_added',
        polyline: r.encodedPolyline,
        coordinates: r.coordinates,
        steps: r.steps,
        eta_mins: Math.max(1, Math.round((r.totalDurationSeconds + r.trafficDelaySeconds) / 60)),
        distance_km: Number((r.totalDistanceMeters / 1000).toFixed(1)),
        traffic_delay_mins: Math.round(r.trafficDelaySeconds / 60),
        waypoints: r.waypoints
      });
    }

    if (output.actionCard) {
      emitter.sendJson({
        type: 'ai_action_card',
        trip_id: tripState.tripId,
        card: output.actionCard
      });
    }

    const sentences = splitIntoSpeakableSentences(output.text);
    emitter.sendJson({ type: 'copilot_state', trip_id: tripState.tripId, state: 'speaking', turn_id: turnId });

    for (let i = 0; i < sentences.length; i++) {
      if (signal.aborted) return;
      const sentence = sentences[i];
      if (!sentence) continue;
      const audioResult = await this.tts.synthesizeSentence(sentence, signal);
      if (signal.aborted) return;

      emitter.sendJson({
        type: 'ai_audio_meta',
        trip_id: tripState.tripId,
        turn_id: turnId,
        seq: i,
        subtitle_chunk: sentence,
        is_final: i === sentences.length - 1,
        mime_type: audioResult.mimeType,
        audio_base64: audioResult.audio.byteLength > 0 ? Buffer.from(audioResult.audio).toString('base64') : undefined
      });
      if (audioResult.audio.byteLength > 0) {
        emitter.sendBinary(audioResult.audio);
      }
    }

    if (!signal.aborted) {
      emitter.sendJson({ type: 'copilot_state', trip_id: tripState.tripId, state: 'idle', turn_id: turnId });
    }
  }
}
