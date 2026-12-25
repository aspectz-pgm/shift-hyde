import type { ServerWsEvent } from '@exomap/shared';
import { useEffect } from 'react';
import { navSocketClient } from '../api/nav-socket.client';
import { useCopilotStore } from '../store/copilot.store';
import { useNavigationStore } from '../store/navigation.store';
import { useVoiceCopilot } from './useVoiceCopilot';

export function useNavSession(): void {
  const tripId = useNavigationStore((s) => s.tripId);
  const destinationName = useNavigationStore((s) => s.destinationName);
  const setConnectionStatus = useNavigationStore((s) => s.setConnectionStatus);
  const applyRouteUpdate = useNavigationStore((s) => s.applyRouteUpdate);
  const applyNavAlert = useNavigationStore((s) => s.applyNavAlert);
  const setHudMode = useNavigationStore((s) => s.setHudMode);

  const setCopilotState = useCopilotStore((s) => s.setCopilotState);
  const appendSubtitle = useCopilotStore((s) => s.appendSubtitle);
  const setSubtitle = useCopilotStore((s) => s.setSubtitle);
  const setActionCard = useCopilotStore((s) => s.setActionCard);
  const interrupt = useCopilotStore((s) => s.interrupt);

  const { speakText, stopSpeech } = useVoiceCopilot();

  useEffect(() => {
    const offStatus = navSocketClient.onStatus(setConnectionStatus);
    const offEvent = navSocketClient.onEvent((event: ServerWsEvent) => {
      if (event.type === 'nav_alert') {
        applyNavAlert(event);
        speakText(event.text);
      } else if (event.type === 'route_updated') {
        applyRouteUpdate(event);
      } else if (event.type === 'copilot_state') {
        setCopilotState(event.state, event.turn_id);
        if (event.state === 'listening') {
          setSubtitle('');
          setHudMode('copilot');
        }
      } else if (event.type === 'ai_audio_meta') {
        if (event.seq === 0) {
          setSubtitle(event.subtitle_chunk);
        } else {
          appendSubtitle(event.subtitle_chunk);
        }
        speakText(event.subtitle_chunk);
      } else if (event.type === 'ai_action_card') {
        setActionCard(event.card);
        setHudMode('action_card');
      } else if (event.type === 'audio_interrupt') {
        stopSpeech();
        interrupt();
      }
    });

    navSocketClient.connect(tripId, {
      origin: { lat: 13.7651, lng: 100.6432 },
      destination: { lat: 13.8035, lng: 100.6148 },
      destinationName
    });

    return () => {
      offStatus();
      offEvent();
      navSocketClient.disconnect();
    };
  }, [
    appendSubtitle,
    applyNavAlert,
    applyRouteUpdate,
    destinationName,
    interrupt,
    setActionCard,
    setConnectionStatus,
    setCopilotState,
    setHudMode,
    setSubtitle,
    speakText,
    stopSpeech,
    tripId
  ]);
}
