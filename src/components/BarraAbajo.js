// Bottom bar, the same for the barber and the admin: all the tabs in view, within the thumb's reach, above the phone's own bar or line.
// It floats: what scrolls fades out before it gets under the glass, so no text is ever seen through it.
import React, { useState } from 'react';
import { View, TouchableOpacity, Animated } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { COLORS, Text, hoja, tono, mezcla } from '../tema';
import { LUZ } from '../tema/luz';
import Vidrio from './Vidrio';
import { Resplandor, useDeslizar } from './Ambiente';

export const BAJO_BARRA = 84;   // what a screen adds at its end, so its last row can be scrolled above the bar
const FOCO = 118;
// Where a tab is, from 0 (left) to 1 (right): the light goes there.
export const lugarDe = (tabs, id) => (Math.max(0, tabs.findIndex((t) => t.id === id)) + 0.5) / tabs.length;

export default function BarraAbajo({ tabs, activa, onIr, avisos = {} }) {
  const [centros, setCentros] = useState({});
  const [ancho, setAncho] = useState(336);
  const x = useDeslizar((centros[activa] ?? lugarDe(tabs, activa) * ancho) - FOCO / 2);
  const base = mezcla('bg', 'ok', LUZ.menta * 0.62);   // the light that the App has at this height
  return (
    <SafeAreaView edges={['bottom']} style={s.lugar} pointerEvents="box-none">
      <LinearGradient colors={[tono(base, 0), base]} style={s.funde} pointerEvents="none" />
      <View style={[s.fondo, { backgroundColor: base }]} pointerEvents="none" />
      <Vidrio radio={26} cuerpo={0.35} style={s.nav}>
        <View style={s.luz} pointerEvents="none">
          <Animated.View style={{ transform: [{ translateX: x }] }}><Resplandor color="gold" lado={FOCO} fuerza={LUZ.barra} style={{ top: -FOCO * 0.4 }} /></Animated.View>
        </View>
        <View style={s.fila} accessibilityRole="tablist" onLayout={(e) => setAncho(e.nativeEvent.layout.width)}>
          {tabs.map((t) => {
            const on = activa === t.id;
            const n = avisos[t.id] || 0;
            return (
              <TouchableOpacity key={t.id} style={s.navBtn} onPress={() => onIr(t.id)} activeOpacity={0.7}
                onLayout={(e) => { const { x: izq, width } = e.nativeEvent.layout; setCentros((c) => ({ ...c, [t.id]: izq + width / 2 })); }}
                accessibilityRole="tab" accessibilityLabel={(t.accesible || t.label) + (n ? ', ' + n + (n === 1 ? ' aviso' : ' avisos') : '')}
                accessibilityState={{ selected: on }}>
                <View style={s.navIco}>
                  <Feather name={t.icon} size={22} color={on ? COLORS.gold2 : COLORS.text3} />
                  {n > 0 && <View style={s.aviso}><Text style={s.avisoTxt} maxFontSizeMultiplier={1}>{n}</Text></View>}
                </View>
                {/* The label may grow with the phone's text size, but only as far as the five still fit in one line */}
                <Text style={[s.navLabel, on && s.navLabelOn]} numberOfLines={1} maxFontSizeMultiplier={1.1}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </Vidrio>
    </SafeAreaView>
  );
}

const s = hoja(() => ({
  lugar:    { position: 'absolute', left: 0, right: 0, bottom: 0 },
  funde:    { position: 'absolute', left: 0, right: 0, top: -30, height: 34 },
  fondo:    { position: 'absolute', left: 0, right: 0, bottom: 0, top: 4 },
  nav:      { marginHorizontal: 8, marginBottom: 8 },
  luz:      { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden', borderRadius: 26 },
  fila:     { flexDirection: 'row', paddingHorizontal: 2 },
  // as wide as its label needs, and the rest shared: "Evaluación" gets more room than "Más"
  navBtn:   { flexGrow: 1, flexShrink: 1, minWidth: 48, minHeight: 58, alignItems: 'center', justifyContent: 'center', paddingTop: 7, paddingBottom: 7 },
  navIco:   { width: 52, height: 26, alignItems: 'center', justifyContent: 'center' },
  navLabel: { fontSize: 13, color: COLORS.text3, marginTop: 2, fontFamily: 'Montserrat_500Medium' },
  navLabelOn: { color: COLORS.gold2, fontFamily: 'Montserrat_700Bold' },
  aviso:    { position: 'absolute', top: -4, right: 2, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center' },
  avisoTxt: { fontSize: 13, color: COLORS.sobre, fontFamily: 'Montserrat_700Bold' },
}));
