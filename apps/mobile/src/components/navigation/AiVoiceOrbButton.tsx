import type { CopilotState } from '@exomap/shared';
import { Mic, Square } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { OLED_THEME } from '../../constants/theme';

interface AiVoiceOrbButtonProps {
  copilotState: CopilotState;
  onPress: () => void;
}

const STATE_COLOR: Record<CopilotState, string> = {
  idle: OLED_THEME.cyan,
  listening: OLED_THEME.cyan,
  thinking: OLED_THEME.violet,
  speaking: OLED_THEME.emerald
};

export function AiVoiceOrbButton({ copilotState, onPress }: AiVoiceOrbButtonProps) {
  const accent = STATE_COLOR[copilotState];
  const isBusy = copilotState === 'speaking' || copilotState === 'thinking';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole='button'
      accessibilityLabel='สั่งงาน AI Copilot ด้วยเสียง'
      style={({ pressed }) => [styles.outer, { borderColor: accent, opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={[styles.inner, { backgroundColor: accent }]}>
        {isBusy ? <Square size={22} color='#041016' fill='#041016' /> : <Mic size={26} color='#041016' />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(10, 13, 18, 0.65)'
  },
  inner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center'
  }
});
