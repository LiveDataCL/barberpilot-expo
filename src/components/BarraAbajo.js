// Bottom bar, the same for the barber and the admin: all the tabs in view, within the thumb's reach, above the phone's own bar or line.
import React from 'react';
import { View, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { COLORS, Text, hoja, tono } from '../tema';

export default function BarraAbajo({ tabs, activa, onIr, avisos = {} }) {
  return (
    <SafeAreaView edges={['bottom']} style={s.nav} accessibilityRole="tablist">
      {tabs.map((t) => {
        const on = activa === t.id;
        const n = avisos[t.id] || 0;
        return (
          <TouchableOpacity key={t.id} style={s.navBtn} onPress={() => onIr(t.id)} activeOpacity={0.7}
            accessibilityRole="tab" accessibilityLabel={(t.accesible || t.label) + (n ? ', ' + n + (n === 1 ? ' aviso' : ' avisos') : '')}
            accessibilityState={{ selected: on }}>
            <View style={[s.navIco, on && s.navIcoOn]}>
              <Feather name={t.icon} size={22} color={on ? COLORS.gold : COLORS.text3} />
              {n > 0 && <View style={s.aviso}><Text style={s.avisoTxt} maxFontSizeMultiplier={1}>{n}</Text></View>}
            </View>
            {/* The label may grow with the phone's text size, but only as far as the five still fit in one line */}
            <Text style={[s.navLabel, on && s.navLabelOn]} numberOfLines={1} maxFontSizeMultiplier={1.1}>{t.label}</Text>
          </TouchableOpacity>
        );
      })}
    </SafeAreaView>
  );
}

const s = hoja(() => ({
  nav:      { backgroundColor: COLORS.barra, borderTopWidth: 1, borderTopColor: COLORS.border, flexDirection: 'row', paddingHorizontal: 2 },
  // as wide as its label needs, and the rest shared: "Evaluación" gets more room than "Más"
  navBtn:   { flexGrow: 1, flexShrink: 1, minWidth: 48, minHeight: 58, alignItems: 'center', justifyContent: 'center', paddingTop: 6, paddingBottom: 6 },
  navIco:   { width: 52, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  navIcoOn: { backgroundColor: tono('gold', 0.14) },
  navLabel: { fontSize: 13, color: COLORS.text3, marginTop: 2, fontFamily: 'Montserrat_500Medium' },
  navLabelOn: { color: COLORS.gold, fontFamily: 'Montserrat_700Bold' },
  aviso:    { position: 'absolute', top: -4, right: 2, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center' },
  avisoTxt: { fontSize: 13, color: COLORS.sobre, fontFamily: 'Montserrat_700Bold' },
}));
