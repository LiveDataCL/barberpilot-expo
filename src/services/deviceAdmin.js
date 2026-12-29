import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { API_URL } from '../constants';
import { crearHuellaAdmin } from './deviceAdminCore';

const huella = crearHuellaAdmin({
  store: SecureStore, fetch: (...a) => fetch(...a), apiUrl: API_URL, equipo: Platform.OS === 'ios' ? 'iPhone' : 'Android',
});

export const desbloquearAdmin = huella.desbloquear;
export const registrarDispositivoAdmin = huella.registrar;
export const hayRegistroLocal = huella.hayRegistroLocal;
