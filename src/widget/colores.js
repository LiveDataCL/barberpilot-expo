// Colors of the widget: the palette chosen on this phone (light by default, dark by choice), read at every draw.
import { COLORS } from '../tema/paleta.js';

export const coloresWidget = () => ({
  fondo: COLORS.s1, texto: COLORS.text, texto2: COLORS.text2, principal: COLORS.gold, cifra: COLORS.gold2, linea: COLORS.border2, alerta: COLORS.oro,
  // One tone per state of a barber (vista.js textoBarbero). The words carry the state; the color only repeats it.
  tonos: { ocupado: COLORS.oro, espera: COLORS.blue, libre: COLORS.ok, fuera: COLORS.text3 },
});
