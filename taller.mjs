import { fechaLocal, horarioBase, horarios, reloj, servicios } from "./agenda.mjs";

export const etapas = Object.freeze({
  reservada: "Reservada",
  recibida: "Recibida",
  reparando: "En reparación",
  lista: "Lista para entrega",
  entregada: "Entregada",
  cancelada: "Cancelada",
});

const transiciones = {
  reservada: ["recibida", "cancelada"],
  recibida: ["reparando", "cancelada"],
  reparando: ["lista", "cancelada"],
  lista: ["entregada", "reparando", "cancelada"],
  entregada: [],
  cancelada: [],
};

const idValido = (id) => typeof id === "string" && /^[A-Za-z0-9-]{1,70}$/.test(id);
const entero = (n, desde, hasta) => Number.isInteger(n) && n >= desde && n <= hasta;
const horarioValido = (n) => entero(n, 0, 1439);

export function fechaValida(fecha) {
  if (typeof fecha !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const dia = new Date(fecha + "T12:00:00");
  return !Number.isNaN(dia.getTime()) && fechaLocal(dia) === fecha;
}

function texto(valor, nombre, max, admiteVacio = false) {
  if (typeof valor !== "string" || valor.trim().length > max || (!admiteVacio && !valor.trim())) {
    throw new Error("Revisa " + nombre + " antes de guardar.");
  }
  return valor.trim();
}

export function centavos(valor) {
  const cantidad = String(valor).trim().replace(",", ".");
  if (!/^\d{1,5}(?:\.\d{1,2})?$/.test(cantidad)) throw new Error("Escribe un importe válido con hasta dos decimales.");
  return Math.round(Number(cantidad) * 100);
}

export function folio(numero) {
  return "CT-" + String(numero).padStart(4, "0");
}

export function siguienteEtapa(estado) {
  return transiciones[estado]?.[0];
}

export function pasos(estado) {
  return Object.hasOwn(transiciones, estado) ? [...transiciones[estado]] : [];
}

export function obtenerOrden(datos, id) {
  const orden = datos.ordenes.find((item) => item.id === id);
  if (!orden) throw new Error("La orden ya no está disponible. Actualiza el tablero.");
  return orden;
}

export function crearDatos() {
  return {
    formato: "cadencia",
    version: 2,
    siguiente: 1,
    taller: { nombre: "Cadencia Taller", contacto: "" },
    horario: structuredClone(horarioBase),
    catalogo: Object.fromEntries(Object.entries(servicios).map(([id, ficha]) => [id, { ...ficha, activo: true }])),
    ordenes: [],
  };
}

function validarServicio(ficha) {
  if (!ficha || typeof ficha.activo !== "boolean" || !entero(ficha.minutos, 15, 240) || ficha.minutos % 15) {
    throw new Error("La duración admite múltiplos de 15 minutos entre 15 y 240.");
  }
  if (typeof ficha.precio !== "number" || !Number.isFinite(ficha.precio) || ficha.precio < 0
    || ficha.precio > 99999 || Math.abs(ficha.precio * 100 - Math.round(ficha.precio * 100)) > 1e-7) {
    throw new Error("Revisa el precio del servicio.");
  }
  return {
    nombre: texto(ficha.nombre, "el nombre del servicio", 60),
    descripcion: texto(ficha.descripcion, "la descripción del servicio", 240, true),
    minutos: ficha.minutos,
    precio: ficha.precio,
    activo: ficha.activo,
  };
}

export function guardarServicio(datos, id, ficha) {
  if (!idValido(id)) throw new Error("El código de servicio no es válido.");
  return { ...datos, catalogo: { ...datos.catalogo, [id]: validarServicio(ficha) } };
}

export function guardarConfiguracion(datos, taller, horario) {
  const { dias, apertura, pausaDesde, pausaHasta, cierre } = horario ?? {};
  if (!Array.isArray(dias) || !dias.length || dias.some((dia) => !entero(dia, 0, 6))
    || !horarioValido(apertura) || !horarioValido(cierre) || apertura >= cierre) {
    throw new Error("Elige al menos un día y comprueba la hora de apertura y cierre.");
  }
  const sinPausa = pausaDesde === null && pausaHasta === null;
  if (!sinPausa && (!horarioValido(pausaDesde) || !horarioValido(pausaHasta)
      || !(apertura < pausaDesde && pausaDesde < pausaHasta && pausaHasta < cierre))) {
    throw new Error("La pausa debe empezar y terminar dentro de la jornada.");
  }
  return {
    ...datos,
    taller: { nombre: texto(taller?.nombre, "el nombre del taller", 70), contacto: texto(taller?.contacto, "el contacto comercial", 90, true) },
    horario: { dias: [...new Set(dias)].sort(), apertura, pausaDesde, pausaHasta, cierre },
  };
}

function detalle(datos) {
  return {
    cliente: texto(datos.cliente, "el nombre del cliente", 70),
    contacto: texto(datos.contacto, "el contacto", 80, true),
    bicicleta: texto(datos.bicicleta, "la bicicleta", 90, true),
    notas: texto(datos.notas, "las notas", 1800, true),
  };
}

function verificarImporte(total, abono) {
  if (!entero(total, 0, 9999900) || !entero(abono, 0, total)) {
    throw new Error("El abono debe estar entre cero y el total de la orden.");
  }
}

function requiereBicicleta(estado) {
  return estado !== "reservada" && estado !== "cancelada";
}

function validarTurno(fecha, inicio, servicio, datos, ahora, idActual) {
  if (!fechaValida(fecha) || !horarios(fecha, servicio, datos.ordenes.filter((orden) => orden.id !== idActual), ahora, datos.catalogo, datos.horario).includes(inicio)) {
    throw new Error("El horario ya no está libre para ese servicio. Elige otro turno.");
  }
}

export function crearOrden(datos, ingreso, ahora = new Date()) {
  if (!idValido(ingreso.id) || datos.ordenes.some(({ id }) => id === ingreso.id)) throw new Error("No se pudo generar un número de orden único.");
  const servicio = Object.hasOwn(datos.catalogo, ingreso.servicioId) ? datos.catalogo[ingreso.servicioId] : undefined;
  if (!servicio?.activo) throw new Error("Elige un servicio activo.");
  const reservada = ingreso.turno !== null;
  if (reservada) validarTurno(ingreso.turno.fecha, ingreso.turno.inicio, ingreso.servicioId, datos, ahora);
  const total = ingreso.total ?? centavos(servicio.precio);
  const abono = ingreso.abono ?? 0;
  verificarImporte(total, abono);
  const ficha = detalle(ingreso);
  if (!reservada && !ficha.bicicleta) throw new Error("Identifica la bicicleta para registrar su recepción.");
  const orden = {
    id: ingreso.id,
    numero: datos.siguiente,
    servicioId: ingreso.servicioId,
    servicio: servicio.nombre,
    minutos: servicio.minutos,
    ...ficha,
    estado: reservada ? "reservada" : "recibida",
    fecha: reservada ? ingreso.turno.fecha : null,
    inicio: reservada ? ingreso.turno.inicio : null,
    fin: reservada ? ingreso.turno.inicio + servicio.minutos : null,
    total,
    abono,
    creada: ahora.toISOString(),
    actualizada: ahora.toISOString(),
  };
  return { ...datos, siguiente: datos.siguiente + 1, ordenes: [...datos.ordenes, orden] };
}

function cambiarOrden(datos, id, cambiar) {
  const orden = obtenerOrden(datos, id);
  const nueva = cambiar(orden);
  return { ...datos, ordenes: datos.ordenes.map((item) => item.id === id ? nueva : item) };
}

export function editarOrden(datos, id, valores, ahora = new Date()) {
  verificarImporte(valores.total, valores.abono);
  return cambiarOrden(datos, id, (orden) => {
    if (orden.estado === "cancelada") throw new Error("La orden está cancelada y conserva su historial.");
    if (orden.estado === "entregada" && valores.total !== orden.total) throw new Error("El total de una orden entregada ya está cerrado.");
    const ficha = detalle(valores);
    if (requiereBicicleta(orden.estado) && !ficha.bicicleta) throw new Error("Identifica la bicicleta para guardar esta orden.");
    return { ...orden, ...ficha, total: valores.total, abono: valores.abono, actualizada: ahora.toISOString() };
  });
}

export function avanzarOrden(datos, id, estado, ahora = new Date()) {
  return cambiarOrden(datos, id, (orden) => {
    if (!pasos(orden.estado).includes(estado)) throw new Error("La orden ya cambió de etapa. Revisa su estado actual.");
    if (requiereBicicleta(estado) && !orden.bicicleta) throw new Error("Registra la bicicleta en la ficha antes de avanzar.");
    if (estado === "cancelada" && orden.abono > 0) throw new Error("Registra primero la devolución del abono en la ficha si vas a cancelar.");
    return { ...orden, estado, actualizada: ahora.toISOString() };
  });
}

export function reprogramarOrden(datos, id, turno, ahora = new Date()) {
  return cambiarOrden(datos, id, (orden) => {
    if (orden.estado !== "reservada") throw new Error("Solo se pueden reprogramar reservas pendientes de recepción.");
    const catalogo = { ...datos.catalogo, [orden.servicioId]: { minutos: orden.minutos, activo: true } };
    validarTurno(turno.fecha, turno.inicio, orden.servicioId, { ...datos, catalogo }, ahora, orden.id);
    return { ...orden, fecha: turno.fecha, inicio: turno.inicio, fin: turno.inicio + orden.minutos, actualizada: ahora.toISOString() };
  });
}

export function situacionTurno(orden) {
  return orden.fecha ? orden.fecha + " · " + reloj(orden.inicio) : "Recepción directa";
}

export function migrarReservas(antiguas) {
  const datos = crearDatos();
  if (!Array.isArray(antiguas)) return datos;
  for (const item of antiguas) {
    if (!item || !idValido(item.id) || !fechaValida(item.fecha) || !Object.hasOwn(servicios, item.servicio)
      || !horarioValido(item.inicio) || typeof item.alias !== "string" || !item.alias.trim()
      || item.inicio + servicios[item.servicio].minutos > 1440
      || datos.ordenes.some((orden) => orden.id === item.id)) continue;
    const servicio = servicios[item.servicio];
    const fechahora = new Date(item.fecha + "T" + reloj(item.inicio) + ":00").toISOString();
    datos.ordenes.push({
      id: item.id, numero: datos.siguiente++, servicioId: item.servicio, servicio: servicio.nombre, minutos: servicio.minutos,
      cliente: item.alias.trim().slice(0, 70), contacto: "", bicicleta: "", notas: "", estado: "reservada",
      fecha: item.fecha, inicio: item.inicio, fin: item.inicio + servicio.minutos,
      total: centavos(servicio.precio), abono: 0, creada: fechahora, actualizada: fechahora,
    });
  }
  return datos;
}

export function validarRespaldo(entrada) {
  if (!entrada || entrada.formato !== "cadencia" || entrada.version !== 2 || !Array.isArray(entrada.ordenes)
    || !entrada.catalogo || Array.isArray(entrada.catalogo) || typeof entrada.catalogo !== "object") {
    throw new Error("El archivo debe ser un respaldo de Cadencia versión 2.");
  }
  let datos = guardarConfiguracion(crearDatos(), entrada.taller, entrada.horario);
  datos.catalogo = {};
  for (const [id, ficha] of Object.entries(entrada.catalogo)) datos = guardarServicio(datos, id, ficha);
  if (!Object.keys(datos.catalogo).length) throw new Error("El respaldo debe contener al menos un servicio.");
  const ids = new Set();
  const folios = new Set();
  const turnos = new Map();
  for (const orden of entrada.ordenes) {
    if (!orden || !idValido(orden.id) || !idValido(orden.servicioId) || ids.has(orden.id) || folios.has(orden.numero)
      || !entero(orden.numero, 1, 999999999) || !Object.hasOwn(etapas, orden.estado)
      || !entero(orden.minutos, 15, 240) || orden.minutos % 15
      || (orden.fecha === null ? orden.inicio !== null || orden.fin !== null || orden.estado === "reservada"
        : !fechaValida(orden.fecha) || !horarioValido(orden.inicio) || orden.fin !== orden.inicio + orden.minutos || orden.fin > 1440)
      || typeof orden.creada !== "string" || typeof orden.actualizada !== "string"
      || !Number.isFinite(Date.parse(orden.creada)) || !Number.isFinite(Date.parse(orden.actualizada))) {
      throw new Error("El respaldo contiene una orden inválida o duplicada.");
    }
    const servicio = texto(orden.servicio, "el servicio de la orden", 60);
    verificarImporte(orden.total, orden.abono);
    if (orden.fecha !== null && orden.estado !== "cancelada") {
      const delDia = turnos.get(orden.fecha) ?? [];
      if (delDia.some(({ inicio, fin }) => orden.inicio < fin && orden.fin > inicio)) {
        throw new Error("El respaldo contiene turnos superpuestos.");
      }
      delDia.push(orden);
      turnos.set(orden.fecha, delDia);
    }
    ids.add(orden.id);
    folios.add(orden.numero);
    datos.ordenes.push({ ...orden, ...detalle(orden), servicio });
    datos.siguiente = Math.max(datos.siguiente, orden.numero + 1);
  }
  if (entero(entrada.siguiente, datos.siguiente, 1000000000)) datos.siguiente = entrada.siguiente;
  return datos;
}
