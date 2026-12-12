export const servicios = Object.freeze({
  ajuste: { nombre: "Ajuste esencial", minutos: 30, precio: 18 },
  puesta: { nombre: "Puesta a punto", minutos: 60, precio: 32 },
  completo: { nombre: "Mantenimiento completo", minutos: 90, precio: 48 },
});

export function fechaLocal(dia) {
  return [dia.getFullYear(), dia.getMonth() + 1, dia.getDate()]
    .map((n, i) => i === 0 ? String(n) : String(n).padStart(2, "0")).join("-");
}

export function reloj(minutos) {
  return [Math.floor(minutos / 60), minutos % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

export function horarios(fecha, servicio, reservas, ahora = new Date()) {
  const elegido = Object.hasOwn(servicios, servicio) ? servicios[servicio] : undefined;
  const dia = new Date(`${fecha}T12:00:00`);
  if (!elegido || Number.isNaN(dia.valueOf()) || fechaLocal(dia) !== fecha || dia.getDay() === 0) {
    return [];
  }

  const disponibles = [];
  for (const [apertura, cierre] of [[540, 780], [840, 1080]]) {
    for (let inicio = apertura; inicio + elegido.minutos <= cierre; inicio += 30) {
      const fin = inicio + elegido.minutos;
      const reservada = reservas.some((reserva) => reserva.fecha === fecha && inicio < reserva.fin && fin > reserva.inicio);
      if (!reservada && new Date(`${fecha}T${reloj(inicio)}:00`) > ahora) {
        disponibles.push(inicio);
      }
    }
  }
  return disponibles;
}
