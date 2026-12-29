// When the home screen widget reads again. No React Native here: tested with node.
//   entrar()  the App comes to the front: at most once a minute.
//   cambio()  this phone just wrote something the widget shows (a charge, a client, a chair): one read a moment later, however many writes.
//   salir()   the App goes to the back: the widget must show what the screen was showing. Read at once: timers stop in the background.
//   ya()      right now (a tap, the server's notice).
// Two reads never run together: a request that comes in during one runs a single one after it, so the newest figures always win.

export const ESPERA_CAMBIO_MS = 2500;   // above the server's 2 s cache of the board
const ENTRE_ENTRADAS_MS = 60000, ENTRE_SALIDAS_MS = 5000;
const COLGADA_MS = 15000;               // a read without an answer for this long (Android stopped the App halfway) no longer holds back the next one

// Successful writes that move what the widget shows. Reads and everything else (photos, PIN, notices) do not count.
const RUTAS = /^\/(queue|registros|horarios|barbers|api\/v2\/(sillas|asistencia|cola))(\/|\?|$)/;
export const esCambioDelLocal = (ruta, metodo) => !/^(GET|HEAD)$/i.test(metodo || 'GET') && RUTAS.test(String(ruta));

// A notice for the widget only: nothing to show to the person. Any notice without a title and a text is one too, never a blank bubble.
export const esAvisoSilencioso = (contenido) => {
  const c = contenido || {};
  return (!!c.data && c.data.tipo === 'widget') || (!c.title && !c.body);
};

export function crearRitmo({ leer, ahora = Date.now, programar = setTimeout }) {
  let ultima = -Infinity, enCurso = null, otra = false, timer = null, turno = null;

  function ya(quien = 'app') {
    if (enCurso && ahora() - ultima < COLGADA_MS) { otra = true; return enCurso; }
    const esta = turno = {};
    enCurso = (async () => {
      try {
        do { otra = false; ultima = ahora(); await leer(quien); } while (otra && turno === esta);
      } catch (e) { console.log('[WIDGET]', e.message); } finally { if (turno === esta) enCurso = null; }
    })();
    return enCurso;
  }
  return {
    ya,
    entrar: () => (ahora() - ultima < ENTRE_ENTRADAS_MS ? Promise.resolve() : ya()),
    salir:  () => (ahora() - ultima < ENTRE_SALIDAS_MS && !timer ? Promise.resolve() : ya('salir')),
    cambio() { if (!timer) timer = programar(() => { timer = null; ya(); }, ESPERA_CAMBIO_MS); },
  };
}
