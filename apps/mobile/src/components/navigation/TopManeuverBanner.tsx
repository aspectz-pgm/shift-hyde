import type { ManeuverType } from '@exomap/shared';
import {
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  RotateCcw
} from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { OLED_THEME } from '../../constants/theme';
import { GlassCard } from '../ui/GlassCard';

interface TopManeuverBannerProps {
  maneuver: ManeuverType;
  distanceMeters: number;
  roadName: string;
}

const MANEUVER_ACTION_LABEL: Record<ManeuverType, string> = {
  turn_left: 'เลี้ยวซ้ายเข้า',
  turn_right: 'เลี้ยวขวาเข้า',
  slight_left: 'เบี่ยงซ้ายเข้า',
  slight_right: 'เบี่ยงขวาเข้า',
  sharp_left: 'เลี้ยวซ้ายหักศอกเข้า',
  sharp_right: 'เลี้ยวขวาหักศอกเข้า',
  uturn: 'กลับรถที่',
  straight: 'ตรงไปตาม',
  merge: 'เข้าช่องทางหลัก',
  ramp_left: 'ออกทางลาดซ้าย',
  ramp_right: 'ออกทางลาดขวา',
  roundabout: 'เข้าวงเวียน',
  arrive: 'ถึงจุดหมาย',
  depart: 'ออกเดินทาง'
};

function renderManeuverIcon(maneuver: ManeuverType) {
  if (maneuver === 'arrive') return <Flag size={32} color={OLED_THEME.cyan} />;
  if (maneuver === 'uturn') return <RotateCcw size={32} color={OLED_THEME.amber} />;
  if (maneuver === 'turn_right' || maneuver === 'slight_right' || maneuver === 'sharp_right' || maneuver === 'ramp_right') {
    return <CornerUpRight size={34} color={OLED_THEME.cyan} />;
  }
  if (maneuver === 'turn_left' || maneuver === 'slight_left' || maneuver === 'sharp_left' || maneuver === 'ramp_left') {
    return <CornerUpLeft size={34} color={OLED_THEME.cyan} />;
  }
  return <ArrowUp size={34} color={OLED_THEME.cyan} />;
}

export function TopManeuverBanner({ maneuver, distanceMeters, roadName }: TopManeuverBannerProps) {
  const formattedDistance = distanceMeters >= 1000
    ? `${(distanceMeters / 1000).toFixed(1)} กม.`
    : `อีก ${Math.round(distanceMeters)} ม.`;

  return (
    <GlassCard className='flex-row items-center gap-4 px-5 py-4' style={styles.banner}>
      <View className='items-center justify-center rounded-2xl' style={styles.iconBox}>
        {renderManeuverIcon(maneuver)}
      </View>
      <View className='flex-1'>
        <Text className='text-3xl font-extrabold text-slate-50' style={styles.distance}>
          {formattedDistance}
        </Text>
        <Text className='mt-0.5 text-base font-medium text-slate-300' numberOfLines={1}>
          {MANEUVER_ACTION_LABEL[maneuver]} {roadName}
        </Text>
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderColor: 'rgba(0, 229, 255, 0.22)'
  },
  iconBox: {
    width: 56,
    height: 56,
    backgroundColor: 'rgba(0, 229, 255, 0.12)'
  },
  distance: {
    fontVariant: ['tabular-nums']
  }
});
