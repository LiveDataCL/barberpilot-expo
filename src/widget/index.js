import { Platform, TurboModuleRegistry } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { API_URL, hoy } from '../constants';
import { fetchAutenticado } from '../services/api';
import { crearServicioWidget } from './servicio';
import { armarVista } from './vista';
import { dibujarWidget, ACCION_ACTUALIZAR } from './dibujo';

export const NOMBRE_WIDGET = 'Barberia';   // must match app.json (plugin react-native-android-widget)

export const servicioWidget = crearServicioWidget({ store: SecureStore, fetch: (...a) => fetch(...a), fetchConSesion: fetchAutenticado, apiUrl: API_URL });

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

const dibujar = (lib, r, info, actualizando) => dibujarWidget(lib, armarVista({ ...r, hoy: hoy(), actualizando }), info);

// Called once, when the bundle loads: Android runs it in the background (every 30 minutes, on a tap, when added or resized).
export function registrarWidget() {
  const lib = libreria();
  if (!lib) return;
  lib.registerWidgetTaskHandler(async ({ widgetInfo, widgetAction, clickAction, renderWidget }) => {
    if (widgetAction === 'WIDGET_DELETED') return;
    if (widgetAction === 'WIDGET_CLICK' && clickAction !== ACCION_ACTUALIZAR) return;
    const antes = await servicioWidget.guardado();
    if (widgetAction === 'WIDGET_RESIZED' && antes.datos) { renderWidget(dibujar(lib, antes, widgetInfo, false)); return; }
    if (widgetAction === 'WIDGET_CLICK') renderWidget(dibujar(lib, antes, widgetInfo, true));
    renderWidget(dibujar(lib, await servicioWidget.obtener(), widgetInfo, false));
  });
}

// Redraws the widgets on the home screen with fresh data. Never throws: the App goes on whatever happens here.
let _ultima = 0;
export async function actualizarWidget({ forzar = false } = {}) {
  const lib = libreria();
  if (!lib || (!forzar && Date.now() - _ultima < 60000)) return;
  _ultima = Date.now();
  try {
    const puestos = await lib.getWidgetInfo(NOMBRE_WIDGET);
    if (!puestos.length) return;
    const r = await servicioWidget.obtener();
    await lib.requestWidgetUpdate({ widgetName: NOMBRE_WIDGET, renderWidget: (info) => dibujar(lib, r, info, false) });
  } catch (e) { console.log('[WIDGET]', e.message); }
}

// Asks Android to place the widget. false = this home screen cannot do it: it is added by hand.
export async function ponerEnInicio() {
  const lib = libreria();
  try { return lib ? await lib.requestPinWidget({ widgetName: NOMBRE_WIDGET }) : false; } catch { return false; }
}
