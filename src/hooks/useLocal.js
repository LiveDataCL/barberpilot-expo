import { useState, useEffect } from 'react';
import * as SecureStore from 'expo-secure-store';
import { API_URL } from '../constants';
import { leerLocal, horasAbiertas } from '../services/local';

const COPIA = 'bp_local_v1';
let ultimo = null;   // shared by the login and the screens after it: the second one to ask starts with it

// { nombre, lugar, horas, logo } of the shop, or null while it is not known. The copy at once, then the server.
export function useLocal() {
  const [local, setLocal] = useState(ultimo);
  useEffect(() => {
    let fuera = false, llego = false;
    const poner = (l) => { ultimo = l; if (!fuera) setLocal(l); };
    SecureStore.getItemAsync(COPIA).then((c) => { const l = leerLocal(JSON.parse(c || 'null')); if (l && !llego) poner(l); }).catch(() => {});
    fetch(`${API_URL}/config/negocio/publico?tenant=saulfino`).then((r) => r.json()).then((j) => {
      const l = leerLocal(j && j.ok && j.local && { ...j.local, horas: horasAbiertas(j.horario), logo: j.apariencia ? j.apariencia.logo : undefined }); if (!l) return;
      llego = true; poner(l);
      SecureStore.setItemAsync(COPIA, JSON.stringify(l)).catch(() => {});
    }).catch(() => {});   // no connection: the copy stays
    return () => { fuera = true; };
  }, []);
  return local;
}
