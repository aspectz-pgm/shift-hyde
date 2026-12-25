import type { ISttAdapter } from './voice.interface';

function concatChunks(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export class DeepgramSttAdapter implements ISttAdapter {
  constructor(private readonly apiKey?: string) {}

  async transcribe(audioChunks: Uint8Array[], mimeType: string, signal: AbortSignal): Promise<string> {
    if (signal.aborted || audioChunks.length === 0) return '';
    if (!this.apiKey || this.apiKey.trim().length === 0) {
      return 'ข้างหน้ารถติดไหม';
    }

    const payload = concatChunks(audioChunks);
    const res = await fetch('https://api.deepgram.com/v1/listen?model=nova-2&language=th&smart_format=true', {
      method: 'POST',
      headers: {
        Authorization: `Token ${this.apiKey}`,
        'Content-Type': mimeType || 'audio/wav'
      },
      body: payload,
      signal
    });

    if (!res.ok) {
      throw new Error(`Deepgram STT error: ${res.status}`);
    }

    const json = (await res.json()) as {
      results?: { channels?: Array<{ alternatives?: Array<{ transcript?: string }> }> };
    };
    return (json.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? '').trim();
  }
}
