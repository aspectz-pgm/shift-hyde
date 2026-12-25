import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Polygon, Stop } from 'react-native-svg';
import { OLED_THEME } from '../../constants/theme';

interface DarkMapCanvasProps {
  isHeadingUp: boolean;
  hasTrafficDelay: boolean;
  showWaypointPin?: boolean;
}

export function DarkMapCanvas({ isHeadingUp, hasTrafficDelay, showWaypointPin = false }: DarkMapCanvasProps) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents='none'>
      <Svg width='100%' height='100%' viewBox='0 0 390 844' preserveAspectRatio='xMidYMid slice'>
        <Defs>
          <LinearGradient id='routeGlow' x1='0%' y1='100%' x2='0%' y2='0%'>
            <Stop offset='0%' stopColor={OLED_THEME.cyan} stopOpacity='0.95' />
            <Stop offset='100%' stopColor='#38BDF8' stopOpacity='0.85' />
          </LinearGradient>
        </Defs>

        {/* Vector-style dark city road grid */}
        <Line x1='0' y1='180' x2='390' y2='210' stroke='#16202E' strokeWidth='3' />
        <Line x1='0' y1='310' x2='390' y2='285' stroke='#1A2636' strokeWidth='5' />
        <Line x1='0' y1='450' x2='390' y2='480' stroke='#16202E' strokeWidth='4' />
        <Line x1='0' y1='610' x2='390' y2='590' stroke='#151E2B' strokeWidth='3' />
        <Line x1='75' y1='0' x2='110' y2='844' stroke='#16202E' strokeWidth='4' />
        <Line x1='195' y1='0' x2='195' y2='844' stroke='#1C2839' strokeWidth='7' />
        <Line x1='315' y1='0' x2='280' y2='844' stroke='#16202E' strokeWidth='4' />
        <Line x1='0' y1='120' x2='390' y2='620' stroke='#141D29' strokeWidth='2' />
        <Line x1='390' y1='130' x2='0' y2='690' stroke='#141D29' strokeWidth='2' />

        {/* Subtle glowing outer halo of active route */}
        <Path
          d='M 195 720 L 195 520 Q 195 455 150 420 L 118 395 Q 92 372 115 335 L 185 245 Q 208 215 208 175 L 208 110'
          stroke={OLED_THEME.cyanGlow}
          strokeWidth='22'
          strokeLinecap='round'
          strokeLinejoin='round'
          fill='none'
        />

        {/* Active cyan route polyline */}
        <Path
          d='M 195 720 L 195 520 Q 195 455 150 420 L 118 395 Q 92 372 115 335 L 185 245 Q 208 215 208 175 L 208 110'
          stroke='url(#routeGlow)'
          strokeWidth='8'
          strokeLinecap='round'
          strokeLinejoin='round'
          fill='none'
        />

        {/* Optional Amber traffic congestion segment */}
        {hasTrafficDelay && (
          <Path
            d='M 150 420 L 118 395 Q 92 372 115 335'
            stroke={OLED_THEME.amber}
            strokeWidth='8'
            strokeLinecap='round'
            fill='none'
          />
        )}

        {/* Waypoint / POI pin */}
        {showWaypointPin && (
          <>
            <Circle cx='115' cy='355' r='16' fill='rgba(255, 176, 32, 0.25)' />
            <Circle cx='115' cy='355' r='7' fill={OLED_THEME.amber} />
          </>
        )}

        {/* Destination marker */}
        <Circle cx='208' cy='110' r='18' fill='rgba(0, 229, 255, 0.2)' />
        <Circle cx='208' cy='110' r='8' fill={OLED_THEME.cyan} />
        <Circle cx='208' cy='110' r='3' fill='#041016' />

        {/* Heading-up vehicle chevron */}
        <Circle cx='195' cy='575' r='28' fill='rgba(0, 229, 255, 0.14)' />
        <Polygon
          points={isHeadingUp ? '195,554 179,589 195,581 211,589' : '195,557 183,587 207,587'}
          fill='#FFFFFF'
          stroke={OLED_THEME.cyan}
          strokeWidth='2'
        />
      </Svg>
    </View>
  );
}
