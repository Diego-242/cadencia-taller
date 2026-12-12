import assert from "node:assert/strict";
import test from "node:test";
import { fechaLocal, horarios, reloj } from "./agenda.mjs";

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
