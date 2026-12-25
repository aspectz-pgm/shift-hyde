import { StyleSheet, Text, View } from 'react-native';
import { OLED_THEME } from '../../constants/theme';

interface SpeedPillProps {
  speedKmh: number;
}

export function SpeedPill({ speedKmh }: SpeedPillProps) {
  const isOverLimit = speedKmh >= 90;
  return (
    <View
      className='items-center justify-center rounded-2xl px-3 py-1.5'
      style={[styles.pill, isOverLimit && styles.warnPill]}
    >
      <Text className='text-2xl font-extrabold leading-7' style={[styles.speedText, isOverLimit && styles.warnText]}>
        {speedKmh}
      </Text>
      <Text className='text-[10px] font-semibold uppercase tracking-wider text-slate-400'>
        km/h
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    minWidth: 64
  },
  warnPill: {
    borderColor: OLED_THEME.crimson
  },
  speedText: {
    color: OLED_THEME.textPrimary,
    fontVariant: ['tabular-nums']
  },
  warnText: {
    color: OLED_THEME.crimson
  }
});
