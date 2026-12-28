// A 3D piece (assets/3d, drawn for this App). It is only decoration next to a word: screen readers skip it and, if it does not load, nothing is lost.
import React from 'react';
import { Image } from 'react-native';

const FOTOS = {
  'silla-verde': require('../../assets/3d/silla-verde.png'),
  'silla-oro': require('../../assets/3d/silla-oro.png'),
  'silla-azul': require('../../assets/3d/silla-azul.png'),
  'silla-gris': require('../../assets/3d/silla-gris.png'),
  tijeras: require('../../assets/3d/tijeras.png'),
  brocha: require('../../assets/3d/brocha.png'),
  combo: require('../../assets/3d/combo.png'),
  navaja: require('../../assets/3d/navaja.png'),
  maquina: require('../../assets/3d/maquina.png'),
  tinte: require('../../assets/3d/tinte.png'),
  pinza: require('../../assets/3d/pinza.png'),
  poste: require('../../assets/3d/poste.png'),
  billetes: require('../../assets/3d/billetes.png'),
  tarjeta: require('../../assets/3d/tarjeta.png'),
  celular: require('../../assets/3d/celular.png'),
  visto: require('../../assets/3d/visto.png'),
  trofeo: require('../../assets/3d/trofeo.png'),
  calendario: require('../../assets/3d/calendario.png'),
  reloj: require('../../assets/3d/reloj.png'),
};

export default function Pieza({ nombre, lado = 56, style }) {
  if (!FOTOS[nombre]) return null;
  return (
    <Image source={FOTOS[nombre]} style={[{ width: lado, height: lado }, style]} resizeMode="contain" fadeDuration={0}
      accessible={false} accessibilityElementsHidden importantForAccessibility="no" />
  );
}
