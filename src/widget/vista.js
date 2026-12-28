// What the home screen widget says, as plain data. No React, no native code, no network: tested with node.
// estado: 'ok' | 'sin_conexion' (last data kept) | 'sin_activar' | 'apagado'. datos: the body of GET /api/v2/widget/hoy, or null.

export const TONOS = { ocupado: '#e8c97a', espera: '#8fb0f0', libre: '#6fd39a', fuera: '#9c8f78' };

// Text (long, and short for the low widget) and tone of one barber. The words carry the state; the color only repeats it.
export function textoBarbero(b) {
  const r = (texto, corto, tono) => ({ texto, corto, tono });
  switch (b && b.estado) {
    case 'cortando':
      if (b.termina) return r('Cortando, termina ' + b.termina, 'Hasta ' + b.termina, 'ocupado');
      return b.faltan_min === 0 ? r('Cortando, termina pronto', 'Termina pronto', 'ocupado') : r('Cortando', 'Cortando', 'ocupado');
    case 'espera':     return r('Cliente esperando', 'Lo esperan', 'espera');
    case 'siguiente':  return r('Libre, es el siguiente', 'Siguiente', 'libre');
    case 'disponible': return r('Libre', 'Libre', 'libre');
    case 'ausente':    return r('Ausente', 'Ausente', 'fuera');
    case 'fuera':      return r('No está en el local', 'No está', 'fuera');
    default:           return r('Sin dato', 'Sin dato', 'fuera');   // never a guess
  }
}

const MENSAJES = {
  sin_activar:  ['Widget sin activar', 'Toca para abrir BarberPilot y activarlo como administrador.'],
  apagado:      ['Widget apagado', 'Enciéndelo en el panel, en Administración.'],
  sin_conexion: ['Sin conexión', 'Toca la flecha para intentarlo de nuevo.'],
};

// hoy: 'YYYY-MM-DD' on the phone. Data of another day always says its day: yesterday's billing must never pass for today's.
export function armarVista({ estado, datos, hoy, actualizando = false }) {
  const conDatos = (estado === 'ok' || estado === 'sin_conexion') && datos && typeof datos.cortes === 'number';
  if (!conDatos) {
    const [titulo, detalle] = MENSAJES[estado] || MENSAJES.sin_conexion;
    return { tipo: 'mensaje', titulo, detalle: actualizando ? 'Actualizando…' : detalle, reintentar: estado !== 'sin_activar' };
  }
  const otroDia = datos.fecha !== hoy;
  const dia = otroDia ? String(datos.fecha).slice(8, 10) + '/' + String(datos.fecha).slice(5, 7) : 'Hoy';
  return {
    tipo: 'datos',
    local: datos.local || 'BarberPilot',
    momento: actualizando ? 'Actualizando…' : (estado === 'sin_conexion' ? 'Sin conexión, ' : '') + (otroDia || estado !== 'sin_conexion' ? dia + ' ' : '') + datos.hora,
    alerta: !actualizando && (otroDia || estado === 'sin_conexion'),
    cortes: String(datos.cortes),
    etiquetaCortes: datos.cortes === 1 ? 'corte' : 'cortes',
    facturado: datos.facturado_txt,
    barberos: Array.isArray(datos.barberos) ? datos.barberos.map((b) => ({ nombre: b.nombre, ...textoBarbero(b) })) : null,
  };
}

// Which pieces fit. Sizes in dp, as Android reports them; escala = the phone's text size setting (1 = normal).
// lado: figures on the left and barbers on the right (a low widget); else barbers under the figures.
// The text grows with the phone's setting only as far as nothing gets cut.
export function medidas({ width, height, escala = 1, barberos = 0 }) {
  const pedida = Math.min(Math.max(escala || 1, 1), 1.3), alto = height - 28;   // 14 of padding above and below
  const lado = height < 190;
  const etiqueta = !lado || alto >= 99;                                          // low: is there room for the word "facturado"?
  const e = Math.min(pedida, lado
    ? alto / (etiqueta ? 99 : 82)
    : Math.max(1, (alto - 9) / (26 + 62 + 28 * barberos)));                      // larger text never pushes a barber out
  const fila = Math.floor((lado ? 24 : 28) * e);
  const libre = alto - 26 * e - (lado ? 0 : 62 * e + 9);                         // header; and figures and line when they stand on top
  return { lado, etiqueta, fila, filas: Math.max(0, Math.floor(libre / fila)), corto: lado || width < 290 * e, escala: e };
}

// Size of a big figure so that it fits its column: bold digits and letters take about 0.6 of their size each.
export const tamanoCifra = (texto, ancho, maximo) => Math.min(maximo, Math.floor(ancho / (String(texto).length * 0.6)));

// Rows for the room there is: the last one counts the barbers left out, so nobody disappears without a word.
export function filasVisibles(barberos, max) {
  if (!barberos || max <= 0) return [];
  if (barberos.length <= max) return barberos;
  const quedan = barberos.length - (max - 1);
  return [...barberos.slice(0, max - 1), { nombre: '+' + quedan, texto: 'barberos más', corto: 'más', tono: 'fuera' }];
}
