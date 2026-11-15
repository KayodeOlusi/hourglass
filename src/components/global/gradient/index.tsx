import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { gradients } from '@/theme';

// Fills its parent (position it inside a View with overflow hidden and a border radius). The Svg sits in
// an absolutely-filled View: given only percentage sizes, an absolutely positioned Svg falls back to
// its 300×150 default.
function Fill({ children }: { children: React.ReactNode }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        {children}
      </Svg>
    </View>
  );
}

// Navy card with a blue glow top-left and a gold glow top-right (Up next card, event header).
function HeroGradient() {
  const id = useId().replace(/:/g, '');
  const { from, to, glow, gold } = gradients.hero;
  return (
    <Fill>
      <Defs>
        <LinearGradient id={`${id}base`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
        <RadialGradient id={`${id}blue`} cx="0.12" cy="0.08" rx="1.1" ry="0.8" fx="0.12" fy="0.08">
          <Stop offset="0" stopColor={glow} stopOpacity={1} />
          <Stop offset="0.55" stopColor={glow} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id={`${id}gold`} cx="0.96" cy="0.22" rx="0.9" ry="0.9" fx="0.96" fy="0.22">
          <Stop offset="0" stopColor={gold} stopOpacity={1} />
          <Stop offset="0.48" stopColor={gold} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id}base)`} />
      <Rect width="100%" height="100%" fill={`url(#${id}blue)`} />
      <Rect width="100%" height="100%" fill={`url(#${id}gold)`} />
    </Fill>
  );
}

// Diagonal two-stop gradient: gold accents (FAB, Join, AI tiles), the navy AI card, or the avatar ring.
function LinearFill({ tone = 'gold' }: { tone?: 'gold' | 'aiCard' | 'ring' }) {
  const id = useId().replace(/:/g, '');
  const { from, to } = gradients[tone];
  return (
    <Fill>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Fill>
  );
}

export { Fill as SvgFill, HeroGradient, LinearFill };
