import { env } from '../../config/env';
import { DeepgramSttAdapter } from './deepgram-stt.adapter';
import { RealtimeVoiceAdapter } from './realtime-voice.adapter';
import { TtsStreamAdapter } from './tts-stream.adapter';
import type { IRealtimeVoiceAdapter, ISttAdapter, ITtsAdapter } from './voice.interface';

export function createVoiceAdapters(): { stt: ISttAdapter; tts: ITtsAdapter; realtime: IRealtimeVoiceAdapter } {
  return {
    stt: new DeepgramSttAdapter(env.DEEPGRAM_API_KEY),
    tts: new TtsStreamAdapter(env.GEMINI_TTS_MODEL, env.GEMINI_API_KEY),
    realtime: new RealtimeVoiceAdapter(env.GEMINI_LIVE_MODEL, env.GEMINI_API_KEY)
  };
}

export * from './voice.interface';
export * from './deepgram-stt.adapter';
export * from './tts-stream.adapter';
export * from './realtime-voice.adapter';
