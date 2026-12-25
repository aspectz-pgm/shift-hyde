import type { CopilotState } from '@exomap/shared';
import { Search } from 'lucide-react-native';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { HudMode } from '../../store/navigation.store';
import { OLED_THEME } from '../../constants/theme';
import { GlassCard } from '../ui/GlassCard';
import { PillButton } from '../ui/PillButton';
import { SpeedPill } from '../ui/SpeedPill';
import { AiVoiceOrbButton } from './AiVoiceOrbButton';

interface DrivingBottomDockProps {
  hudMode: HudMode;
  etaMins: number;
  remainingKm: number;
  arrivalTimeLabel: string;
  speedKmh: number;
  searchQuery: string;
  copilotState: CopilotState;
  onChangeSearch: (q: string) => void;
  onStartNavigation: () => void;
  onVoicePress: () => void;
}

export function DrivingBottomDock({
  hudMode,
  etaMins,
  remainingKm,
  arrivalTimeLabel,
  speedKmh,
  searchQuery,
  copilotState,
  onChangeSearch,
  onStartNavigation,
  onVoicePress
}: DrivingBottomDockProps) {
  if (hudMode === 'idle') {
    return (
      <GlassCard className='p-4'>
        <View className='flex-row items-center gap-3'>
          <View className='flex-1 flex-row items-center rounded-2xl bg-white/5 px-3' style={styles.searchBox}>
            <Search size={20} color={OLED_THEME.textSecondary} />
            <TextInput
              value={searchQuery}
              onChangeText={onChangeSearch}
              placeholder='ค้นหาจุดหมาย หรือพูดกับ AI...'
              placeholderTextColor='#64748B'
              className='ml-2 flex-1 text-base text-slate-50'
            />
          </View>
          <AiVoiceOrbButton copilotState={copilotState} onPress={onVoicePress} />
        </View>
        <View className='mt-3'>
          <PillButton label='เริ่มนำทางไปเซ็นทรัลอีสต์วิลล์' onPress={onStartNavigation} variant='cyan' />
        </View>
      </GlassCard>
    );
  }

  return (
    <GlassCard className='flex-row items-center justify-between gap-3 px-4 py-3'>
      <View className='flex-1'>
        <Text className='text-2xl font-extrabold text-cyan' style={styles.tabular}>
          {etaMins} นาที
          <Text className='text-lg font-semibold text-slate-300'>  •  {remainingKm} กม.</Text>
        </Text>
        <View className='mt-1 flex-row items-center gap-3'>
          <Text className='text-sm font-medium text-slate-400' style={styles.tabular}>
            ถึง {arrivalTimeLabel}
          </Text>
        </View>
      </View>
      <SpeedPill speedKmh={speedKmh} />
      <AiVoiceOrbButton copilotState={copilotState} onPress={onVoicePress} />
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  searchBox: {
    minHeight: OLED_THEME.minTouchSize,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)'
  },
  tabular: {
    fontVariant: ['tabular-nums']
  }
});
