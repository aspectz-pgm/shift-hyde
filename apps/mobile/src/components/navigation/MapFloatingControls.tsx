import { AlertTriangle, Compass, Volume2, VolumeX } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { OLED_THEME } from '../../constants/theme';

interface MapFloatingControlsProps {
  isHeadingUp: boolean;
  isMuted: boolean;
  onToggleHeadingUp: () => void;
  onToggleMute: () => void;
  onReportHazard: () => void;
}

export function MapFloatingControls({
  isHeadingUp,
  isMuted,
  onToggleHeadingUp,
  onToggleMute,
  onReportHazard
}: MapFloatingControlsProps) {
  return (
    <View className='items-end gap-3'>
      <Pressable
        onPress={onToggleHeadingUp}
        accessibilityLabel='สลับมุมมองเข็มทิศ'
        className='items-center justify-center rounded-full'
        style={[styles.circleBtn, isHeadingUp && styles.activeBtn]}
      >
        <Compass size={24} color={isHeadingUp ? OLED_THEME.cyan : OLED_THEME.textPrimary} />
      </Pressable>
      <Pressable
        onPress={onToggleMute}
        accessibilityLabel='เปิดหรือปิดเสียงนำทาง'
        className='items-center justify-center rounded-full'
        style={styles.circleBtn}
      >
        {isMuted ? <VolumeX size={24} color={OLED_THEME.crimson} /> : <Volume2 size={24} color={OLED_THEME.textPrimary} />}
      </Pressable>
      <Pressable
        onPress={onReportHazard}
        accessibilityLabel='แจ้งเตือนจุดเสี่ยงหรือกล้องจับความเร็ว'
        className='items-center justify-center rounded-full'
        style={styles.circleBtn}
      >
        <AlertTriangle size={22} color={OLED_THEME.amber} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  circleBtn: {
    width: OLED_THEME.minTouchSize,
    height: OLED_THEME.minTouchSize,
    backgroundColor: OLED_THEME.glass,
    borderWidth: 1,
    borderColor: OLED_THEME.glassBorder
  },
  activeBtn: {
    borderColor: 'rgba(0, 229, 255, 0.45)'
  }
});
