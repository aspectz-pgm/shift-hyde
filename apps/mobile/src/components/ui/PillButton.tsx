import { Pressable, StyleSheet, Text } from 'react-native';
import { OLED_THEME } from '../../constants/theme';

interface PillButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'cyan' | 'glass' | 'danger';
  className?: string;
}

export function PillButton({ label, onPress, variant = 'cyan', className = '' }: PillButtonProps) {
  const bg = variant === 'cyan' ? OLED_THEME.cyan : variant === 'danger' ? OLED_THEME.crimson : 'rgba(255,255,255,0.08)';
  const textColor = variant === 'cyan' ? '#041016' : OLED_THEME.textPrimary;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole='button'
      className={`items-center justify-center rounded-2xl px-4 ${className}`}
      style={({ pressed }) => [styles.button, { backgroundColor: bg, opacity: pressed ? 0.8 : 1 }]}
    >
      <Text className='text-base font-bold' style={{ color: textColor }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: OLED_THEME.minTouchSize,
    minWidth: OLED_THEME.minTouchSize,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)'
  }
});
