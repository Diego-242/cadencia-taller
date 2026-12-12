import { fechaLocal, horarios, reloj, servicios } from "./agenda.mjs";

const clave = "cadencia-reservas-v1";
const formulario = document.querySelector("#reserva");
const { servicio, fecha, hora, alias } = formulario.elements;
const lista = document.querySelector("#reservas");
const status = document.querySelector("#status");
const guardar = formulario.querySelector('button[type="submit"]');
const fechaLegible = new Intl.DateTimeFormat("es", { day: "numeric", month: "short" });
const hoy = new Date();
const limite = new Date(hoy);
limite.setDate(hoy.getDate() + 30);
fecha.min = fechaLocal(hoy);
fecha.max = fechaLocal(limite);

function leer() {
  const contenido = JSON.parse(localStorage.getItem(clave) ?? "[]");
  return Array.isArray(contenido) ? contenido.filter((item) => item && Object.hasOwn(servicios, item.servicio)
    && typeof item.id === "string" && typeof item.alias === "string"
    && /^\d{4}-\d{2}-\d{2}$/.test(item.fecha) && !Number.isNaN(new Date(`${item.fecha}T12:00:00`).valueOf())
    && Number.isInteger(item.inicio) && item.fin === item.inicio + servicios[item.servicio].minutos) : [];
}

function editar(accion) {
  const actualizar = () => {
    const reservas = leer();
    const nuevo = accion(reservas);
    localStorage.setItem(clave, JSON.stringify(nuevo));
  };
  return navigator.locks ? navigator.locks.request(clave, actualizar) : Promise.resolve().then(actualizar);
}

const siguiente = new Date(hoy);
try {
  while (fechaLocal(siguiente) < fecha.max && horarios(fechaLocal(siguiente), servicio.value, leer()).length === 0) {
    siguiente.setDate(siguiente.getDate() + 1);
  }
} catch {
  status.textContent = "El navegador no pudo leer las reservas guardadas.";
}
fecha.value = fechaLocal(siguiente);

function actualizar() {
  try {
    const reservas = leer();
    const seleccion = hora.value;
    const opciones = horarios(fecha.value, servicio.value, reservas);
    hora.replaceChildren(...opciones.map((minutos) => new Option(reloj(minutos), String(minutos))));
    if (opciones.map(String).includes(seleccion)) {
      hora.value = seleccion;
    }
    if (opciones.length === 0) {
      hora.add(new Option("Sin horarios", ""));
    }
    guardar.disabled = opciones.length === 0;
    const detalle = servicios[servicio.value];
    document.querySelector("#estimate").textContent = `${detalle.minutos} min · USD ${detalle.precio}`;

    lista.replaceChildren();
    const vigentes = reservas.filter((reserva) => new Date(`${reserva.fecha}T${reloj(reserva.inicio)}:00`) > new Date());
    if (vigentes.length === 0) {
      lista.textContent = "Aún no hay turnos guardados.";
    }
    vigentes.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.inicio - b.inicio).forEach((reserva) => {
      const fila = document.createElement("article");
      const titulo = document.createElement("strong");
      const detalle = document.createElement("p");
      titulo.textContent = servicios[reserva.servicio].nombre;
      detalle.textContent = `${fechaLegible.format(new Date(`${reserva.fecha}T12:00:00`))}, ${reloj(reserva.inicio)} · ${reserva.alias}`;
      const cancelar = document.createElement("button");
      cancelar.type = "button";
      cancelar.className = "cancel";
      cancelar.textContent = "Cancelar turno";
      cancelar.addEventListener("click", async () => {
        try {
          await editar((actuales) => actuales.filter((item) => item.id !== reserva.id));
          actualizar();
          status.textContent = "Turno cancelado. El horario vuelve a estar disponible.";
        } catch {
          status.textContent = "No se pudo cancelar el turno.";
        }
      });
      fila.append(titulo, detalle, cancelar);
      lista.append(fila);
    });
  } catch {
    guardar.disabled = true;
    lista.textContent = "Agenda local no disponible.";
  }
}

servicio.addEventListener("change", actualizar);
fecha.addEventListener("input", actualizar);
document.querySelectorAll("[data-service]").forEach((enlace) => enlace.addEventListener("click", () => {
  servicio.value = enlace.dataset.service;
  actualizar();
}));
formulario.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const nombre = alias.value.trim();
  if (!nombre) {
    status.textContent = "Ingresa un alias.";
    alias.focus();
    return;
  }
  const dia = fecha.value;
  const servicioId = servicio.value;
  const inicio = Number(hora.value);
  try {
    await editar((reservas) => {
      if (dia < fecha.min || dia > fecha.max || !horarios(dia, servicioId, reservas).includes(inicio)) {
        throw new Error("El horario cambió. Elige otro turno disponible.");
      }
      return [...reservas, { id: crypto.randomUUID(), alias: nombre, servicio: servicioId, fecha: dia,
        inicio, fin: inicio + servicios[servicioId].minutos }];
    });
    alias.value = "";
    status.textContent = "Reserva de prueba guardada.";
  } catch (error) {
    status.textContent = error.name === "Error" ? error.message : "El navegador no pudo guardar la reserva.";
  }
  actualizar();
});
window.addEventListener("storage", ({ key }) => { if (key === clave) actualizar(); });
actualizar();
