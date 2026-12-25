import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { OLED_THEME } from '../../constants/theme';

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  style?: ViewStyle;
}

export function GlassCard({ children, className = '', style }: GlassCardProps) {
  return (
    <View className={`rounded-3xl p-4 ${className}`} style={[styles.card, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: OLED_THEME.glass,
    borderWidth: 1,
    borderColor: OLED_THEME.glassBorder
  }
});
