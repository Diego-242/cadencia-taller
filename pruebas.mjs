import assert from "node:assert/strict";
import test from "node:test";
import { fechaLocal, horarios, reloj } from "./agenda.mjs";
import { avanzarOrden, crearDatos, crearOrden, editarOrden, migrarReservas, obtenerOrden, reprogramarOrden, validarRespaldo } from "./taller.mjs";

const lunes = "2027-01-04";
const domingo = new Date("2027-01-03T13:00:00");

test("la duración respeta el descanso y el cierre", () => {
  const lista = horarios(lunes, "completo", [], domingo);
  assert.ok(lista.includes(690));
  assert.ok(!lista.includes(720));
  assert.ok(lista.includes(990));
  assert.ok(!lista.includes(1020));
});

test("reserva y cancelación respetan los intervalos contiguos", () => {
  const ocupada = [{ fecha: lunes, inicio: 570, fin: 630 }];
  assert.deepEqual(horarios(lunes, "ajuste", ocupada, domingo).slice(0, 3), [540, 630, 660]);
  assert.deepEqual(horarios(lunes, "ajuste", [], domingo).slice(0, 3), [540, 570, 600]);
});

test("excluye horarios pasados, domingos y fechas imposibles", () => {
  assert.equal(horarios(lunes, "ajuste", [], new Date(`${lunes}T09:00:00`))[0], 570);
  assert.deepEqual(horarios(fechaLocal(domingo), "ajuste", [], domingo), []);
  assert.deepEqual(horarios("2027-02-30", "ajuste", [], domingo), []);
  assert.equal(reloj(570), "09:30");
});

const ingreso = {
  id: "orden-01", cliente: "Cliente de prueba", contacto: "", bicicleta: "Bicicleta urbana",
  notas: "Revisar freno", servicioId: "ajuste", turno: { fecha: lunes, inicio: 540 }, total: 1800, abono: 500,
};

test("mantiene el folio y la ficha desde la reserva hasta la entrega", () => {
  let datos = crearOrden(crearDatos(), ingreso, domingo);
  assert.equal(datos.siguiente, 2);
  assert.throws(() => avanzarOrden(datos, ingreso.id, "lista", domingo), /etapa/);
  datos = avanzarOrden(datos, ingreso.id, "recibida", domingo);
  assert.throws(() => editarOrden(datos, ingreso.id, { ...ingreso, bicicleta: "" }, domingo), /bicicleta/);
  datos = avanzarOrden(datos, ingreso.id, "reparando", domingo);
  datos = avanzarOrden(datos, ingreso.id, "lista", domingo);
  datos = avanzarOrden(datos, ingreso.id, "entregada", domingo);
  const orden = obtenerOrden(datos, ingreso.id);
  assert.deepEqual([orden.estado, orden.numero, orden.total - orden.abono], ["entregada", 1, 1300]);
  assert.throws(() => editarOrden(datos, ingreso.id, { ...ingreso, total: 1900 }, domingo), /cerrado/);
  assert.deepEqual(validarRespaldo(JSON.parse(JSON.stringify(datos))), datos);
});

test("impide cruces de horario y libera un turno al reprogramarlo", () => {
  let datos = crearOrden(crearDatos(), ingreso, domingo);
  assert.throws(() => crearOrden(datos, { ...ingreso, id: "orden-02" }, domingo), /horario/);
  datos = reprogramarOrden(datos, ingreso.id, { fecha: lunes, inicio: 570 }, domingo);
  datos = crearOrden(datos, { ...ingreso, id: "orden-02", abono: 0 }, domingo);
  datos = avanzarOrden(datos, "orden-02", "cancelada", domingo);
  assert.throws(() => avanzarOrden(datos, ingreso.id, "cancelada", domingo), /abono/);
  assert.equal(crearOrden(datos, { ...ingreso, id: "orden-03" }, domingo).ordenes.length, 3);
});

test("recupera reservas anteriores y rechaza una copia con folios repetidos", () => {
  const datos = migrarReservas([{ id: "reserva-v1", alias: "Ciclista", fecha: lunes, servicio: "ajuste", inicio: 540, fin: 570 }]);
  assert.equal(datos.ordenes[0].cliente, "Ciclista");
  assert.equal(datos.ordenes[0].estado, "reservada");
  assert.deepEqual(validarRespaldo(datos), datos);
  datos.ordenes.push({ ...datos.ordenes[0], id: "otra-reserva" });
  assert.throws(() => validarRespaldo(datos), /duplicada/);
});
