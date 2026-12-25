export const OLED_THEME = {
  background: '#0A0D12',
  surface: '#10151E',
  glass: 'rgba(15, 20, 28, 0.85)',
  glassBorder: 'rgba(255, 255, 255, 0.08)',
  cyan: '#00E5FF',
  cyanGlow: 'rgba(0, 229, 255, 0.25)',
  amber: '#FFB020',
  crimson: '#FF3B30',
  violet: '#A855F7',
  emerald: '#10B981',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  minTouchSize: 56
} as const;

export const API_CONFIG = {
  httpBaseUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4010',
  wsBaseUrl: process.env.EXPO_PUBLIC_WS_URL ?? 'ws://localhost:4010/ws/nav'
} as const;
