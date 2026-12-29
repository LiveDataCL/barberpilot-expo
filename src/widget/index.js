import { Platform, TurboModuleRegistry } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { API_URL, hoy } from '../constants';
import { fetchAutenticado, onCambioLocal } from '../services/api';
import { crearServicioWidget } from './servicio';
import { armarVista } from './vista';
import { dibujarWidget, ACCION_ACTUALIZAR } from './dibujo';
import { crearRitmo } from './ritmo';

export const NOMBRE_WIDGET = 'Barberia';   // must match app.json (plugin react-native-android-widget)

// React Native's own fetch hands over the answer with a setTimeout, and React Native stops the timers while the App is in the background:
// the server answered and the widget never knew (Dec 29 2026). Expo's fetch, already inside every build, uses no timers.
function pedir(url, opciones) {
  let deExpo = null;
  try { deExpo = require('expo/fetch').fetch; } catch { /* a build without it: React Native's */ }
  return deExpo ? deExpo(url, { ...opciones, credentials: 'omit' }) : fetch(url, opciones);
}

export const servicioWidget = crearServicioWidget({ store: SecureStore, fetch: pedir, fetchConSesion: fetchAutenticado, apiUrl: API_URL });

// The native part exists only in Android builds made with the widget (1.2.0 on). This same code reaches older builds and iPhones by
// OTA: there the library is never loaded (loading it without its native part throws) and every function below does nothing.
function libreria() {
  if (Platform.OS !== 'android') return null;
  try {
    if (!TurboModuleRegistry.get('AndroidWidget')) return null;
    return require('react-native-android-widget');
  } catch { return null; }
}

export const hayWidget = () => libreria() !== null;

// Same rule for the part that runs the App in the background when the server says something changed: builds 1.3.0 on.
// On any other build this returns null and the widget keeps refreshing as before.
const TAREA_AVISO = 'bp-widget-aviso';
function gestorTareas() {
  if (!hayWidget()) return null;
  try { return requireOptionalNativeModule('ExpoTaskManager') ? require('expo-task-manager') : null; } catch { return null; }
}
export const hayAvisos = () => gestorTareas() !== null;

// Reads and drawings since the App started: a drawing that never happens shows in the next read ("okhttp widget/aviso 3-2").
let leidas = 0, dibujadas = 0;
const firma = (quien) => `okhttp widget/${quien} ${leidas++}-${dibujadas}`;

const dibujar = (lib, r, info, actualizando) => dibujarWidget(lib, armarVista({ ...r, hoy: hoy(), actualizando }), info);

// Called once, when the bundle loads: Android runs it in the background (on a tap, when added or resized, and every 30 minutes or later:
// Android decides, so it is only the safety net). The server's notice runs the other task, also with the App closed.
export function registrarWidget() {
  const lib = libreria();
  if (!lib) return;
  const tareas = gestorTareas();
  if (tareas) tareas.defineTask(TAREA_AVISO, async () => { await ritmo.ya('aviso'); });   // any notice: a new client is a change too
  onCambioLocal(() => ritmo.cambio());
  lib.registerWidgetTaskHandler(async ({ widgetInfo, widgetAction, clickAction, renderWidget }) => {
    if (widgetAction === 'WIDGET_DELETED') return;
    if (widgetAction === 'WIDGET_CLICK' && clickAction !== ACCION_ACTUALIZAR) return;
    const antes = await servicioWidget.guardado();
    if (widgetAction === 'WIDGET_RESIZED' && antes.datos) { renderWidget(dibujar(lib, antes, widgetInfo, false)); return; }
    if (widgetAction === 'WIDGET_CLICK') renderWidget(dibujar(lib, antes, widgetInfo, true));
    // A tap reads on its own: it never waits for a read that a notice or leaving the App left halfway.
    renderWidget(dibujar(lib, await servicioWidget.obtener(firma(widgetAction === 'WIDGET_CLICK' ? 'toque' : 'sistema')), widgetInfo, false));
    dibujadas++;
  });
}

// Redraws the widgets on the home screen with fresh data. Never throws: the App goes on whatever happens here.
const ritmo = crearRitmo({ leer: async (quien) => {
  const lib = libreria();
  if (!lib || !(await lib.getWidgetInfo(NOMBRE_WIDGET)).length) return;
  const r = await servicioWidget.obtener(firma(quien));
  await lib.requestWidgetUpdate({ widgetName: NOMBRE_WIDGET, renderWidget: (info) => dibujar(lib, r, info, false) });
  await lib.getWidgetInfo(NOMBRE_WIDGET);   // same native queue as the drawing: when this answers, it is drawn. Only then may Android stop the App again.
  dibujadas++;
} });
export const actualizarWidget = ({ forzar = false } = {}) => (forzar ? ritmo.ya() : ritmo.entrar());
export const alSalirDeLaApp = () => ritmo.salir();

// Tells the server where to wake this phone up. Admin session needed; only on a phone with the widget active. Never throws.
export async function registrarAvisos() {
  try {
    if (!hayAvisos() || !(await servicioWidget.activo())) return false;
    if (await servicioWidget.avisoRegistrado()) return true;
    await Notifications.registerTaskAsync(TAREA_AVISO);
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId: Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId });
    return await servicioWidget.registrarAviso(data);
  } catch (e) { console.log('[WIDGET] avisos:', e.message); return false; }
}

// Asks Android to place the widget. false = this home screen cannot do it: it is added by hand.
export async function ponerEnInicio() {
  const lib = libreria();
  try { return lib ? await lib.requestPinWidget({ widgetName: NOMBRE_WIDGET }) : false; } catch { return false; }
}
