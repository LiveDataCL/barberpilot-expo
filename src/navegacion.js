// Where everything is in the App: the bottom bar of each role and the screens that open inside one of its tabs.
// Pure data and small functions, so the node tests can check that nothing gets lost or hidden.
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
      productos:  { padre: 'perfil',    titulo: 'Mis productos' },
      pin:        { padre: 'perfil',    titulo: 'Cambiar mi PIN' },
    },
  },
  admin: {
    tabs: [
      { id: 'local',   label: 'Local',   icon: 'scissors' },
      { id: 'agenda',  label: 'Agenda',  icon: 'calendar' },
      { id: 'recibir', label: 'Recepción', icon: 'user-plus' },
      { id: 'horario', label: 'Horario', icon: 'clock' },
      { id: 'mas',     label: 'Más',     icon: 'menu' },
    ],
    dentro: {
      resumen:   { padre: 'local',   titulo: 'Resumen del día' },
      corregir:  { padre: 'horario', titulo: 'Corregir una hora' },
      registrar: { padre: 'mas',     titulo: 'Registrar una venta' },
      consumibles: { padre: 'mas',   titulo: 'Consumibles' },
      widget:    { padre: 'mas',     titulo: 'Widget de este teléfono' },
      huellas:   { padre: 'mas',     titulo: 'Equipos con huella' },
    },
  },
};

// Screens that exist but are switched off. The shop asked for them (Dec 28 2026): the barber neither runs his chair nor records sales from the phone, and
// the admin does not record loose sales here; the front desk does all of that. Taking an id out of these lists brings its screen back, complete.
// ONE list for every shop, because today only one shop uses the App. To let each shop choose, the server has to send its own list with the settings the
// App already asks for on start (GET /config/negocio), and App.js has to pass it to mapa().
export const APAGADAS = { barbero: ['ahora', 'registrar'], admin: ['registrar'] };

// What a role really has: the tabs that are on, and the inner screens that are on and whose tab is on.
export function mapa(rol, apagadas = APAGADAS[rol]) {
  const tabs = NAV[rol].tabs.filter((t) => !apagadas.includes(t.id));
  const dentro = Object.fromEntries(Object.entries(NAV[rol].dentro).filter(([id, d]) => !apagadas.includes(id) && tabs.some((t) => t.id === d.padre)));
  return { tabs, dentro };
}

// The three below take a map (mapa(rol)), so a screen that is off can never be opened, not even by a notice or the back button.
// The screen to show for a wanted id: the first tab when nothing was chosen yet or that id is not in the map.
export const pantallaDe = (m, id) => (m.tabs.some((t) => t.id === id) || Object.keys(m.dentro).includes(id) ? id : m.tabs[0].id);

// The tab that lights up in the bar.
export const pestanaDe = (m, id) => (m.dentro[id] ? m.dentro[id].padre : id);

// Android's back button: from an inner screen to its tab, from a tab to the first one, and from the first one out of the App (null).
export function atras(m, id) {
  if (m.dentro[id]) return m.dentro[id].padre;
  return id === m.tabs[0].id ? null : m.tabs[0].id;
}
