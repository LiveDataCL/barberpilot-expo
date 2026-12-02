// Stored stable device id (created once per install, kept in SecureStore). The header for requests comes from deviceIdPure.js.
import * as SecureStore from 'expo-secure-store';
import { generarIdDispositivo, cabeceraDispositivo } from './deviceIdPure';

const CLAVE = 'bp_device_id';
let _cache = null;

export async function idDispositivo() {
  if (_cache) return _cache;
  try {
    let v = await SecureStore.getItemAsync(CLAVE);
    if (!v) {
      v = generarIdDispositivo();
      await SecureStore.setItemAsync(CLAVE, v);
    }
    _cache = v;
    return v;
  } catch (e) {
    return null;   // no id: the request goes without the header, and the server uses the session's device
  }
}

export async function cabeceraDispositivoActual() {
  return cabeceraDispositivo(await idDispositivo());
}
