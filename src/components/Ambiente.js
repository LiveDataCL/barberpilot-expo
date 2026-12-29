// The light behind the App: amber from above, mint from below. One small picture, tinted twice, so it costs about the same as an avatar.
// It is still. Only when the tab changes does it slide to the new one, once, and it stays put for whoever turned animations off on the phone.
import React, { useEffect, useRef } from 'react';
import { View, Image, Animated, AccessibilityInfo, useWindowDimensions } from 'react-native';
import { COLORS, hoja } from '../tema';
import { LUZ } from '../tema/luz';

const IMAGEN = require('../../assets/luz/luz.png');

export function Resplandor({ color, lado, alto = lado, fuerza, style }) {
  return <Image source={IMAGEN} resizeMode="stretch" style={[{ position: 'absolute', width: lado, height: alto, opacity: fuerza, tintColor: COLORS[color] }, style]} />;
}

// A value that slides to `destino` when it changes.
export function useDeslizar(destino) {
  const x = useRef(new Animated.Value(destino)).current;
  const primera = useRef(true);
  useEffect(() => {
    if (primera.current) { primera.current = false; return; }
    let sigue = true;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => true).then((quieto) => {
      if (!sigue) return;
      if (quieto) x.setValue(destino);
      else Animated.timing(x, { toValue: destino, duration: 700, useNativeDriver: true }).start();
    });
    return () => { sigue = false; };
  }, [destino]);
  return x;
}

export default function Ambiente({ lugar = 0.5 }) {
  const { width: w, height: h } = useWindowDimensions();
  const x = useDeslizar((lugar - 0.5) * w * 0.7);
  return (
    <View style={s.todo} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Resplandor color="gold" lado={w * 1.9} fuerza={LUZ.ambar} style={{ top: -w * 0.98, left: -w * 0.62 }} />
      <Animated.View style={{ position: 'absolute', top: h - w * 0.95, left: -w * 0.35, transform: [{ translateX: x }] }}>
        <Resplandor color="ok" lado={w * 1.7} fuerza={LUZ.menta} />
      </Animated.View>
    </View>
  );
}

const s = hoja(() => ({
  todo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
}));
