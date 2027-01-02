import React, { useState, useEffect, useRef } from 'react';
import {
  View, TouchableOpacity, Vibration, Animated, Dimensions, Image, ScrollView,
} from 'react-native';
import { Text, hoja, tono, legible } from '../tema';
import { LinearGradient } from 'expo-linear-gradient';
import * as SecureStore from 'expo-secure-store';
import * as Haptics from 'expo-haptics';
import * as LocalAuthentication from 'expo-local-authentication';
import { COLORS, ADMIN, SOCIOS, API_URL } from '../constants';
import { desbloquearAdmin, registrarDispositivoAdmin, hayRegistroLocal } from '../services/deviceAdmin';
import { useBarberos } from '../hooks/useBarberos';
import { useLocal } from '../hooks/useLocal';
import { siglas } from '../services/local';

const { width, height } = Dimensions.get('window');

// Admin PIN: 4 to 8 digits, submitted with the "Entrar" button (never auto-submitted). Other profiles keep 4 digits, auto-submit.
const PIN_MIN = 4;
const PIN_MAX_ADMIN = 8;

// Background of the login screen (one definition, used by both gradients below).
const fondoLogin = () => [COLORS.bg, COLORS.s3, COLORS.bg];

export default function LoginScreen({ onLogin, pinAdminInicial = false }) {
  const [step, setStep]       = useState('select');
  const [perfil, setPerfil]   = useState(null);
  const [pin, setPin]         = useState('');
  const [shake]               = useState(new Animated.Value(0));
  const [error, setError]     = useState(false);
  const [mensajeError, setMensajeError] = useState('PIN incorrecto');
  // Barber login: "Usar PIN maestro" switches the pad to the 4-8 digit mode with Entrar (the master PIN is 6 digits).
  const [usarMaestro, setUsarMaestro] = useState(false);
  const [bioDisponible, setBioDisponible] = useState(false);
  const [pinAviso, setPinAviso] = useState('');
  const [avatarImages, setAvatarImages]   = useState({});
  const { barberos, error: barberosError, retry: barberosRetry } = useBarberos();
  const local = useLocal();   // the shop's logo, and its name and place under it
  const [logoCaido, setLogoCaido] = useState(null);   // the image that did not load: its initials instead

  // Animaciones del logo
  const logoScale   = useState(new Animated.Value(0.55))[0];
  const logoOpacity = useState(new Animated.Value(0))[0];
  const logoGlow    = useState(new Animated.Value(1))[0];

  useEffect(() => {
    // Verificar biometría disponible
    LocalAuthentication.hasHardwareAsync().then(has => {
      if (has) LocalAuthentication.isEnrolledAsync().then(setBioDisponible);
    });
  }, []);

  // Animación del logo al montar
  useEffect(() => {
    Animated.parallel([
      Animated.spring(logoScale, {
        toValue: 1, friction: 5, tension: 60, useNativeDriver: true,
      }),
      Animated.timing(logoOpacity, {
        toValue: 1, duration: 500, useNativeDriver: true,
      }),
    ]).start(() => {
      // Pulso sutil continuo tras la entrada
      Animated.loop(
        Animated.sequence([
          Animated.timing(logoGlow, { toValue: 1.04, duration: 1800, useNativeDriver: true }),
          Animated.timing(logoGlow, { toValue: 1,    duration: 1800, useNativeDriver: true }),
        ])
      ).start();
    });

  }, []);

  // Cargar fotos y emojis de cada barbero — separate effect, re-runs
  // whenever the live/cached roster changes (it arrives asynchronously, so
  // it's often still empty on the very first render of the effect above).
  useEffect(() => {
    if (!barberos.length) return;
    let cancelled = false;
    (async () => {
      const imgs = {};
      await Promise.all(barberos.map(async (b) => {
        try {
          const r    = await fetch(`${API_URL}/barbero/${b.bid}/avatar`);
          const json = await r.json();
          if (json.ok && json.imagen) {
            imgs[b.bid] = 'data:' + (json.mime_type || 'image/jpeg') + ';base64,' + json.imagen;
            return;
          }
        } catch {}
        try {
          const em = await SecureStore.getItemAsync(`bp_avatar_${b.bid}`);
          if (em) imgs[b.bid] = em;
        } catch {}
      }));
      if (!cancelled) setAvatarImages(imgs);
    })();
    return () => { cancelled = true; };
  }, [barberos]);

  // After an expired session the admin lands directly on the PIN step (never inside the admin UI without a token).
  useEffect(() => {
    if (pinAdminInicial) {
      setPerfil(ADMIN); setPin(''); setError(false);
      setPinAviso('Tu sesión venció. Ingresa tu PIN de 6 dígitos.');
      setStep('pin');
    }
  }, [pinAdminInicial]);

  const seleccionarPerfil = async (p) => {
    setPerfil(p);
    setPin('');
    setError(false);
    setUsarMaestro(false);
    // Si es admin y hay biometría disponible, autenticar directamente
    if (p.rol === 'admin' && bioDisponible) {
      autenticarBiometria(p);
    } else {
      setStep('pin');
    }
  };

  // Fingerprint entry: the device token (read after the phone's biometric check) opens an admin session on the server.
  // Any other outcome asks for the PIN, with the reason. The master PIN is never used here.
  // One at a time: a second tap while the phone is asking for the finger does nothing.
  const verificando = useRef(false);
  const autenticarBiometria = async (p) => {
    if (verificando.current) return;
    verificando.current = true;
    let r;
    try { r = await desbloquearAdmin(); } catch { r = { estado: 'red' }; }
    if (r.estado !== 'ok') verificando.current = false;   // with 'ok' this screen goes away
    if (r.estado === 'ok') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onLogin({ perfil: p });
      return;
    }
    setPin(''); setError(false);
    if (r.estado === 'revocado') setPinAviso('La huella de este equipo ya no está activa. Ingresa tu PIN.');
    else if (r.estado === 'sin_huella') setPinAviso('Ingresa tu PIN una vez en este equipo para activar la huella.');
    else if (r.estado === 'red') setPinAviso('Sin conexión. Ingresa tu PIN cuando vuelva.');
    else if (r.estado === 'bloqueado') setPinAviso('Demasiados intentos con la huella. Espera 15 minutos o ingresa tu PIN.');
    setStep('pin');
  };

  const esAdmin = perfil?.rol === 'admin';
  // Long mode (4-8 digits, Entrar, no auto-submit): the admin profile, or a barber who chose the master PIN.
  const largo = esAdmin || usarMaestro;
  const maxLen = largo ? PIN_MAX_ADMIN : 4;

  const presionarPin = (n) => {
    if (pin.length >= maxLen) return;
    const nuevo = pin + n;
    setPin(nuevo);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!largo && nuevo.length === maxLen) validar(nuevo);
  };

  const borrar = () => setPin(p => p.slice(0, -1));

  const rechazar = (texto = 'PIN incorrecto') => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    Vibration.vibrate([0, 80, 60, 80]);
    setMensajeError(texto);
    setError(true);
    Animated.sequence([
      Animated.timing(shake, { toValue: 10,  duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 6,   duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -6,  duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0,   duration: 60, useNativeDriver: true }),
    ]).start(() => { setPin(''); setError(false); });
  };

  const validar = async (p) => {
    try {
      const res = await fetch(`${API_URL}/api/v2/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant_id: 'saulfino', bid: perfil.bid, pin: p }),
      });
      let json = {};
      try { json = await res.json(); } catch { /* non-JSON body: handled by status below */ }
      if (res.status === 429) {
        rechazar('Demasiados intentos, espera 15 minutos');
        return;
      }
      if (res.status === 401 || !json.ok) {
        rechazar(json.error === 'socio_not_configured'
          ? 'Perfil no configurado. Avisa al administrador.'
          : 'PIN incorrecto');
        return;
      }
      if (res.status >= 500) {
        rechazar('Error del servidor. Intenta de nuevo.');
        return;
      }
      // Store JWT for session persistence
      await SecureStore.setItemAsync('bp_auth_token', json.token);
      // Admin: after a PIN login, this device gets its fingerprint registration once (failure never blocks the login).
      if (perfil?.rol === 'admin' && !(await hayRegistroLocal())) {
        await registrarDispositivoAdmin(json.token);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (!json.pin_set) {
        // First-time setup — pass login PIN so set-pin can verify current_pin
        onLogin({ perfil, requireSetupPin: true, loginPin: p });
      } else {
        onLogin({ perfil });
      }
    } catch {
      // Network unreachable — do NOT fall back to local PINs (security policy)
      setMensajeError('Sin conexión con el servidor');
      setError(true);
      Animated.sequence([
        Animated.timing(shake, { toValue: 6,   duration: 60, useNativeDriver: true }),
        Animated.timing(shake, { toValue: -6,  duration: 60, useNativeDriver: true }),
        Animated.timing(shake, { toValue: 0,   duration: 60, useNativeDriver: true }),
      ]).start(() => { setPin(''); setError(false); });
    }
  };

  // ── GRUPOS DE PERFILES ────────────────────────────────────
  // Barberos group is live/cached (useBarberos()) — never a hardcoded list.
  // Admin/Socios stay static; they aren't hires that change over time.
  const grupos = [
    { titulo: 'Administrador', perfiles: [ADMIN], color: COLORS.gold },
    { titulo: 'Barberos',      perfiles: barberos, color: COLORS.ok, esBarberos: true },
    { titulo: 'Socios',        perfiles: SOCIOS,  color: COLORS.blue },
  ];

  // ── PANTALLA SELECCIÓN ────────────────────────────────────
  if (step === 'select') {
    return (
      <LinearGradient colors={fondoLogin()} style={s.container}>
        <Animated.View style={[s.logoWrap, {
          opacity: logoOpacity,
          transform: [{ scale: logoScale }, { scale: logoGlow }],
        }]}>
          {local && local.logo && logoCaido !== local.logo
            ? <Image source={{ uri: API_URL + local.logo }} style={s.logoImg} resizeMode="contain" accessibilityLabel={local.nombre} onError={() => setLogoCaido(local.logo)} />
            : <View style={[s.logoImg, s.logoSiglasCaja]}><Text style={s.logoSiglas} accessible={false}>{local && local.logo !== undefined ? siglas(local) : ''}</Text></View>}
          <Text style={s.brand}>{local ? local.nombre : ' '}</Text>
          <Text style={s.brandSub}>{(local && local.lugar) || ' '}</Text>
        </Animated.View>

        <View style={s.divider} />
        <Text style={s.pregunta}>¿Quién eres?</Text>

        <ScrollView style={s.grupos} showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 8 }}>
          {grupos.map(g => (
            <View key={g.titulo}>
              <Text style={[s.grupoLbl, { color: g.color }]}>{g.titulo}</Text>
              {g.esBarberos && g.perfiles.length === 0 ? (
                barberosError ? (
                  <View style={{ paddingHorizontal: 20, paddingVertical: 10 }}>
                    <Text style={{ color: COLORS.text3, fontSize: 15, marginBottom: 8 }}>
                      No se pudo cargar la lista de barberos. Revisa tu conexión.
                    </Text>
                    <TouchableOpacity onPress={barberosRetry} activeOpacity={0.7}
                      style={{ alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', paddingHorizontal: 16,
                        borderRadius: 8, borderWidth: 1, borderColor: COLORS.gold }}>
                      <Text style={{ color: COLORS.gold, fontSize: 15, fontWeight: '600' }}>Reintentar</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <Text style={{ color: COLORS.text3, fontSize: 15, paddingHorizontal: 20, paddingVertical: 10 }}>
                    Cargando barberos…
                  </Text>
                )
              ) : g.perfiles.map(p => (
                <TouchableOpacity key={p.bid} style={s.perfilBtn}
                  onPress={() => seleccionarPerfil(p)} activeOpacity={0.7}>
                  <View style={[s.avatar, { backgroundColor: tono(legible(p.color), 0.14) }]}>
                    {avatarImages[p.bid]?.startsWith('data:')
                      ? <Image source={{ uri: avatarImages[p.bid] }} style={s.avatarImg} />
                      : <Text style={[s.avatarLetra, { color: legible(p.color),
                          fontSize: (avatarImages[p.bid] || p.letra).length > 2 ? 18 : 22 }]}>
                          {avatarImages[p.bid] || p.letra}
                        </Text>
                    }
                  </View>
                  <View style={s.perfilInfo}>
                    <Text style={s.perfilNombre}>{p.nombre}</Text>
                    <Text style={s.perfilRol}>
                      {p.rol === 'admin' ? (bioDisponible ? 'Huella digital' : 'PIN')
                        : p.rol === 'socio' ? 'Solo visualización'
                        : 'PIN de 4 dígitos'}
                    </Text>
                  </View>
                  <Text style={[s.arrow, { color: legible(p.color) }]}>›</Text>
                </TouchableOpacity>
              ))}
            </View>
          ))}
        </ScrollView>
      </LinearGradient>
    );
  }

  // ── PANTALLA PIN ──────────────────────────────────────────
  const KEYS = ['1','2','3','4','5','6','7','8','9','','0','⌫'];

  return (
    <LinearGradient colors={fondoLogin()} style={s.container}>
      <TouchableOpacity style={s.backBtn} onPress={() => setStep('select')}>
        <Text style={s.backTxt}>← Volver</Text>
      </TouchableOpacity>

      <View style={s.pinHeader}>
        <View style={[s.avatar, { backgroundColor: tono(legible(perfil.color), 0.14), width: 72, height: 72, borderRadius: 36, overflow: 'hidden' }]}>
          {avatarImages[perfil.bid]?.startsWith('data:')
            ? <Image source={{ uri: avatarImages[perfil.bid] }} style={{ width: 72, height: 72, borderRadius: 36 }} />
            : <Text style={[s.avatarLetra, { color: legible(perfil.color),
                fontSize: (avatarImages[perfil.bid] || perfil.letra).length > 2 ? 24 : 30 }]}>
                {avatarImages[perfil.bid] || perfil.letra}
              </Text>
          }
        </View>
        <Text style={s.pinNombre}>{perfil.nombre}</Text>
        <Text style={s.pinSub}>
          {esAdmin ? 'PIN de 4 a 8 dígitos' : usarMaestro ? 'PIN maestro de 4 a 8 dígitos' : 'Ingresa tu PIN'}
        </Text>
        {pinAviso ? <Text style={[s.pinSub, { marginTop: 6 }]}>{pinAviso}</Text> : null}
      </View>

      <Animated.View style={[s.dots, { transform: [{ translateX: shake }] }]}>
        {Array.from({ length: maxLen }).map((_, i) => (
          <View key={i} style={[s.dot, {
            backgroundColor: i < pin.length ? legible(perfil.color) : 'transparent',
            borderColor: error ? COLORS.red : i < pin.length ? legible(perfil.color) : COLORS.border2,
            width: largo ? 14 : 18,
            height: largo ? 14 : 18,
            borderRadius: largo ? 7 : 9,
          }]} />
        ))}
      </Animated.View>

      {error && <Text style={s.pinError}>{mensajeError}</Text>}

      {largo && (
        <TouchableOpacity
          style={[s.entrarBtn, pin.length >= PIN_MIN ? { backgroundColor: legible(perfil.color) } : { backgroundColor: COLORS.s3, borderWidth: 1, borderColor: COLORS.border2 }]}
          disabled={pin.length < PIN_MIN}
          onPress={() => validar(pin)}
          accessibilityRole="button"
          accessibilityLabel="Entrar">
          <Text style={[s.entrarTxt, pin.length < PIN_MIN && { color: COLORS.text2 }]}>Entrar</Text>
        </TouchableOpacity>
      )}

      {perfil?.rol === 'barbero' && (
        <TouchableOpacity
          style={s.maestroLink}
          onPress={() => { setUsarMaestro(m => !m); setPin(''); setError(false); }}
          accessibilityRole="button">
          <Text style={[s.maestroLinkTxt, { color: legible(perfil.color) }]}>
            {usarMaestro ? 'Usar PIN del barbero' : 'Usar PIN maestro'}
          </Text>
        </TouchableOpacity>
      )}

      {/* Biometría para admin */}
      {perfil?.rol === 'admin' && bioDisponible && (
        <TouchableOpacity style={s.bioBtn} onPress={() => autenticarBiometria(perfil)}>
          <Text style={s.bioBtnTxt}>Usar huella digital</Text>
        </TouchableOpacity>
      )}

      <View style={s.keypad}>
        {KEYS.map((k, i) => {
          if (k === '') return <View key={i} style={s.keyEmpty} />;
          return (
            <TouchableOpacity key={i}
              style={[s.key, k === '⌫' && s.keyDel]}
              onPress={() => k === '⌫' ? borrar() : presionarPin(k)}
              activeOpacity={0.6}>
              <Text style={[s.keyTxt, k === '⌫' && s.keyDelTxt]}>{k}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </LinearGradient>
  );
}

const KEY_SIZE = Math.min(width * 0.2, height * 0.092, 80);   // the whole keypad fits, also with the fingerprint button

const s = hoja(() => ({
  container: { flex: 1, alignItems: 'center', justifyContent: 'space-between',
    paddingTop: height * 0.06, paddingBottom: height * 0.04, paddingHorizontal: 24 },

  logoWrap:  { alignItems: 'center' },
  entrarBtn: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 48, borderRadius: 12, marginTop: 8 },
  entrarTxt: { color: COLORS.sobre, fontSize: 17, fontWeight: '600' },
  maestroLink: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, marginTop: 4 },
  maestroLinkTxt: { fontSize: 15, fontWeight: '500', textDecorationLine: 'underline' },
  logoImg:   { width: 132, height: 115, marginBottom: 12 },
  logoSiglasCaja: { alignItems: 'center', justifyContent: 'center' },
  logoSiglas: { fontSize: 64, color: COLORS.gold, fontWeight: '700', letterSpacing: 2 },
  brand:     { fontSize: 26, color: COLORS.text, fontWeight: '700', marginBottom: 4 },
  brandSub:  { fontSize: 13, color: COLORS.gold },

  divider:   { width: 40, height: 1, backgroundColor: COLORS.gold3, marginVertical: 16 },
  pregunta:  { fontSize: 13, color: COLORS.text2 },

  grupos:    { width: '100%', flex: 1 },
  grupoLbl:  { fontSize: 13,
    marginBottom: 6, marginTop: 10, fontWeight: '700' },
  perfilBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.s1,
    borderWidth: 1, borderColor: COLORS.border, borderRadius: 14,
    paddingVertical: 14, paddingHorizontal: 16, gap: 14, marginBottom: 6 },
  avatar:     { width: 48, height: 48, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImg:  { width: 48, height: 48, borderRadius: 24 },
  avatarLetra:{ fontWeight: '700' },
  perfilInfo:{ flex: 1 },
  perfilNombre: { fontSize: 20, color: COLORS.text, fontWeight: '600' },
  perfilRol: { fontSize: 13, color: COLORS.text3, marginTop: 2 },
  arrow:     { fontSize: 26, fontWeight: '700' },

  backBtn:   { position: 'absolute', top: height * 0.06, left: 16, minHeight: 48, justifyContent: 'center', paddingHorizontal: 8, zIndex: 1 },
  backTxt:   { fontSize: 17, color: COLORS.text2 },
  pinHeader: { alignItems: 'center', gap: 10, marginTop: height * 0.04 },
  pinNombre: { fontSize: 32, color: COLORS.text, fontWeight: '700' },
  pinSub:    { fontSize: 15, color: COLORS.text3, textAlign: 'center' },
  dots:      { flexDirection: 'row', gap: 14, marginVertical: 18 },
  dot:       { borderWidth: 2 },
  pinError:  { fontSize: 15, color: COLORS.red, marginBottom: 8 },

  bioBtn:    { backgroundColor: tono('gold', 0.12), borderRadius: 20,
    borderWidth: 1, borderColor: tono('gold', 0.3),
    paddingHorizontal: 20, minHeight: 48, justifyContent: 'center', marginTop: 8, marginBottom: 8 },
  bioBtnTxt: { fontSize: 17, color: COLORS.gold, fontWeight: '600' },

  keypad:    { flexDirection: 'row', flexWrap: 'wrap', width: KEY_SIZE * 3 + 32,
    gap: 10, justifyContent: 'center' },
  key:       { width: KEY_SIZE, height: KEY_SIZE, borderRadius: KEY_SIZE / 2,
    backgroundColor: COLORS.s1, borderWidth: 1,
    borderColor: COLORS.border2,
    alignItems: 'center', justifyContent: 'center' },
  keyTxt:    { fontSize: 26, color: COLORS.text, fontWeight: '400' },
  keyEmpty:  { width: KEY_SIZE, height: KEY_SIZE },
  keyDel:    { backgroundColor: 'transparent' },
  keyDelTxt: { fontSize: 20, color: COLORS.text2 },
}));
