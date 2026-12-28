// The barber's own figures of a period, worked out in ONE place: Ahora, Ganancias and the day notification all show these.
// "Ganancia" is always what the server stored as his commission (bb) plus the tip. No billed total is returned: a barber never sees one.
// Pure, so the node tests can drive it.
export const gananciaDe = (r) => (Number(r.bb) || 0) + (Number(r.propina) || 0);

const contar = (regs, clave) => {
  const n = {};
  regs.forEach((r) => { const k = clave(r); n[k] = (n[k] || 0) + 1; });
  return Object.entries(n).sort((a, b) => b[1] - a[1]);
};

export function resumirVentas(regs) {
  const n = regs.length;
  // average price of a service, before a club reward's discount (the same rule as the server's month)
  const precios = regs.reduce((a, r) => a + (Number(r.precio) || 0) + (Number(r.loyalty_discount_amount) || 0), 0);
  const porPago = {};
  regs.forEach((r) => {
    if (!porPago[r.pago]) porPago[r.pago] = { n: 0, gan: 0 };
    porPago[r.pago].n++;
    porPago[r.pago].gan += gananciaDe(r);
  });
  return {
    n,
    ganado: regs.reduce((a, r) => a + gananciaDe(r), 0),
    propinas: regs.reduce((a, r) => a + (Number(r.propina) || 0), 0),
    ticket: n > 0 ? Math.round(precios / n) : 0,
    porPago: Object.entries(porPago).sort((a, b) => b[1].gan - a[1].gan),
    servicios: contar(regs, (r) => r.snom).slice(0, 8),
    horaPunta: contar(regs.filter((r) => r.hora), (r) => r.hora.slice(0, 2))[0] || null,
    // sold something better than what the client came for (the server's own rule)
    mejorados: regs.filter((r) => r.svc_original && r.svc_original !== r.snom).length,
  };
}
