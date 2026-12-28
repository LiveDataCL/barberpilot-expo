// Where everything is in the App: the bottom bar of each role and the screens that open inside one of its tabs.
// Pure data and three small functions, so the node tests can check that nothing gets lost or hidden.
export const NAV = {
  barbero: {
    tabs: [
      { id: 'ahora',      label: 'Ahora',      icon: 'scissors' },
      { id: 'ganancias',  label: 'Ganancias',  icon: 'dollar-sign' },
      { id: 'registrar',  label: 'Registrar',  icon: 'plus-circle' },
      { id: 'evaluacion', label: 'Evaluación', accesible: 'Mi evaluación', icon: 'star' },
      { id: 'perfil',     label: 'Perfil',     accesible: 'Mi perfil', icon: 'user' },
    ],
    dentro: {
      tendencias: { padre: 'ganancias', titulo: 'Tus mejores horas y días' },
      pin:        { padre: 'perfil',    titulo: 'Cambiar mi PIN' },
    },
  },
  admin: {
    tabs: [
      { id: 'local',   label: 'Local',   icon: 'scissors' },
      { id: 'agenda',  label: 'Agenda',  icon: 'calendar' },
      { id: 'recibir', label: 'Recibir', accesible: 'Recibir a un cliente', icon: 'user-plus' },
      { id: 'horario', label: 'Horario', icon: 'clock' },
      { id: 'mas',     label: 'Más',     icon: 'menu' },
    ],
    dentro: {
      resumen:   { padre: 'local',   titulo: 'Resumen del día' },
      corregir:  { padre: 'horario', titulo: 'Corregir una hora' },
      registrar: { padre: 'mas',     titulo: 'Registrar una venta' },
      widget:    { padre: 'mas',     titulo: 'Widget de este teléfono' },
      huellas:   { padre: 'mas',     titulo: 'Equipos con huella' },
    },
  },
};

const esPestana = (rol, id) => NAV[rol].tabs.some((t) => t.id === id);

// The screen to show for a wanted id: the first tab when nothing was chosen yet or that id is not of this role.
export const pantallaDe = (rol, id) => (esPestana(rol, id) || Object.keys(NAV[rol].dentro).includes(id) ? id : NAV[rol].tabs[0].id);

// The tab that lights up in the bar.
export const pestanaDe = (rol, id) => (NAV[rol].dentro[id] ? NAV[rol].dentro[id].padre : id);

// Android's back button: from an inner screen to its tab, from a tab to the first one, and from the first one out of the App (null).
export function atras(rol, id) {
  if (NAV[rol].dentro[id]) return NAV[rol].dentro[id].padre;
  return id === NAV[rol].tabs[0].id ? null : NAV[rol].tabs[0].id;
}
