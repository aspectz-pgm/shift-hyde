import type { AiActionCardPayload, CopilotState } from '@exomap/shared';
import { create } from 'zustand';

interface CopilotStoreState {
  state: CopilotState;
  activeTurnId: string | null;
  subtitleText: string;
  actionCard: AiActionCardPayload | null;
  countdownSeconds: number;
  setCopilotState: (state: CopilotState, turnId?: string) => void;
  setSubtitle: (text: string) => void;
  appendSubtitle: (chunk: string) => void;
  setActionCard: (card: AiActionCardPayload | null) => void;
  tickCountdown: () => boolean;
  clearActionCard: () => void;
  interrupt: () => void;
}

export const useCopilotStore = create<CopilotStoreState>((set, get) => ({
  state: 'idle',
  activeTurnId: null,
  subtitleText: '',
  actionCard: null,
  countdownSeconds: 0,
  setCopilotState: (state, turnId) => set((s) => ({
    state,
    activeTurnId: turnId ?? (state === 'idle' ? null : s.activeTurnId)
  })),
  setSubtitle: (subtitleText) => set({ subtitleText }),
  appendSubtitle: (chunk) => set((s) => ({
    subtitleText: s.subtitleText ? `${s.subtitleText} ${chunk}` : chunk
  })),
  setActionCard: (card) => set({
    actionCard: card,
    countdownSeconds: card ? card.auto_dismiss_secs : 0
  }),
  tickCountdown: () => {
    const current = get().countdownSeconds;
    if (current <= 1) {
      set({ actionCard: null, countdownSeconds: 0 });
      return true;
    }
    set({ countdownSeconds: current - 1 });
    return false;
  },
  clearActionCard: () => set({ actionCard: null, countdownSeconds: 0 }),
  interrupt: () => set({
    state: 'idle',
    activeTurnId: null,
    subtitleText: ''
  })
}));
