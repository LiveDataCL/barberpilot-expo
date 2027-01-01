// The barber's goal, from the server's figures only (App.js's catalogo.meta/calendario, or their last copy). Without them there is no goal to show:
// null, and the banner says so. The goals of each month used to be written here and were no longer the shop's.
function resolverInsumos(configNegocio) {
  const m = configNegocio && configNegocio.meta, c = configNegocio && configNegocio.calendario;
  if (!m || !c || !(m.facturacion_meta_calculada > 0) || !(m.barberos_activos > 0) || !(c.dias_habiles_crudos > 0)) return null;
  return { metaMes: m.facturacion_meta_calculada, numBarberos: m.barberos_activos, diasHabiles: c.dias_habiles_crudos };
}

export function getMetaBarbero(periodo, configNegocio) {
  const x = resolverInsumos(configNegocio);
  if (!x) return null;
  const metaDiariaBarbero = (x.metaMes / x.diasHabiles) / x.numBarberos;
  if (periodo === 'semana') return Math.round(metaDiariaBarbero * 6 * 0.50);
  if (periodo === 'mes') return Math.round((x.metaMes / x.numBarberos) * 0.50);
  return Math.round(metaDiariaBarbero * 0.50);
}

// Services still needed to reach an EARNINGS goal: ceil((goal - earned so far) / what ONE service earns this barber on average).
// ingresoPorServicio comes from the server (GET /barberos/:bid/ingreso-por-servicio): his own commission + tip per service, or the cold-start
// estimate. It is NOT the service price: dividing an earnings goal by the price (as this screen used to) gives far too few services.
// null when any figure is missing or invalid (the screen then shows no services target instead of a wrong one); 0 when the goal is reached.
export function serviciosNecesarios(metaIngresos, ganado, ingresoPorServicio) {
  if (!Number.isFinite(metaIngresos) || !Number.isFinite(ganado) || !(ingresoPorServicio > 0)) return null;
  const falta = metaIngresos - ganado;
  return falta > 0 ? Math.ceil(falta / ingresoPorServicio) : 0;
}
