export const servicios = Object.freeze({
  ajuste: { nombre: "Ajuste esencial", minutos: 30, precio: 18, descripcion: "Calibración de cambios, ajuste de frenos y revisión de presión." },
  puesta: { nombre: "Puesta a punto", minutos: 60, precio: 32, descripcion: "Limpieza, lubricación de transmisión y revisión de aprietes." },
  completo: { nombre: "Mantenimiento completo", minutos: 90, precio: 48, descripcion: "Revisión de ruedas, dirección, frenos y transmisión con limpieza." },
});

export const horarioBase = Object.freeze({ dias: [1, 2, 3, 4, 5, 6], apertura: 540, pausaDesde: 780, pausaHasta: 840, cierre: 1080 });

export function fechaLocal(dia) {
  return [dia.getFullYear(), dia.getMonth() + 1, dia.getDate()]
    .map((n, i) => i === 0 ? String(n) : String(n).padStart(2, "0")).join("-");
}

export function reloj(minutos) {
  return [Math.floor(minutos / 60), minutos % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

export function horarios(fecha, servicio, reservas, ahora = new Date(), catalogo = servicios, horario = horarioBase) {
  const elegido = Object.hasOwn(catalogo, servicio) ? catalogo[servicio] : undefined;
  const dia = new Date(`${fecha}T12:00:00`);
  if (!elegido || elegido.activo === false || Number.isNaN(dia.valueOf()) || fechaLocal(dia) !== fecha || !horario.dias.includes(dia.getDay())) {
    return [];
  }

  const tramos = horario.pausaDesde === null ? [[horario.apertura, horario.cierre]] : [[horario.apertura, horario.pausaDesde], [horario.pausaHasta, horario.cierre]];
  const disponibles = [];
  for (const [apertura, cierre] of tramos) {
    for (let inicio = apertura; inicio + elegido.minutos <= cierre; inicio += 30) {
      const fin = inicio + elegido.minutos;
      const reservada = reservas.some((reserva) => reserva.estado !== "cancelada" && reserva.fecha === fecha && inicio < reserva.fin && fin > reserva.inicio);
      if (!reservada && new Date(`${fecha}T${reloj(inicio)}:00`) > ahora) {
        disponibles.push(inicio);
      }
    }
  }
  return disponibles;
}
