import * as Speech from 'expo-speech';
import { useCallback } from 'react';
import { navSocketClient } from '../api/nav-socket.client';
import { useCopilotStore } from '../store/copilot.store';
import { useNavigationStore } from '../store/navigation.store';

export function useVoiceCopilot() {
  const tripId = useNavigationStore((s) => s.tripId);
  const isMuted = useNavigationStore((s) => s.isMuted);
  const setHudMode = useNavigationStore((s) => s.setHudMode);
  const copilotState = useCopilotStore((s) => s.state);
  const setCopilotState = useCopilotStore((s) => s.setCopilotState);
  const setSubtitle = useCopilotStore((s) => s.setSubtitle);
  const interruptStore = useCopilotStore((s) => s.interrupt);

  const speakText = useCallback((text: string) => {
    if (isMuted || !text.trim()) return;
    try {
      Speech.stop();
      Speech.speak(text, { language: 'th-TH', rate: 1.05 });
    } catch {
      // Ignore TTS errors on unsupported simulators.
    }
  }, [isMuted]);

  const stopSpeech = useCallback(() => {
    try {
      Speech.stop();
    } catch {
      // Ignore.
    }
  }, []);

  const triggerBargeIn = useCallback((reason: 'user_tap' | 'user_speech' = 'user_tap') => {
    stopSpeech();
    navSocketClient.sendBargeIn(tripId, reason);
    interruptStore();
    setHudMode('navigating');
  }, [interruptStore, setHudMode, stopSpeech, tripId]);

  const triggerVoicePrompt = useCallback((utterance = 'ข้างหน้ารถติดไหม มีทางเลี่ยงไหม') => {
    if (copilotState === 'speaking' || copilotState === 'thinking') {
      triggerBargeIn('user_tap');
      return;
    }

    const turnId = `turn_${Date.now()}`;
    setHudMode('copilot');
    setSubtitle(`"${utterance}"`);
    setCopilotState('listening', turnId);

    const sentStart = navSocketClient.sendVoiceStart(tripId, turnId);
    if (sentStart) {
      setTimeout(() => {
        navSocketClient.sendVoiceEnd(tripId, turnId, utterance);
      }, 450);
    } else {
      // Seamless local demo response when API socket is offline.
      setTimeout(() => {
        setCopilotState('thinking', turnId);
        setTimeout(() => {
          const demoReply = 'ข้างหน้าติดเพิ่ม 12 นาที ไปทางลัดเลียบด่วนรามอินทราไหมครับ?';
          setSubtitle(demoReply);
          setCopilotState('speaking', turnId);
          speakText(demoReply);
        }, 500);
      }, 350);
    }
  }, [copilotState, setCopilotState, setHudMode, setSubtitle, speakText, triggerBargeIn, tripId]);

  return { speakText, stopSpeech, triggerBargeIn, triggerVoicePrompt };
}
