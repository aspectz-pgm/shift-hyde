import { GoogleGenAI } from '@google/genai';
import type { ITtsAdapter, SynthesizedAudio } from './voice.interface';

function createSilentWavHeader(sampleRate = 16000, durationMs = 120): Uint8Array {
  const numSamples = Math.floor((sampleRate * durationMs) / 1000);
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string): void => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  return new Uint8Array(buffer);
}

export class TtsStreamAdapter implements ITtsAdapter {
  private readonly client: GoogleGenAI | null;

  constructor(
    private readonly model: string,
    private readonly apiKey?: string
  ) {
    this.client = apiKey && apiKey.trim().length > 0 ? new GoogleGenAI({ apiKey }) : null;
  }

  async synthesizeSentence(text: string, signal: AbortSignal): Promise<SynthesizedAudio> {
    if (signal.aborted || text.trim().length === 0) {
      return { audio: new Uint8Array(0), mimeType: 'audio/wav' };
    }

    if (!this.client) {
      return { audio: createSilentWavHeader(), mimeType: 'audio/wav' };
    }

    const interaction = await this.client.interactions.create({
      model: this.model,
      input: text,
      response_modalities: ['audio'],
      store: false
    });

    if (signal.aborted) {
      return { audio: new Uint8Array(0), mimeType: 'audio/wav' };
    }

    const outputAudio = interaction.output_audio;
    if (outputAudio?.data) {
      const bytes = Uint8Array.from(Buffer.from(outputAudio.data, 'base64'));
      return { audio: bytes, mimeType: outputAudio.mime_type ?? 'audio/wav' };
    }

    return { audio: createSilentWavHeader(), mimeType: 'audio/wav' };
  }
}
