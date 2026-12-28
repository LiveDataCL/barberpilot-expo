import React from 'react';
import { PALETAS } from '../tema/paleta';
import { TONOS, medidas, filasVisibles, tamanoCifra } from './vista';

// The widget keeps the dark palette whatever the App shows: its status colors (vista.js TONOS) are made for a dark card.
const COLORS = PALETAS.oscura;

// Draws the widget. The components come from react-native-android-widget and are passed in: an App without the native part
// (iPhone, or an older Android build that gets this code by OTA) must never load that library.
export const ACCION_ACTUALIZAR = 'ACTUALIZAR';

const FLECHA = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="' + COLORS.gold +
  '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 4v7h-7"/></svg>';

export function dibujarWidget({ FlexWidget, TextWidget, SvgWidget }, vista, info) {
  const m = medidas({ width: info.width, height: info.height, escala: info.screenInfo && info.screenInfo.fontScale, barberos: vista.barberos ? vista.barberos.length : 0 });
  const t = (n) => Math.round(n * m.escala * 10) / 10;
  const Texto = (texto, style, extra) => <TextWidget text={texto} maxLines={1} truncate="END" allowFontScaling={false} style={style} {...extra} />;
  const boton = (
    <FlexWidget clickAction={ACCION_ACTUALIZAR} accessibilityLabel="Actualizar"
      style={{ width: 40, height: 'match_parent', alignItems: 'flex-end', justifyContent: 'center' }}>
      <SvgWidget svg={FLECHA} style={{ width: 18, height: 18 }} />
    </FlexWidget>
  );
  const marco = (hijos, label) => (
    <FlexWidget clickAction="OPEN_APP" accessibilityLabel={label}
      style={{ width: 'match_parent', height: 'match_parent', flexDirection: 'column', backgroundColor: COLORS.s1, borderRadius: 24, padding: 14 }}>
      {hijos}
    </FlexWidget>
  );

  if (vista.tipo === 'mensaje') {
    return marco([
      <FlexWidget key="m" style={{ width: 'match_parent', height: 0, flex: 1, flexDirection: 'row' }}>
        <FlexWidget style={{ width: 0, flex: 1, height: 'match_parent', flexDirection: 'column', justifyContent: 'center' }}>
          {Texto(vista.titulo, { fontSize: t(16), fontWeight: '700', color: COLORS.text })}
          <TextWidget text={vista.detalle} maxLines={3} truncate="END" allowFontScaling={false} style={{ fontSize: t(13), color: COLORS.text2, marginTop: 4 }} />
        </FlexWidget>
        {vista.reintentar ? boton : null}
      </FlexWidget>,
    ], vista.titulo + '. ' + vista.detalle);
  }

  // The local's name gives way; the time never does.
  const cabecera = (
    <FlexWidget key="c" style={{ width: 'match_parent', height: t(26), flexDirection: 'row', alignItems: 'center' }}>
      <FlexWidget style={{ width: 0, flex: 1, flexDirection: 'row' }}>
        {Texto(vista.local, { fontSize: t(12), color: COLORS.text2, fontWeight: '500', marginRight: 8 })}
      </FlexWidget>
      {Texto(vista.momento, { fontSize: t(12), color: vista.alerta ? '#ffb454' : COLORS.text2, fontWeight: '500' })}
      {boton}
    </FlexWidget>
  );
  const ancho = info.width - 28, columna = m.lado ? Math.round(info.width * (info.width < 290 ? 0.33 : 0.38)) : ancho / 3;
  const cifra = (valor, etiqueta, color, veces) => (
    <FlexWidget style={{ width: 0, flex: veces, flexDirection: 'column' }}>
      {Texto(valor, { fontSize: tamanoCifra(valor, columna * veces, t(28)), fontWeight: '700', color })}
      {Texto(etiqueta, { fontSize: t(12), color: COLORS.text2 })}
    </FlexWidget>
  );
  const nBarberos = vista.barberos ? filasVisibles(vista.barberos, m.filas) : [];
  const filas = (
    vista.barberos
      ? nBarberos.map((b, i) => (
        <FlexWidget key={'b' + i} style={{ width: 'match_parent', height: m.fila, flexDirection: 'row', alignItems: 'center' }}>
          <FlexWidget style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: TONOS[b.tono], marginRight: 8 }} />
          {Texto(b.nombre, { fontSize: t(14), fontWeight: '700', color: COLORS.text, marginRight: 8 })}
          <FlexWidget style={{ width: 0, flex: 1, flexDirection: 'row' }}>{Texto(m.corto ? b.corto : b.texto, { fontSize: t(13), color: TONOS[b.tono] })}</FlexWidget>
        </FlexWidget>
      ))
      : (m.filas > 0 ? [<FlexWidget key="sd" style={{ width: 'match_parent' }}>{Texto(m.corto ? 'Barberos: sin dato' : 'No se pudo leer el estado de los barberos', { fontSize: t(13), color: COLORS.text2 })}</FlexWidget>] : [])
  );
  const label = `${vista.local}, ${vista.momento}. ${vista.cortes} ${vista.etiquetaCortes}, ${vista.facturado} facturado. ` +
    (vista.barberos || []).map((b) => b.nombre + ': ' + b.texto).join('. ');

  if (m.lado) {
    return marco([
      cabecera,
      <FlexWidget key="l" style={{ width: 'match_parent', height: 0, flex: 1, flexDirection: 'row' }}>
        <FlexWidget style={{ width: columna, height: 'match_parent', flexDirection: 'column', justifyContent: 'center' }}>
          {Texto(vista.cortes + ' ' + vista.etiquetaCortes, { fontSize: tamanoCifra(vista.cortes + ' ' + vista.etiquetaCortes, columna - 10, t(20)), fontWeight: '700', color: COLORS.gold2 })}
          {Texto(vista.facturado, { fontSize: tamanoCifra(vista.facturado, columna - 10, t(20)), fontWeight: '700', color: COLORS.text })}
          {m.etiqueta ? Texto('facturado', { fontSize: t(12), color: COLORS.text2 }) : null}
        </FlexWidget>
        <FlexWidget style={{ width: 0, flex: 1, height: 'match_parent', flexDirection: 'column', justifyContent: 'center' }}>{filas}</FlexWidget>
      </FlexWidget>,
    ], label);
  }
  return marco([
    cabecera,
    <FlexWidget key="f" style={{ width: 'match_parent', height: t(62), flexDirection: 'row', alignItems: 'center' }}>
      {cifra(vista.cortes, vista.etiquetaCortes, COLORS.gold2, 1)}
      {cifra(vista.facturado, 'facturado', COLORS.text, 2)}
    </FlexWidget>,
    <FlexWidget key="r" style={{ width: 'match_parent', height: 1, backgroundColor: COLORS.border2, marginBottom: 8 }} />,
    <FlexWidget key="bs" style={{ width: 'match_parent', height: 0, flex: 1, flexDirection: 'column' }}>{filas}</FlexWidget>,
  ], label);
}
