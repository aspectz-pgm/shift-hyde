import type { AiActionCardPayload, CopilotState } from '@exomap/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { OLED_THEME } from '../../constants/theme';
import { GlassCard } from '../ui/GlassCard';
import { PillButton } from '../ui/PillButton';

interface AiCopilotToastCardProps {
  mode: 'copilot' | 'action_card';
  copilotState: CopilotState;
  subtitleText: string;
  actionCard: AiActionCardPayload | null;
  countdownSeconds: number;
  onInterrupt: () => void;
  onAcceptAction: () => void;
  onDismissAction: () => void;
}

const WAVEFORM_BARS = [12, 22, 30, 18, 34, 24, 14, 28, 16];

export function AiCopilotToastCard({
  mode,
  copilotState,
  subtitleText,
  actionCard,
  countdownSeconds,
  onInterrupt,
  onAcceptAction,
  onDismissAction
}: AiCopilotToastCardProps) {
  const accent = copilotState === 'thinking'
    ? OLED_THEME.violet
    : copilotState === 'speaking'
      ? OLED_THEME.emerald
      : OLED_THEME.cyan;

  if (mode === 'action_card' && actionCard) {
    const progressPct = Math.max(0, Math.min(100, (countdownSeconds / Math.max(1, actionCard.auto_dismiss_secs)) * 100));
    return (
      <GlassCard className='overflow-hidden p-4' style={styles.actionBorder}>
        <Text className='text-lg font-bold text-slate-50'>{actionCard.title}</Text>
        <Text className='mt-1 text-sm text-slate-300'>{actionCard.subtitle}</Text>
        <View className='mt-4 flex-row gap-3'>
          <View className='flex-1'>
            <PillButton label={actionCard.primary_label} onPress={onAcceptAction} variant='cyan' />
          </View>
          <View className='w-28'>
            <PillButton label={actionCard.secondary_label} onPress={onDismissAction} variant='glass' />
          </View>
        </View>
        <View className='mt-3 h-1 w-full overflow-hidden rounded-full bg-white/10'>
          <View className='h-full rounded-full' style={{ width: `${progressPct}%`, backgroundColor: OLED_THEME.cyan }} />
        </View>
      </GlassCard>
    );
  }

  return (
    <Pressable onPress={onInterrupt} accessibilityRole='button' accessibilityLabel='แตะเพื่อหยุดเสียง AI'>
      <GlassCard className='p-4' style={{ borderColor: accent }}>
        <View className='flex-row items-center gap-3'>
          <View className='flex-row items-center gap-1' style={styles.waveBox}>
            {WAVEFORM_BARS.map((height, idx) => (
              <View
                key={idx}
                className='w-1 rounded-full'
                style={{ height: copilotState === 'idle' ? 6 : height, backgroundColor: accent }}
              />
            ))}
          </View>
          <View className='flex-1'>
            <Text className='text-base font-semibold leading-6 text-slate-50' numberOfLines={2}>
              {subtitleText || 'กำลังฟังคำสั่งของคุณ...'}
            </Text>
            <Text className='mt-1 text-xs font-medium text-slate-400'>
              แตะตรงไหนก็ได้เพื่อพูดแทรก (Barge-in)
            </Text>
          </View>
        </View>
      </GlassCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  actionBorder: {
    borderColor: 'rgba(0, 229, 255, 0.35)'
  },
  waveBox: {
    height: 36,
    alignItems: 'center'
  }
});
