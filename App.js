import React, { useState, useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { View, Image, TouchableOpacity, StyleSheet, Platform, ActivityIndicator, Alert, AppState } from 'react-native';
import { Text, hoja, tono, legible, temaActual, alCambiarTema } from './src/tema';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Feather } from '@expo/vector-icons';
import { useFonts,
  Montserrat_400Regular,
  Montserrat_500Medium,
  Montserrat_700Bold,
} from '@expo-google-fonts/montserrat';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import { borrarCache } from './src/services/evaluacionCache';
import Constants from 'expo-constants';
import { API_URL, IS_STAGING, COLORS } from './src/constants';
import { loadCachedBarberos } from './src/hooks/useBarberos';
import { registrarWidget, actualizarWidget } from './src/widget';
import LoginScreen       from './src/screens/LoginScreen';
import { onSesionExpirada, fetchAutenticado } from './src/services/api';
import SetupPinScreen    from './src/screens/SetupPinScreen';
import HoyScreen         from './src/screens/HoyScreen';
import RegistrarScreen   from './src/screens/RegistrarScreen';
import MesScreen         from './src/screens/MesScreen';
import ProgresoScreen    from './src/screens/ProgresoScreen';
import LiquidacionScreen from './src/screens/LiquidacionScreen';
import ConfigScreen      from './src/screens/ConfigScreen';
import AdminScreen       from './src/screens/AdminScreen';
import SocioScreen       from './src/screens/SocioScreen';
import TendenciasScreen  from './src/screens/TendenciasScreen';
import AvatarScreen      from './src/screens/AvatarScreen';
import ColaScreen        from './src/screens/ColaScreen';

// ─── CATÁLOGO/META: GET /config/negocio ────────────────────────
// Mapea la respuesta del servidor al formato local {id, nom, precio} usado
// por RegistrarScreen/PaymentSheet/AdminScreen, y agrega 'custom' (Especial…)
// — una opción de UI local sin equivalente en el catálogo del servidor.
function mapServiciosDesdeServidor(servicios) {
  return [
    ...servicios.map(s => ({ id: s.servicio_id, nom: s.nombre_canonico, precio: s.precio_activo })),
    { id: 'custom', nom: 'Especial…', precio: 0 },
  ];
}
const CATALOGO_CACHE_KEY = 'bp_catalogo_cache_v1';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge:  false,
  }),
});

// Home screen widget (Android, admin's phone): the background handler must exist as soon as the bundle loads.
registrarWidget();

const TABS_BARBERO = [
  { id: 'hoy',        label: 'Hoy',       icon: 'scissors'    },
  { id: 'cola',       label: 'Cola',      icon: 'users'       },
  { id: 'registrar',  label: 'Nuevo',     icon: 'plus-circle' },
  { id: 'mes',        label: 'Mi Mes',    icon: 'bar-chart-2' },
  { id: 'tendencias', label: 'Tend.',     accesible: 'Tendencias', icon: 'trending-up' },
  { id: 'cobrar',     label: 'Cobrar',    icon: 'dollar-sign' },
  { id: 'config',     label: 'Perfil',    accesible: 'Mi perfil',  icon: 'user'        },
];

async function registrarPushToken(bid) {
  const log = ['bid: ' + bid, 'OS: ' + Platform.OS, 'isDevice: ' + Device.isDevice];
  try {
    if (Platform.OS === 'web') {
      console.log('[PUSH]', log.join(' | ') + ' → ABORT: web');
      return;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'BarberPilot',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: COLORS.gold,
        sound: 'default',
      });
      log.push('canal: ok');
    }

    const { status: existing } = await Notifications.getPermissionsAsync();
    log.push('perm existente: ' + existing);

    let finalStatus = existing;
    if (existing !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
      log.push('nuevo perm: ' + finalStatus);
    }

    if (finalStatus !== 'granted') {
      console.log('[PUSH]', log.join(' | ') + ' → ABORT: permiso denegado');
      return;
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.manifest2?.extra?.expoClient?.extra?.eas?.projectId ??
      Constants.manifest?.extra?.eas?.projectId;

    log.push('projectId: ' + (projectId ? projectId.slice(0, 8) + '...' : 'NONE'));

    if (!projectId) {
      console.log('[PUSH]', log.join(' | ') + ' → ABORT: sin projectId');
      return;
    }

    log.push('obteniendo token...');
    const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
    const token = tokenData?.data;
    log.push('token: ' + (token ? token.slice(0, 25) + '...' : 'VACÍO'));

    if (!token) {
      console.log('[PUSH]', log.join(' | ') + ' → ABORT: token vacío');
      return;
    }

    log.push('enviando al API...');
    // Sent WITH the session token (security step 0b): the API only saves a token for a logged-in user,
    // and a barber only for their own bid.
    const response = await fetchAutenticado(
      '/push/token',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bid, token }),
      }
    );
    const data = await response.json();
    log.push('api: ' + JSON.stringify(data));

    console.log(data.ok ? '[PUSH ✅]' : '[PUSH ❌]', log.join(' | '));

  } catch (error) {
    console.error('[PUSH ERROR]', log.join(' | '), 'ERROR:', error.message);
  }
}

// Leaving the session is asked first: the button is one tap away from everything else.
function BotonSalir({ onSalir }) {
  return (
    <TouchableOpacity style={s.logoutBtn} accessibilityRole="button" accessibilityLabel="Cerrar sesión"
      onPress={() => Alert.alert('Cerrar sesión', '¿Seguro que quieres salir?', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Salir', style: 'destructive', onPress: onSalir },
      ])}>
      <Feather name="log-out" size={22} color={COLORS.text2} />
    </TouchableOpacity>
  );
}

export default function App() {
  const [usuario,      setUsuario]      = useState(null);
  const [pinAdminInicial, setPinAdminInicial] = useState(false);
  const [setupPin,     setSetupPin]     = useState(null); // { perfil, loginPin } when pin_set=false
  const [authReady,    setAuthReady]    = useState(false);
  const [tab,          setTab]          = useState('hoy');
  const [showAvatar,   setShowAvatar]   = useState(false);
  // Catálogo de servicios + meta desde GET /config/negocio. cargando=true
  // hasta que el PRIMER intento de fetch desde el lanzamiento de la app se
  // resuelve (éxito o fracaso) — RegistrarScreen/PaymentSheet/AdminScreen
  // bloquean su botón de envío mientras esto sea true. Una vez resuelto,
  // el envío funciona igual aunque haya fallado (usando caché/fallback),
  // acompañado del banner de desactualizado si error=true.
  const [catalogo, setCatalogo] = useState({
    servicios: null, meta: null, calendario: null,
    cargando: true, cargado: false, error: false, actualizadoEn: null,
  });
  // The theme is the key of the screens: changing it draws them again with the other palette (App keeps the session and the open tab).
  const [tema, setTema] = useState(temaActual());
  useEffect(() => alCambiarTema((t) => { setTema(t); actualizarWidget({ forzar: true }); }), []);   // the widget follows the App's colors
  const estiloBarra = tema === 'oscura' ? 'light' : 'dark';
  const [avatarEmoji,  setAvatarEmoji]  = useState(null);
  const [avatarImage,  setAvatarImage]  = useState(null);

  const [fontsLoaded] = useFonts({
    Montserrat_400Regular,
    Montserrat_500Medium,
    Montserrat_700Bold,
  });

  // 3E — JWT session restore on mount
  useEffect(() => {
    (async () => {
      try {
        const token = await SecureStore.getItemAsync('bp_auth_token');
        if (token) {
          // Same 10s timeout convention as services/api.js's apiFetch() —
          // this bare fetch previously had none, which could hang the
          // loading spinner indefinitely if the request stalled instead of
          // erroring cleanly (confirmed root cause of a real incident).
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 10000);
          let res;
          try {
            res = await fetch(`${API_URL}/api/v2/auth/me`, {
              headers: { 'Authorization': `Bearer ${token}` },
              signal: controller.signal,
            });
          } finally {
            clearTimeout(timeout);
          }
          const json = await res.json();
          if (res.ok && json.ok) {
            // Same cache LoginScreen's useBarberos() writes to — picks up
            // the real cosmetic values (color/letra) for any barbero,
            // not just the four that used to be hardcoded here. Falls back
            // to a plain default built straight from the API response if
            // the cache is empty too (e.g. truly first-ever launch).
            const cached = await loadCachedBarberos();
            const perfil = (cached && cached.find(b => b.bid === json.bid)) || {
              bid: json.bid, nombre: json.bnom, rol: json.role,
              color: COLORS.gold, letra: json.bnom?.[0] || '?',
            };
            if (!json.pin_set) {
              setSetupPin({ perfil, loginPin: null });
            } else {
              setUsuario(perfil);
            }
          } else {
            await SecureStore.deleteItemAsync('bp_auth_token');
          }
        }
      } catch { /* network error or timeout — stay on LoginScreen, token untouched */ }
      setAuthReady(true);
    })();
  }, []);

  // Home screen widget: fresh data each time the App comes to the front (does nothing where there is no widget).
  useEffect(() => {
    actualizarWidget();
    const sub = AppState.addEventListener('change', (e) => { if (e === 'active') actualizarWidget(); });
    return () => sub.remove();
  }, []);

  // Navegar a Agenda cuando el barbero toca la notificación de nueva cita
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data;
      if (data?.screen === 'Agenda') setTab('cola');
    });
    return () => sub.remove();
  }, []);

  // Registrar push token + cargar avatar cuando un barbero/admin hace login
  useEffect(() => {
    if (!usuario?.bid) return;
    if (usuario.rol === 'barbero' || usuario.rol === 'admin') registrarPushToken(usuario.bid);
    // Cargar avatar del servidor; fallback a SecureStore si sin red
    fetch(API_URL + '/barbero/' + usuario.bid + '/avatar')
      .then(r => r.json())
      .then(json => {
        if (json.ok && json.imagen) {
          setAvatarImage('data:' + (json.mime_type || 'image/jpeg') + ';base64,' + json.imagen);
          setAvatarEmoji(null);
        } else {
          SecureStore.getItemAsync(`bp_avatar_${usuario.bid}`)
            .then(em => { if (em) setAvatarEmoji(em); })
            .catch(() => {});
        }
      })
      .catch(() => {
        SecureStore.getItemAsync(`bp_avatar_${usuario.bid}`)
          .then(em => { if (em) setAvatarEmoji(em); })
          .catch(() => {});
      });

    // Catálogo de servicios + meta (GET /config/negocio) — una vez por login/
    // lanzamiento de la app, no por cada visita a una pantalla, ya que este
    // efecto solo corre cuando cambia la identidad de `usuario`. Requiere
    // requirePanelOrBarberAuth en el backend — bp_auth_token (login de
    // barbero) funciona igual que un JWT de panel_users.
    // Stale-while-revalidate: usa caché local de inmediato para pintar rápido
    // (sin bloquear el botón de envío), luego intenta refrescar desde el
    // servidor. Solo la RESOLUCIÓN del fetch en vivo (éxito o fracaso) baja
    // `cargando` a false — nunca el uso de caché por sí solo.
    (async () => {
      let usedCache = false;
      try {
        const cachedRaw = await SecureStore.getItemAsync(CATALOGO_CACHE_KEY);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw);
          if (Array.isArray(cached.servicios) && cached.servicios.length > 0) {
            setCatalogo(c => ({
              ...c,
              servicios: mapServiciosDesdeServidor(cached.servicios),
              meta: cached.meta || null,
              calendario: cached.calendario || null,
              metodosPago: Array.isArray(cached.metodos_pago) ? cached.metodos_pago : null,
              actualizadoEn: cached.fecha || null,
            }));
            usedCache = true;
          }
        }
      } catch { /* caché corrupta — se ignora */ }

      try {
        const token = await SecureStore.getItemAsync('bp_auth_token');
        if (!token) throw new Error('sin token');
        // No ?tenant= query param: tenant_id is resolved server-side from the
        // JWT claim only (see the 2026-07-13 cross-tenant fix) — a query
        // string tenant override is intentionally ignored by the backend now,
        // not just unnecessary here.
        const res = await fetch(`${API_URL}/config/negocio`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (!data.ok || !Array.isArray(data.servicios) || data.servicios.length === 0) {
          throw new Error('respuesta inesperada');
        }
        const nowIso = new Date().toISOString();
        setCatalogo({
          servicios: mapServiciosDesdeServidor(data.servicios),
          meta: data.meta || null,
          calendario: data.calendario || null,
          metodosPago: Array.isArray(data.metodos_pago) ? data.metodos_pago : null,
          cargando: false, cargado: true, error: false,
          actualizadoEn: nowIso,
        });
        SecureStore.setItemAsync(CATALOGO_CACHE_KEY, JSON.stringify({
          servicios: data.servicios, meta: data.meta, calendario: data.calendario, metodos_pago: data.metodos_pago, fecha: nowIso,
        })).catch(() => {});
      } catch (e) {
        // Fetch resuelto (con error) — desbloquea el envío igual, usando
        // caché/fallback, pero deja error=true para el banner visible.
        setCatalogo(c => ({ ...c, cargando: false, cargado: c.cargado || usedCache, error: true }));
      }
    })();
  }, [usuario]);

  // Any authenticated call that gets 401 (session gone or expired) sends the user back to login.
  // An admin lands on the PIN step; a barber lands on the normal profile list.
  useEffect(() => onSesionExpirada(() => {
    setPinAdminInicial(usuario?.rol === 'admin');
    logout();
  }), [usuario]);

  // Called by LoginScreen after successful /api/v2/auth/login
  const handleLogin = ({ perfil, requireSetupPin, loginPin }) => {
    setPinAdminInicial(false);
    if (requireSetupPin) {
      setSetupPin({ perfil, loginPin });
    } else {
      setUsuario(perfil);
    }
  };

  const logout = async () => {
    try {
      await SecureStore.deleteItemAsync('bp_auth_token');
    } catch {}
    // the barber's own evaluation stays on this device only while signed in
    if (usuario?.bid) borrarCache(usuario.bid);
    setUsuario(null);
    setSetupPin(null);
    setTab('hoy');
    setAvatarImage(null);
    setAvatarEmoji(null);
  };

  if (!fontsLoaded || !authReady) {
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={COLORS.gold} size="small" />
      </View>
    );
  }

  // 3G — SetupPin screen (pin_set=false after login or session restore)
  if (setupPin) {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style={estiloBarra} />
        <SetupPinScreen
          perfil={setupPin.perfil}
          loginPin={setupPin.loginPin}
          onDone={() => { setUsuario(setupPin.perfil); setSetupPin(null); }}
        />
      </GestureHandlerRootView>
    );
  }

  if (!usuario) {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style={estiloBarra} />
        <LoginScreen onLogin={handleLogin} pinAdminInicial={pinAdminInicial} />
      </GestureHandlerRootView>
    );
  }

  // ADMIN
  if (usuario.rol === 'admin') {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style={estiloBarra} />
        <SafeAreaProvider>
          <SafeAreaView style={s.safe} edges={['top']}>
            <View style={s.header}>
              <View style={[s.avatarSm, { backgroundColor: tono(legible(usuario.color), 0.14) }]}>
                <Text style={[s.avatarLetra, { color: legible(usuario.color), fontSize: 17 }]}>⚡</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.hdrName}>Administrador</Text>
                <Text style={s.hdrSub}>Salón Men, acceso total</Text>
              </View>
              <BotonSalir onSalir={logout} />
            </View>
            <AdminScreen key={tema} onLogout={logout} catalogo={catalogo} />
          </SafeAreaView>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );
  }

  // SOCIO
  if (usuario.rol === 'socio') {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style={estiloBarra} />
        <SafeAreaProvider>
          <SafeAreaView style={s.safe} edges={['top']}>
            <View style={s.header}>
              <View style={[s.avatarSm, { backgroundColor: tono(legible(usuario.color), 0.14) }]}>
                <Text style={[s.avatarLetra, { color: legible(usuario.color), fontSize: 17 }]}>👁</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.hdrName}>{usuario.nombre}</Text>
                <Text style={s.hdrSub}>Salón Men, solo lectura</Text>
              </View>
              <BotonSalir onSalir={logout} />
            </View>
            <SocioScreen key={tema} />
          </SafeAreaView>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );
  }

  // BARBERO
  const renderScreen = () => {
    switch (tab) {
      case 'hoy':        return <HoyScreen        barbero={usuario} catalogo={catalogo} />;
      case 'cola':       return <ColaScreen        barbero={usuario} catalogo={catalogo} />;
      case 'registrar':  return <RegistrarScreen   barbero={usuario} catalogo={catalogo} />;
      case 'mes':        return <MesScreen         barbero={usuario} catalogo={catalogo} />;
      case 'tendencias': return <TendenciasScreen  barbero={usuario} />;
      case 'cobrar':     return <LiquidacionScreen barbero={usuario} catalogo={catalogo} />;
      case 'config':     return <ConfigScreen      barbero={usuario} onLogout={logout} catalogo={catalogo} />;
      default:           return <HoyScreen         barbero={usuario} catalogo={catalogo} />;
    }
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style={estiloBarra} />
      <SafeAreaProvider>
        <SafeAreaView style={s.safe} edges={['top']}>
          <View style={s.header}>
            <TouchableOpacity onPress={() => setShowAvatar(true)} accessibilityRole="button" accessibilityLabel="Cambiar tu foto">
              <View style={[s.avatarSm, { backgroundColor: tono(legible(usuario.color), 0.14) }]}>
                {avatarImage
                  ? <Image source={{ uri: avatarImage }} style={s.avatarImg} />
                  : <Text style={[s.avatarLetra, { color: legible(usuario.color) }]}>
                      {avatarEmoji || usuario.letra}
                    </Text>
                }
              </View>
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={s.hdrName}>{usuario.nombre}</Text>
              <Text style={s.hdrSub}>Salón Men</Text>
            </View>
            <BotonSalir onSalir={logout} />
          </View>
          {IS_STAGING && (
            <View style={s.stagingBanner}>
              <Text style={s.stagingBannerTxt}>STAGING — datos sinteticos</Text>
            </View>
          )}
          {catalogo.error && (
            <View style={s.staleBanner}>
              <Text style={s.staleBannerTxt}>
                {catalogo.actualizadoEn
                  ? '⚠ Precios desactualizados desde ' + new Date(catalogo.actualizadoEn).toLocaleString('es-CL') + ' — sin conexión al servidor'
                  : '⚠ Precios desactualizados — sin conexión al servidor todavía'}
              </Text>
            </View>
          )}
          <View key={tema} style={{ flex: 1 }}>{renderScreen()}</View>

          {/* Modal Avatar */}
          {showAvatar && (
            <View style={StyleSheet.absoluteFillObject}>
              <AvatarScreen
                barbero={{...usuario, letra: avatarEmoji || usuario.letra}}
                avatarImage={avatarImage}
                onClose={(result) => {
                  if (result?.type === 'emoji') setAvatarEmoji(result.emoji);
                  setShowAvatar(false);
                }} />
            </View>
          )}

          <SafeAreaView edges={['bottom']} style={s.nav}>
            {TABS_BARBERO.map(t => {
              const active = tab === t.id;
              const color = active ? COLORS.gold : COLORS.text3;
              return (
                <TouchableOpacity key={t.id} style={s.navBtn}
                  onPress={() => setTab(t.id)} activeOpacity={0.7}
                  accessibilityRole="tab" accessibilityLabel={t.accesible || t.label}
                  accessibilityState={{ selected: active }}>
                  {active && <View style={[s.navBar, { backgroundColor: COLORS.gold }]} />}
                  <Feather name={t.icon} size={20} color={color} />
                  <Text style={[s.navLabel, active && { color: COLORS.gold, fontFamily: 'Montserrat_700Bold' }]} numberOfLines={1}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </SafeAreaView>
        </SafeAreaView>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const s = hoja(() => ({
  safe:     { flex: 1, backgroundColor: COLORS.barra },   // the strip under the clock belongs to the header
  header:   { flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: COLORS.barra, borderBottomWidth: 1,
    borderBottomColor: COLORS.border, paddingHorizontal: 18, paddingVertical: 12 },
  avatarSm:  { width: 48, height: 48, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    borderWidth: 1, borderColor: tono('gold', 0.3) },
  avatarImg:  { width: 48, height: 48, borderRadius: 24 },
  avatarLetra:{ fontSize: 17, fontFamily: 'Montserrat_700Bold' },
  hdrName:  { fontSize: 20, color: COLORS.text, fontFamily: 'Montserrat_700Bold' },
  hdrSub:   { fontSize: 13, color: COLORS.gold, marginTop: 1, fontFamily: 'Montserrat_400Regular' },
  logoutBtn:{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', marginRight: -8 },
  nav:      { backgroundColor: COLORS.barra, borderTopWidth: 1,
    borderTopColor: COLORS.border, flexDirection: 'row' },
  navBtn:   { flex: 1, alignItems: 'center', paddingTop: 10, paddingBottom: 6, paddingHorizontal: 2,
    position: 'relative' },
  navBar:   { position: 'absolute', top: 0, left: '25%', right: '25%',
    height: 2, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  // no uppercase, no wide spacing; 13 is the smallest text in the App; no fixed height (the label may need the room for font scale)
  navLabel: { fontSize: 13, color: COLORS.text3, marginTop: 4, fontFamily: 'Montserrat_500Medium' },
  stagingBanner:    { backgroundColor: '#7c3aed', paddingVertical: 3, alignItems: 'center' },
  stagingBannerTxt: { color: '#ffffff', fontSize: 13, fontFamily: 'Montserrat_700Bold' },
  staleBanner:      { backgroundColor: COLORS.oroFondo, paddingVertical: 5, paddingHorizontal: 12, alignItems: 'center' },
  staleBannerTxt:   { color: COLORS.oro, fontSize: 13, fontFamily: 'Montserrat_500Medium',
    textAlign: 'center' },
}));
