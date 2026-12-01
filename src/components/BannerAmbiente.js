// Visible on every screen while the build is not an explicit production build (see src/services/ambiente.js).
// It shows the API host the app talks to, and turns red when a non-production build points at the production API.
// Overlay only: pointerEvents none, so it never blocks a tap.
import React from 'react';
import { View, Text } from 'react-native';
import Constants from 'expo-constants';
import { API_URL, APP_ENV } from '../constants';
import { infoAmbiente } from '../services/ambiente';

export default function BannerAmbiente() {
  const i = infoAmbiente(APP_ENV, API_URL);
  if (!i.visible) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityLabel={i.texto}
      style={{
        position: 'absolute', top: Constants.statusBarHeight || 0, left: 0, right: 0,
        zIndex: 999, elevation: 999, paddingVertical: 2, alignItems: 'center',
        backgroundColor: i.alerta ? '#b00020' : '#7c3aed',
      }}
    >
      <Text numberOfLines={1} style={{ color: '#fff', fontSize: 10, fontWeight: '700', letterSpacing: 0.5 }}>
        {i.texto}
      </Text>
    </View>
  );
}
