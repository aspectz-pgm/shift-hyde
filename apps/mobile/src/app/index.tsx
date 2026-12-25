import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { navSocketClient } from '../api/nav-socket.client';
import { tripsApi } from '../api/trips.api';
import { AiCopilotToastCard } from '../components/navigation/AiCopilotToastCard';
import { DarkMapCanvas } from '../components/navigation/DarkMapCanvas';
import { DrivingBottomDock } from '../components/navigation/DrivingBottomDock';
import { MapFloatingControls } from '../components/navigation/MapFloatingControls';
import { TopManeuverBanner } from '../components/navigation/TopManeuverBanner';
import { OLED_THEME } from '../constants/theme';
import { useGpsTelemetry } from '../hooks/useGpsTelemetry';
import { useNavSession } from '../hooks/useNavSession';
import { useVoiceCopilot } from '../hooks/useVoiceCopilot';
import { useCopilotStore } from '../store/copilot.store';
import { useNavigationStore, type HudMode } from '../store/navigation.store';

const DEMO_MODES: Array<{ mode: HudMode; label: string }> = [
  { mode: 'idle', label: '1: Idle' },
  { mode: 'navigating', label: '2: HUD' },
  { mode: 'copilot', label: '3: AI' },
  { mode: 'action_card', label: '4: Card' }
];

export default function DrivingHudScreen() {
  useNavSession();
  const hudMode = useNavigationStore((s) => s.hudMode);
  const connectionStatus = useNavigationStore((s) => s.connectionStatus);
  const tripId = useNavigationStore((s) => s.tripId);
  const currentLocation = useNavigationStore((s) => s.currentLocation);
  const heading = useNavigationStore((s) => s.heading);
  const speedKmh = useNavigationStore((s) => s.speedKmh);
  const etaMins = useNavigationStore((s) => s.etaMins);
  const remainingKm = useNavigationStore((s) => s.remainingKm);
  const trafficDelayMins = useNavigationStore((s) => s.trafficDelayMins);
  const arrivalTimeLabel = useNavigationStore((s) => s.arrivalTimeLabel);
  const isMuted = useNavigationStore((s) => s.isMuted);
  const isHeadingUp = useNavigationStore((s) => s.isHeadingUp);
  const currentManeuver = useNavigationStore((s) => s.currentManeuver);
  const nextRoadName = useNavigationStore((s) => s.nextRoadName);
  const distanceToTurnMeters = useNavigationStore((s) => s.distanceToTurnMeters);
  const searchQuery = useNavigationStore((s) => s.searchQuery);
  const setHudMode = useNavigationStore((s) => s.setHudMode);
  const setSearchQuery = useNavigationStore((s) => s.setSearchQuery);
  const toggleMute = useNavigationStore((s) => s.toggleMute);
  const toggleHeadingUp = useNavigationStore((s) => s.toggleHeadingUp);

  const copilotState = useCopilotStore((s) => s.state);
  const subtitleText = useCopilotStore((s) => s.subtitleText);
  const actionCard = useCopilotStore((s) => s.actionCard);
  const countdownSeconds = useCopilotStore((s) => s.countdownSeconds);
  const setCopilotState = useCopilotStore((s) => s.setCopilotState);
  const setSubtitle = useCopilotStore((s) => s.setSubtitle);
  const setActionCard = useCopilotStore((s) => s.setActionCard);
  const tickCountdown = useCopilotStore((s) => s.tickCountdown);
  const clearActionCard = useCopilotStore((s) => s.clearActionCard);

  const { triggerBargeIn, triggerVoicePrompt } = useVoiceCopilot();
  useGpsTelemetry(hudMode === 'navigating');

  useEffect(() => {
    if (hudMode !== 'action_card' || !actionCard) return;
    const timer = setInterval(() => {
      const dismissed = tickCountdown();
      if (dismissed) setHudMode('navigating');
    }, 1000);
    return () => clearInterval(timer);
  }, [actionCard, hudMode, setHudMode, tickCountdown]);

  const handleSelectDemoMode = (mode: HudMode) => {
    setHudMode(mode);
    if (mode === 'copilot') {
      setCopilotState('speaking', 'demo_turn');
      setSubtitle('ข้างหน้าติดเพิ่ม 12 นาที ไปทางลัดเลียบด่วนรามอินทราไหมครับ?');
    } else if (mode === 'action_card') {
      setCopilotState('idle');
      setActionCard({
        action_id: 'demo_detour_card',
        action_type: 'switch_route',
        title: 'ทางลัดเลียบด่วนรามอินทรา',
        subtitle: 'ข้างหน้ารถติด +12 นาที แนะนำเลี่ยงทางนี้ประหยัดเวลา 9 นาที',
        primary_label: 'เปลี่ยนเส้นทาง (-9 นาที)',
        secondary_label: 'ใช้ทางเดิม',
        detour_mins: -9,
        auto_dismiss_secs: 8,
        payload: {}
      });
    } else {
      setCopilotState('idle');
      clearActionCard();
    }
  };

  const handleAcceptAction = () => {
    if (actionCard) {
      navSocketClient.sendActionCardResponse(tripId, actionCard.action_id, true);
    }
    clearActionCard();
    setHudMode('navigating');
  };

  const handleDismissAction = () => {
    if (actionCard) {
      navSocketClient.sendActionCardResponse(tripId, actionCard.action_id, false);
    }
    clearActionCard();
    setHudMode('navigating');
  };

  const handleReportHazard = () => {
    void tripsApi.reportHazard(tripId, {
      hazardType: 'speed_camera',
      lat: currentLocation.lat,
      lng: currentLocation.lng,
      heading
    }).catch(() => {
      // Offline demo mode ignores network failure.
    });
  };

  return (
    <View className='flex-1 bg-obsidian'>
      <DarkMapCanvas
        isHeadingUp={isHeadingUp}
        hasTrafficDelay={trafficDelayMins > 0}
        showWaypointPin={hudMode === 'action_card'}
      />

      <SafeAreaView className='flex-1 justify-between px-4 pb-3 pt-2'>
        <View className='gap-3'>
          {/* Discreet Demo State Switcher + Live Connection Dot */}
          <View className='flex-row items-center justify-between'>
            <View className='flex-row gap-1.5'>
              {DEMO_MODES.map((item) => (
                <Pressable
                  key={item.mode}
                  onPress={() => handleSelectDemoMode(item.mode)}
                  className='rounded-full px-3 py-1.5'
                  style={[styles.demoPill, hudMode === item.mode && styles.demoPillActive]}
                >
                  <Text className={`text-xs font-bold ${hudMode === item.mode ? 'text-cyan' : 'text-slate-400'}`}>
                    {item.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View className='flex-row items-center gap-1.5 rounded-full px-2.5 py-1' style={styles.statusChip}>
              <View
                className='h-2 w-2 rounded-full'
                style={{
                  backgroundColor:
                    connectionStatus === 'connected'
                      ? OLED_THEME.emerald
                      : connectionStatus === 'connecting'
                        ? OLED_THEME.amber
                        : '#64748B'
                }}
              />
              <Text className='text-[10px] font-semibold uppercase text-slate-300'>
                {connectionStatus === 'connected' ? 'LIVE' : 'DEMO'}
              </Text>
            </View>
          </View>

          {hudMode !== 'idle' && (
            <TopManeuverBanner
              maneuver={currentManeuver}
              distanceMeters={distanceToTurnMeters}
              roadName={nextRoadName}
            />
          )}
        </View>

        <View className='gap-3'>
          <MapFloatingControls
            isHeadingUp={isHeadingUp}
            isMuted={isMuted}
            onToggleHeadingUp={toggleHeadingUp}
            onToggleMute={toggleMute}
            onReportHazard={handleReportHazard}
          />

          {(hudMode === 'copilot' || hudMode === 'action_card') && (
            <AiCopilotToastCard
              mode={hudMode}
              copilotState={copilotState}
              subtitleText={subtitleText}
              actionCard={actionCard}
              countdownSeconds={countdownSeconds}
              onInterrupt={() => triggerBargeIn('user_tap')}
              onAcceptAction={handleAcceptAction}
              onDismissAction={handleDismissAction}
            />
          )}

          <DrivingBottomDock
            hudMode={hudMode}
            etaMins={etaMins}
            remainingKm={remainingKm}
            arrivalTimeLabel={arrivalTimeLabel}
            speedKmh={speedKmh}
            searchQuery={searchQuery}
            copilotState={copilotState}
            onChangeSearch={setSearchQuery}
            onStartNavigation={() => setHudMode('navigating')}
            onVoicePress={() => triggerVoicePrompt()}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  demoPill: {
    backgroundColor: 'rgba(15, 20, 28, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)'
  },
  demoPillActive: {
    borderColor: 'rgba(0, 229, 255, 0.5)',
    backgroundColor: 'rgba(0, 229, 255, 0.12)'
  },
  statusChip: {
    backgroundColor: 'rgba(15, 20, 28, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)'
  }
});
