import React, { useState, useEffect, useRef, useCallback } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { View, Image, Platform, ActivityIndicator, AppState, TouchableOpacity } from 'react-native';
import { Text, hoja, tono, legible, mezcla } from './src/tema';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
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
import { registrarWidget, actualizarWidget, alSalirDeLaApp, registrarAvisos } from './src/widget';
import { esAvisoSilencioso } from './src/widget/ritmo';
import LoginScreen       from './src/screens/LoginScreen';
import { onSesionExpirada, fetchAutenticado } from './src/services/api';
import SetupPinScreen    from './src/screens/SetupPinScreen';
import GananciasScreen   from './src/screens/GananciasScreen';
import RegistrarScreen   from './src/screens/RegistrarScreen';
import ConfigScreen      from './src/screens/ConfigScreen';
import AdminScreen       from './src/screens/AdminScreen';
import SocioScreen       from './src/screens/SocioScreen';
import TendenciasScreen  from './src/screens/TendenciasScreen';
import ColaScreen        from './src/screens/ColaScreen';
import { useLocal }      from './src/hooks/useLocal';
import { lineaLocal }    from './src/services/local';
import Ambiente from './src/components/Ambiente';
import BarraAbajo, { lugarDe } from './src/components/BarraAbajo';
import BotonSalir        from './src/components/BotonSalir';
import CambiarPin        from './src/components/CambiarPin';
import MisProductos      from './src/components/MisProductos';
import LimiteEvaluacion  from './src/components/LimiteEvaluacion';
import MiEvaluacion      from './src/components/MiEvaluacion';
import Volver            from './src/components/Volver';
import useAtras          from './src/hooks/useAtras';
import { mapa, pantallaDe, pestanaDe, atras } from './src/navegacion';
import { serviciosDesdeServidor, avisoCatalogo } from './src/services/catalogo';

const CATALOGO_CACHE_KEY = 'bp_catalogo_cache_v1';

Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const ver = !esAvisoSilencioso(n.request.content);   // the widget's notice only makes it read again: nothing to show
    return { shouldShowAlert: ver, shouldPlaySound: ver, shouldSetBadge: false };
  },
});

// Home screen widget (Android, admin's phone): the background handler must exist as soon as the bundle loads.
registrarWidget();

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

export default function App() {
  const [usuario,      setUsuario]      = useState(null);
  const local = useLocal();   // the shop's name, for the header
  const [pinAdminInicial, setPinAdminInicial] = useState(false);
  const [setupPin,     setSetupPin]     = useState(null); // { perfil, loginPin } when pin_set=false
  const [authReady,    setAuthReady]    = useState(false);
  const [destino,      setDestino]      = useState(null);   // the screen asked for; null = the first tab of the role
  // Catálogo de servicios + meta desde GET /config/negocio. cargando=true
  // hasta que el PRIMER intento de fetch desde el lanzamiento de la app se
  // resuelve (éxito o fracaso) — RegistrarScreen/PaymentSheet/AdminScreen
  // bloquean su botón de envío mientras esto sea true. Una vez resuelto,
  // el envío funciona igual aunque haya fallado, con la última lista que mandó
  // el servidor (caché, con su fecha en el banner) o, sin ella, sin lista.
  const [catalogo, setCatalogo] = useState({
    servicios: null, meta: null, calendario: null,
    cargando: true, cargado: false, error: false, actualizadoEn: null,
  });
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

  // The widget's notices: the server learns where to wake this phone up. Tried again each time the App comes to the front until the
  // server accepts it (no network, or a server without this yet), then not again until the App restarts.
  useEffect(() => {
    if (usuario?.rol !== 'admin') return;
    registrarAvisos();
    const sub = AppState.addEventListener('change', (e) => { if (e === 'active') registrarAvisos(); });
    return () => sub.remove();
  }, [usuario?.rol]);

  // Home screen widget: fresh data each time the App comes to the front or goes to the back (does nothing where there is no widget).
  useEffect(() => {
    actualizarWidget();
    const sub = AppState.addEventListener('change', (e) => { if (e === 'active') actualizarWidget(); else if (e === 'background') alSalirDeLaApp(); });
    return () => sub.remove();
  }, []);

  // Navegar a Agenda cuando el barbero toca la notificación de nueva cita
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data;
      // admin: the Agenda tab; a barber has no such tab and lands on his first one, which has today's appointments
      if (data?.screen === 'Agenda') setDestino('agenda');
    });
    return () => sub.remove();
  }, []);

  // GET /config/negocio: services, prices, goal and payment methods. Shows the copy at once, then asks the server.
  const pedidoCatalogo = useRef(0);   // only the newest request writes: another tap or another user starts a new one
  const cargarCatalogo = useCallback(async () => {
    const pedido = ++pedidoCatalogo.current;
    const vigente = () => pedido === pedidoCatalogo.current;
    let usedCache = false;
    try {
      const cachedRaw = await SecureStore.getItemAsync(CATALOGO_CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (vigente() && Array.isArray(cached.servicios) && cached.servicios.length > 0) {
          setCatalogo(c => ({
            ...c,
            servicios: serviciosDesdeServidor(cached.servicios),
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
      if (!vigente()) return;
      const nowIso = new Date().toISOString();
      setCatalogo({
        servicios: serviciosDesdeServidor(data.servicios),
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
      // Fetch resuelto (con error) — desbloquea el envío igual, con la copia
      // si la hay, pero deja error=true para el banner visible.
      if (vigente()) setCatalogo(c => ({ ...c, cargando: false, cargado: c.cargado || usedCache, error: true }));
    }
  }, []);

  // Without the server's list, coming back to the app asks again.
  useEffect(() => {
    if (!usuario || !catalogo.error) return;
    const sub = AppState.addEventListener('change', (e) => { if (e === 'active') cargarCatalogo(); });
    return () => sub.remove();
  }, [usuario, catalogo.error, cargarCatalogo]);

  // Registrar push token + cargar avatar cuando un barbero/admin hace login
  useEffect(() => {
    if (!usuario?.bid) return;
    if (usuario.rol === 'barbero' || usuario.rol === 'admin') registrarPushToken(usuario.bid);
    // The photo is set by the administrator in the panel. Without one, a drawing chosen on this phone before Dec 29 2026 still shows.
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
    cargarCatalogo();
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
    setDestino(null);
    setAvatarImage(null);
    setAvatarEmoji(null);
  };

  const rolNav = !usuario || usuario.rol === 'socio' ? null : usuario.rol === 'admin' ? 'admin' : 'barbero';
  const nav = rolNav && mapa(rolNav);
  const pantalla = nav && pantallaDe(nav, destino);
  const volver = () => {
    const a = nav && !setupPin ? atras(nav, pantalla) : null;
    if (a) setDestino(a);
    return !!a;
  };
  useAtras(volver);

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
        <StatusBar style="light" />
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
        <StatusBar style="light" />
        <LoginScreen onLogin={handleLogin} pinAdminInicial={pinAdminInicial} />
      </GestureHandlerRootView>
    );
  }

  // Shown to the admin and to the barbers, under the header.
  const textoAviso = avisoCatalogo(catalogo);
  const avisoLista = textoAviso && (
    <TouchableOpacity style={s.staleBanner} onPress={cargarCatalogo} accessibilityRole="button">
      <Text style={s.staleBannerTxt}>⚠ {textoAviso}</Text>
    </TouchableOpacity>
  );

  // ADMIN
  if (usuario.rol === 'admin') {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style="light" />
        <SafeAreaProvider>
          <SafeAreaView style={s.safeLuz} edges={['top']}>
            <Ambiente lugar={lugarDe(nav.tabs, pestanaDe(nav, pantalla))} />
            <View style={s.headerLuz}>
              <View style={[s.avatarSm, { backgroundColor: mezcla('s1', legible(usuario.color), 0.14) }]}>
                <Text style={[s.avatarLetra, { color: legible(usuario.color), fontSize: 17 }]}>⚡</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.hdrName}>Administrador</Text>
                <Text style={s.hdrSub}>{lineaLocal(local, 'acceso total')}</Text>
              </View>
            </View>
            {avisoLista}
            <AdminScreen pantalla={pantalla} onIr={setDestino} onLogout={logout} catalogo={catalogo} />
          </SafeAreaView>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );
  }

  // SOCIO
  if (usuario.rol === 'socio') {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style="light" />
        <SafeAreaProvider>
          <SafeAreaView style={s.safe} edges={['top']}>
            <View style={s.header}>
              <View style={[s.avatarSm, { backgroundColor: tono(legible(usuario.color), 0.14) }]}>
                <Text style={[s.avatarLetra, { color: legible(usuario.color), fontSize: 17 }]}>👁</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.hdrName}>{usuario.nombre}</Text>
                <Text style={s.hdrSub}>{lineaLocal(local, 'solo lectura')}</Text>
              </View>
              <BotonSalir onSalir={logout} />
            </View>
            <SocioScreen />
          </SafeAreaView>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );
  }

  // BARBERO
  const dentro = nav.dentro[pantalla];
  // Mi evaluación is only for barber sessions (the master PIN never sees it)
  const tabs = nav.tabs.filter((t) => t.id !== 'evaluacion' || usuario.rol === 'barbero');
  const renderScreen = () => {
    switch (pantalla) {
      case 'tendencias': return <TendenciasScreen  barbero={usuario} />;
      case 'registrar':  return <RegistrarScreen   barbero={usuario} catalogo={catalogo} />;
      case 'evaluacion': return <LimiteEvaluacion><MiEvaluacion barbero={usuario} /></LimiteEvaluacion>;
      case 'perfil':     return <ConfigScreen      onLogout={logout} onPin={() => setDestino('pin')} onProductos={() => setDestino('productos')} />;
      case 'productos':  return <MisProductos />;
      case 'pin':        return <CambiarPin />;
      case 'ahora':      return <ColaScreen        barbero={usuario} catalogo={catalogo} local={local} onVerGanancias={() => setDestino('ganancias')} />;
      default:           return <GananciasScreen   barbero={usuario} catalogo={catalogo} onVerTendencias={() => setDestino('tendencias')} />;
    }
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="light" />
      <SafeAreaProvider>
        <SafeAreaView style={s.safeLuz} edges={['top']}>
            <Ambiente lugar={lugarDe(tabs, pestanaDe(nav, pantalla))} />
          <View style={s.headerLuz}>
            <View style={[s.avatarSm, { backgroundColor: mezcla('s1', legible(usuario.color), 0.14) }]}>
              {avatarImage
                ? <Image source={{ uri: avatarImage }} style={s.avatarImg} />
                : <Text style={[s.avatarLetra, { color: legible(usuario.color) }]}>
                    {avatarEmoji || usuario.letra}
                  </Text>
              }
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.hdrName}>{usuario.nombre}</Text>
              <Text style={s.hdrSub}>{lineaLocal(local)}</Text>
            </View>
          </View>
          {IS_STAGING && (
            <View style={s.stagingBanner}>
              <Text style={s.stagingBannerTxt}>STAGING — datos sinteticos</Text>
            </View>
          )}
          {avisoLista}
          <View style={{ flex: 1 }}>
            {dentro && <Volver titulo={dentro.titulo} onVolver={volver} />}
            {renderScreen()}
          </View>

          <BarraAbajo tabs={tabs} activa={pestanaDe(nav, pantalla)} onIr={setDestino} />
        </SafeAreaView>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const s = hoja(() => ({
  safe:     { flex: 1, backgroundColor: COLORS.barra },   // the strip under the clock belongs to the header
  safeLuz:  { flex: 1, backgroundColor: COLORS.bg },
  headerLuz:{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: tono('text', 0.1) },   // no box: the light falls on it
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
  stagingBanner:    { backgroundColor: '#7c3aed', paddingVertical: 3, alignItems: 'center' },
  stagingBannerTxt: { color: '#ffffff', fontSize: 13, fontFamily: 'Montserrat_700Bold' },
  staleBanner:      { backgroundColor: COLORS.oroFondo, minHeight: 48, justifyContent: 'center', paddingVertical: 5, paddingHorizontal: 12, alignItems: 'center' },
  staleBannerTxt:   { color: COLORS.oro, fontSize: 13, fontFamily: 'Montserrat_500Medium',
    textAlign: 'center' },
}));
