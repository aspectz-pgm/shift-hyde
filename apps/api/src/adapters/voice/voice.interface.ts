export interface SynthesizedAudio {
  audio: Uint8Array;
  mimeType: string;
}

export interface ISttAdapter {
  transcribe(audioChunks: Uint8Array[], mimeType: string, signal: AbortSignal): Promise<string>;
}

export interface ITtsAdapter {
  synthesizeSentence(text: string, signal: AbortSignal): Promise<SynthesizedAudio>;
}

export interface RealtimeVoiceCallbacks {
  onAudioChunk: (chunk: Uint8Array, mimeType: string) => void;
  onTranscriptDelta: (text: string) => void;
  onInterrupted: () => void;
  onError: (err: Error) => void;
}

export interface IRealtimeVoiceAdapter {
  readonly model: string;
  openSession(tripId: string, systemInstruction: string, callbacks: RealtimeVoiceCallbacks): Promise<string>;
  sendAudio(tripId: string, pcm16kChunk: Uint8Array): Promise<void>;
  interrupt(tripId: string): Promise<void>;
  close(tripId: string): Promise<void>;
}
