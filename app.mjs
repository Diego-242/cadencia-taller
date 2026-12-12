import { fechaLocal, horarios, reloj } from "./agenda.mjs";
import {
  avanzarOrden, centavos, crearDatos, crearOrden, editarOrden, etapas, folio,
  guardarConfiguracion, guardarServicio, migrarReservas, obtenerOrden, pasos,
  reprogramarOrden, siguienteEtapa, situacionTurno, validarRespaldo,
} from "./taller.mjs";

const clave = "cadencia-taller-v2";
const anterior = "cadencia-reservas-v1";
const moneda = new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" });
const amable = new Intl.DateTimeFormat("es-EC", { weekday: "short", day: "numeric", month: "short" });
const acciones = {
  recibida: "Marcar recibida", reparando: "Iniciar reparación", lista: "Marcar lista",
  entregada: "Registrar entrega", cancelada: "Cancelar orden",
};
const dias = [[1, "Lun"], [2, "Mar"], [3, "Mié"], [4, "Jue"], [5, "Vie"], [6, "Sáb"], [0, "Dom"]];

const $ = (selector) => document.querySelector(selector);
const menu = [...document.querySelectorAll("[data-panel]")];
const ordenForm = $("#orden-form");
const fichaForm = $("#ficha-form");
const programa = $("#reprogramar");
const servicioForm = $("#servicio-form");
const ajustesForm = $("#ajustes");

let datos = crearDatos();
let discoDisponible = true;
let fichaId = null;
let servicioId = null;
let respaldo = null;

function estado(id, mensaje = "", error = false) {
  const lugar = $("#" + id);
  lugar.textContent = mensaje;
  lugar.classList.toggle("error", error);
}

function cargar() {
  const actual = localStorage.getItem(clave);
  if (actual !== null) return validarRespaldo(JSON.parse(actual));
  const guardado = localStorage.getItem(anterior);
  return guardado ? migrarReservas(JSON.parse(guardado)) : crearDatos();
}

try {
  datos = cargar();
} catch {
  discoDisponible = false;
  estado("estado-general", "No se pudo leer el almacenamiento local. Descarga un respaldo antes de salir.", true);
}

function conBloqueo(operacion) {
  return navigator.locks ? navigator.locks.request(clave, operacion) : Promise.resolve().then(operacion);
}

function grabar(operacion) {
  return conBloqueo(() => {
    const vigentes = discoDisponible ? cargar() : datos;
    const nuevos = operacion(vigentes);
    if (discoDisponible) {
      try {
        localStorage.setItem(clave, JSON.stringify(nuevos));
      } catch {
        discoDisponible = false;
        $(".local-note").textContent = "El navegador no guardó los cambios. Descarga un respaldo antes de cerrar.";
      }
    }
    datos = nuevos;
    render();
  });
}

function nodo(tag, valor, clase) {
  const elemento = document.createElement(tag);
  if (valor != null) elemento.textContent = valor;
  if (clase) elemento.className = clase;
  return elemento;
}

function boton(texto, ejecutar, clase = "button soft") {
  const elemento = nodo("button", texto, clase);
  elemento.type = "button";
  elemento.addEventListener("click", ejecutar);
  return elemento;
}

function dinero(importe) {
  return moneda.format(importe / 100);
}

function minutos(hora) {
  if (!hora) return null;
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
}

function fechaDentro(plazo) {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() + plazo);
  return fechaLocal(fecha);
}

function nombreFecha(fecha) {
  return amable.format(new Date(fecha + "T12:00:00"));
}

function etiquetaEstado(orden) {
  return nodo("span", etapas[orden.estado], "badge badge-" + orden.estado);
}

function mostrarPanel(nombre, enfocar = false) {
  for (const opcion of menu) {
    const activo = opcion.dataset.panel === nombre;
    opcion.setAttribute("aria-selected", activo);
    opcion.tabIndex = activo ? 0 : -1;
    $("#panel-" + opcion.dataset.panel).hidden = !activo;
    if (activo && enfocar) opcion.focus();
  }
  if (nombre === "ajustes") cargarAjustes();
}

for (const control of menu) {
  control.addEventListener("click", () => mostrarPanel(control.dataset.panel));
  control.addEventListener("keydown", (evento) => {
    const indice = menu.indexOf(control);
    const posiciones = { ArrowLeft: (indice + menu.length - 1) % menu.length, ArrowRight: (indice + 1) % menu.length, Home: 0, End: menu.length - 1 };
    if (Object.hasOwn(posiciones, evento.key)) {
      evento.preventDefault();
      mostrarPanel(menu[posiciones[evento.key]].dataset.panel, true);
    }
  });
}
document.querySelectorAll("[data-panel-link]").forEach((control) => control.addEventListener("click", () => mostrarPanel(control.dataset.panelLink)));
document.querySelectorAll("[data-cerrar]").forEach((control) => control.addEventListener("click", () => control.closest("dialog").close()));

function meterOpciones(selector, opciones, preferida) {
  const seleccion = preferida ?? selector.value;
  selector.replaceChildren(...opciones.map(([valor, rotulo]) => new Option(rotulo, valor)));
  if (opciones.some(([valor]) => String(valor) === String(seleccion))) selector.value = seleccion;
  if (!opciones.length) selector.add(new Option("Sin opciones disponibles", ""));
}

function serviciosActivos(selector, preferida) {
  meterOpciones(selector, Object.entries(datos.catalogo).filter(([, ficha]) => ficha.activo).map(([id, ficha]) => [id, ficha.nombre]), preferida);
}

const filtro = $("#filtrar");
for (const [id, rotulo] of Object.entries(etapas)) filtro.add(new Option(rotulo, id));

function renderMetricas() {
  const abiertas = datos.ordenes.filter(({ estado }) => ["recibida", "reparando", "lista"].includes(estado));
  const saldo = datos.ordenes.reduce((total, orden) => total + (orden.estado !== "cancelada" ? orden.total - orden.abono : 0), 0);
  const metricas = [
    ["En el taller", abiertas.length, "Recibidas y en proceso"],
    ["Listas para entrega", abiertas.filter(({ estado }) => estado === "lista").length, "Esperan al cliente"],
    ["Saldo por cobrar", dinero(saldo), "Órdenes sin liquidar"],
  ];
  $("#metricas").replaceChildren(...metricas.map(([titulo, numero, nota]) => {
    const tarjeta = nodo("article", null, "metric");
    tarjeta.append(nodo("p", titulo), nodo("strong", numero), nodo("small", nota));
    return tarjeta;
  }));
}

function sinAcentos(valor) {
  return valor.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function renderOrdenes() {
  const busqueda = sinAcentos($("#buscar").value.trim());
  const ordenes = datos.ordenes.filter((orden) => (!filtro.value || orden.estado === filtro.value)
    && [folio(orden.numero), orden.cliente, orden.bicicleta, orden.servicio, orden.contacto].some((valor) => sinAcentos(valor).includes(busqueda)))
    .sort((a, b) => b.numero - a.numero);
  $("#resultados").textContent = ordenes.length + (ordenes.length === 1 ? " orden visible" : " órdenes visibles");
  const contenedor = $("#ordenes");
  contenedor.replaceChildren();
  if (!ordenes.length) {
    const texto = datos.ordenes.length ? "No hay órdenes que coincidan con los filtros." : "Crea la primera orden o carga un ejemplo para probar el flujo.";
    contenedor.append(nodo("p", texto, "empty"));
    return;
  }
  for (const orden of ordenes) {
    const fila = nodo("article", null, "order");
    const cliente = nodo("div", null, "order-info");
    cliente.append(nodo("small", folio(orden.numero)), nodo("strong", orden.cliente), nodo("p", orden.bicicleta || orden.servicio), nodo("p", situacionTurno(orden), "compact-date"));
    const turno = nodo("div", null, "order-date");
    turno.append(nodo("span", situacionTurno(orden)), nodo("small", orden.servicio));
    const saldo = nodo("div", null, "order-money");
    saldo.append(nodo("strong", dinero(orden.total)), nodo("small", orden.estado === "cancelada" ? "Orden cancelada" : "Saldo " + dinero(orden.total - orden.abono)));
    const accionesFila = nodo("div", null, "order-actions");
    accionesFila.append(etiquetaEstado(orden), boton("Abrir ficha", () => abrirFicha(orden.id)));
    fila.append(cliente, turno, saldo, accionesFila);
    contenedor.append(fila);
  }
}

function renderAgenda() {
  const selector = $("#agenda-servicio");
  serviciosActivos(selector);
  const fecha = $("#agenda-fecha").value;
  const turnos = datos.ordenes.filter((orden) => orden.fecha === fecha && orden.estado !== "cancelada").sort((a, b) => a.inicio - b.inicio);
  const lista = $("#turnos-del-dia");
  lista.replaceChildren();
  for (const orden of turnos) {
    const entrada = nodo("article", null, "appointment");
    const info = nodo("div");
    info.append(nodo("strong", reloj(orden.inicio) + " · " + orden.cliente), nodo("small", orden.servicio + " · " + etapas[orden.estado]));
    entrada.append(info, boton("Ficha", () => abrirFicha(orden.id), "button quiet"));
    lista.append(entrada);
  }
  if (!turnos.length) lista.append(nodo("p", "No hay turnos agendados en esta fecha.", "empty small"));
  const libres = horarios(fecha, selector.value, datos.ordenes, new Date(), datos.catalogo, datos.horario);
  const disponibles = $("#horarios");
  disponibles.replaceChildren(...libres.map((hora) => boton(reloj(hora), () => nuevaOrden("turno", selector.value, fecha, hora), "button quiet slot")));
  if (!libres.length) disponibles.append(nodo("p", "No hay horarios para el servicio elegido.", "empty small"));
  const { apertura, pausaDesde, pausaHasta, cierre } = datos.horario;
  $("#horario-visible").textContent = pausaDesde === null
    ? reloj(apertura) + " a " + reloj(cierre)
    : reloj(apertura) + " a " + reloj(pausaDesde) + " · " + reloj(pausaHasta) + " a " + reloj(cierre);
}

function renderCatalogo() {
  const tarjetas = Object.entries(datos.catalogo).map(([id, ficha]) => {
    const tarjeta = nodo("article", null, "service");
    const header = nodo("div", null, "service-top");
    header.append(nodo("span", ficha.minutos + " min"), nodo("span", ficha.activo ? "Activo" : "Inactivo", ficha.activo ? "badge badge-lista" : "badge badge-cancelada"));
    const detalle = nodo("div", null, "service-detail");
    detalle.append(nodo("strong", dinero(centavos(ficha.precio))), boton("Editar servicio", () => abrirServicio(id)));
    tarjeta.append(header, nodo("h4", ficha.nombre), nodo("p", ficha.descripcion), detalle);
    return tarjeta;
  });
  $("#servicios").replaceChildren(...tarjetas);
}

function render() {
  $("#workspace-name").textContent = datos.taller.nombre;
  $("#ejemplo").disabled = datos.ordenes.length !== 0;
  $("#quitar-ejemplo").hidden = !datos.ordenes.some((orden) => orden.id.startsWith("muestra-cadencia-"));
  renderMetricas();
  renderOrdenes();
  renderAgenda();
  renderCatalogo();
}

$("#buscar").addEventListener("input", renderOrdenes);
filtro.addEventListener("change", renderOrdenes);
$("#agenda-fecha").value = fechaDentro(0);
$("#agenda-fecha").addEventListener("input", renderAgenda);
$("#agenda-servicio").addEventListener("change", renderAgenda);
$("#nueva-orden").addEventListener("click", () => nuevaOrden());

function opcionesTurno(form, catalogo, servicio, id, hora) {
  const fecha = form.elements.fecha.value;
  const ordenes = datos.ordenes.filter((orden) => orden.id !== id);
  const opciones = horarios(fecha, servicio, ordenes, new Date(), catalogo, datos.horario);
  meterOpciones(form.elements.hora, opciones.map((inicio) => [String(inicio), reloj(inicio)]), hora);
}

function actualizarNuevaOrden(hora) {
  const agendada = ordenForm.elements.modo.value === "turno";
  $("#campos-turno").hidden = !agendada;
  ordenForm.elements.fecha.required = agendada;
  ordenForm.elements.hora.required = agendada;
  ordenForm.elements.bicicleta.required = !agendada;
  if (agendada) opcionesTurno(ordenForm, datos.catalogo, ordenForm.elements.servicio.value, null, hora);
}

function nuevaOrden(modo = "directa", servicio, fecha, hora) {
  ordenForm.reset();
  estado("estado-orden");
  serviciosActivos(ordenForm.elements.servicio, servicio);
  ordenForm.elements.modo.value = modo;
  ordenForm.elements.fecha.min = fechaDentro(0);
  ordenForm.elements.fecha.value = fecha ?? $("#agenda-fecha").value;
  const tarifa = datos.catalogo[ordenForm.elements.servicio.value];
  ordenForm.elements.total.value = tarifa ? tarifa.precio.toFixed(2) : "";
  actualizarNuevaOrden(hora);
  $("#dialog-orden").showModal();
}

ordenForm.elements.modo.addEventListener("change", () => actualizarNuevaOrden());
ordenForm.elements.fecha.addEventListener("input", () => actualizarNuevaOrden());
ordenForm.elements.servicio.addEventListener("change", () => {
  const tarifa = datos.catalogo[ordenForm.elements.servicio.value];
  ordenForm.elements.total.value = tarifa ? tarifa.precio.toFixed(2) : "";
  actualizarNuevaOrden();
});

function formularioOrden(form) {
  const valores = Object.fromEntries(new FormData(form));
  return { ...valores, total: centavos(valores.total), abono: centavos(valores.abono) };
}

ordenForm.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  try {
    const valores = formularioOrden(ordenForm);
    if (valores.modo === "turno" && !valores.hora) throw new Error("Elige un horario disponible.");
    const ingreso = { ...valores, id: crypto.randomUUID(), servicioId: valores.servicio,
      turno: valores.modo === "turno" ? { fecha: valores.fecha, inicio: Number(valores.hora) } : null };
    await grabar((actuales) => crearOrden(actuales, ingreso));
    const orden = obtenerOrden(datos, ingreso.id);
    $("#dialog-orden").close();
    estado("estado-general", folio(orden.numero) + " registrada.");
    abrirFicha(orden.id);
  } catch (error) {
    actualizarNuevaOrden();
    estado("estado-orden", error.message, true);
  }
});

function cargarFicha(id) {
  const orden = obtenerOrden(datos, id);
  $("#titulo-ficha").textContent = folio(orden.numero);
  $("#ficha-servicio").textContent = orden.servicio + " · " + dinero(orden.total);
  $("#ficha-fecha").textContent = orden.fecha ? nombreFecha(orden.fecha) + " · " + reloj(orden.inicio) : "Recepción directa";
  $("#ficha-estado").replaceChildren(etiquetaEstado(orden));
  $("#ficha-campos").disabled = orden.estado === "cancelada";
  fichaForm.elements.total.readOnly = orden.estado === "entregada";
  for (const campo of ["cliente", "contacto", "bicicleta", "notas"]) fichaForm.elements[campo].value = orden[campo];
  for (const campo of ["total", "abono"]) fichaForm.elements[campo].value = (orden[campo] / 100).toFixed(2);
  const opciones = [boton("Imprimir orden", () => imprimir(id))];
  const etapasDisponibles = pasos(orden.estado);
  if (etapasDisponibles.includes(siguienteEtapa(orden.estado))) {
    const siguiente = siguienteEtapa(orden.estado);
    opciones.unshift(boton(acciones[siguiente], () => avanzar(id, siguiente), "button primary"));
  }
  if (orden.estado === "lista") opciones.push(boton("Reabrir reparación", () => avanzar(id, "reparando")));
  if (etapasDisponibles.includes("cancelada")) opciones.push(boton("Cancelar orden", () => avanzar(id, "cancelada"), "button text caution"));
  $("#acciones-ficha").replaceChildren(...opciones);
  $("#seccion-reprogramar").hidden = orden.estado !== "reservada";
  if (orden.estado === "reservada") {
    programa.elements.fecha.min = fechaDentro(0);
    programa.elements.fecha.value = orden.fecha < fechaDentro(0) ? fechaDentro(0) : orden.fecha;
    revisarReprogramacion(orden.inicio);
  }
}

function abrirFicha(id) {
  fichaId = id;
  estado("estado-ficha");
  $("#seccion-reprogramar").open = false;
  cargarFicha(id);
  $("#dialog-ficha").showModal();
}

async function avanzar(id, destino) {
  try {
    await grabar((actuales) => avanzarOrden(actuales, id, destino));
    cargarFicha(id);
    estado("estado-ficha", "La orden pasó a " + etapas[destino].toLowerCase() + ".");
  } catch (error) {
    estado("estado-ficha", error.message, true);
  }
}

fichaForm.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  try {
    const id = fichaId;
    const valores = formularioOrden(fichaForm);
    await grabar((actuales) => editarOrden(actuales, id, valores));
    cargarFicha(id);
    estado("estado-ficha", "Ficha guardada.");
  } catch (error) {
    estado("estado-ficha", error.message, true);
  }
});

function revisarReprogramacion(hora) {
  const orden = obtenerOrden(datos, fichaId);
  const catalogo = { ...datos.catalogo, [orden.servicioId]: { minutos: orden.minutos, activo: true } };
  opcionesTurno(programa, catalogo, orden.servicioId, fichaId, hora);
}
programa.elements.fecha.addEventListener("input", () => revisarReprogramacion());
programa.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  try {
    if (!programa.elements.hora.value) throw new Error("Elige un horario disponible.");
    const turno = { fecha: programa.elements.fecha.value, inicio: Number(programa.elements.hora.value) };
    await grabar((actuales) => reprogramarOrden(actuales, fichaId, turno));
    cargarFicha(fichaId);
    estado("estado-ficha", "Horario actualizado.");
  } catch (error) {
    revisarReprogramacion();
    estado("estado-ficha", error.message, true);
  }
});

function abrirServicio(id) {
  servicioId = id ?? null;
  servicioForm.reset();
  estado("estado-servicio");
  $("#titulo-servicio").textContent = id ? "Editar servicio" : "Nuevo servicio";
  if (id) {
    const ficha = datos.catalogo[id];
    for (const campo of ["nombre", "descripcion", "minutos", "precio"]) servicioForm.elements[campo].value = ficha[campo];
    servicioForm.elements.activo.checked = ficha.activo;
  }
  $("#dialog-servicio").showModal();
}
$("#nuevo-servicio").addEventListener("click", () => abrirServicio());
servicioForm.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  try {
    const valores = Object.fromEntries(new FormData(servicioForm));
    const ficha = { ...valores, precio: centavos(valores.precio) / 100, minutos: Number(valores.minutos), activo: servicioForm.elements.activo.checked };
    const id = servicioId ?? crypto.randomUUID();
    await grabar((actuales) => guardarServicio(actuales, id, ficha));
    $("#dialog-servicio").close();
    estado("estado-general", "Servicio guardado.");
  } catch (error) {
    estado("estado-servicio", error.message, true);
  }
});

for (const [id, nombre] of dias) {
  const label = nodo("label", null, "day");
  const campo = document.createElement("input");
  campo.type = "checkbox";
  campo.name = "dias";
  campo.value = id;
  label.append(campo, nodo("span", nombre));
  $("#dias").append(label);
}

function cargarAjustes() {
  for (const campo of ["nombre", "contacto"]) ajustesForm.elements[campo].value = datos.taller[campo];
  for (const campo of ["apertura", "cierre", "pausaDesde", "pausaHasta"]) {
    ajustesForm.elements[campo].value = datos.horario[campo] === null ? "" : reloj(datos.horario[campo]);
  }
  for (const campo of ajustesForm.elements.dias) campo.checked = datos.horario.dias.includes(Number(campo.value));
}

ajustesForm.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  try {
    const valores = new FormData(ajustesForm);
    const taller = { nombre: valores.get("nombre"), contacto: valores.get("contacto") };
    const horario = { dias: valores.getAll("dias").map(Number), apertura: minutos(valores.get("apertura")), cierre: minutos(valores.get("cierre")),
      pausaDesde: minutos(valores.get("pausaDesde")), pausaHasta: minutos(valores.get("pausaHasta")) };
    await grabar((actuales) => guardarConfiguracion(actuales, taller, horario));
    estado("estado-general", "Horario del taller actualizado.");
  } catch (error) {
    estado("estado-general", error.message, true);
  }
});

$("#exportar").addEventListener("click", () => {
  const archivo = new Blob([JSON.stringify(datos, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = "cadencia-respaldo-" + fechaDentro(0) + ".json";
  enlace.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
});
$("#importar").addEventListener("click", () => $("#archivo-respaldo").click());
$("#archivo-respaldo").addEventListener("change", async (evento) => {
  const archivo = evento.target.files[0];
  evento.target.value = "";
  if (!archivo) return;
  try {
    if (archivo.size > 5_000_000) throw new Error("El respaldo debe pesar menos de 5 MB.");
    respaldo = validarRespaldo(JSON.parse(await archivo.text()));
    $("#resumen-respaldo").textContent = respaldo.taller.nombre + " · " + respaldo.ordenes.length + " órdenes";
    $("#dialog-restaurar").showModal();
  } catch (error) {
    estado("estado-general", error instanceof SyntaxError ? "El archivo no contiene JSON válido." : error.message, true);
  }
});
$("#confirmar-restaurar").addEventListener("click", async () => {
  if (!respaldo) return;
  const copia = respaldo;
  try {
    await conBloqueo(() => {
      localStorage.setItem(clave, JSON.stringify(copia));
      datos = copia;
      discoDisponible = true;
    });
    respaldo = null;
    $("#dialog-restaurar").close();
    cargarAjustes();
    $(".local-note").textContent = "Cadencia funciona como puesto de trabajo local. Los datos permanecen en este navegador.";
    render();
    estado("estado-general", "Respaldo restaurado.");
  } catch {
    $("#dialog-restaurar").close();
    estado("estado-general", "No se pudo guardar el respaldo en este navegador. Se conservaron los datos que estaban abiertos.", true);
  }
});

function imprimir(id) {
  const orden = obtenerOrden(datos, id);
  const ticket = $("#copia-impresa");
  const titulo = nodo("header");
  titulo.append(nodo("h1", datos.taller.nombre), nodo("p", datos.taller.contacto), nodo("h2", "Orden de servicio " + folio(orden.numero)));
  const detalle = nodo("dl");
  const campos = [
    ["Cliente", orden.cliente], ["Contacto", orden.contacto || "Por registrar"], ["Bicicleta", orden.bicicleta || "Por registrar"],
    ["Servicio", orden.servicio], ["Entrada", situacionTurno(orden)], ["Estado", etapas[orden.estado]],
    ["Total", dinero(orden.total)], ["Importe recibido", dinero(orden.abono)], ["Saldo", orden.estado === "cancelada" ? "Orden cancelada" : dinero(orden.total - orden.abono)],
  ];
  for (const [campo, valor] of campos) {
    const linea = nodo("div");
    linea.append(nodo("dt", campo), nodo("dd", valor));
    detalle.append(linea);
  }
  ticket.replaceChildren(titulo, detalle, nodo("h3", "Observaciones"), nodo("p", orden.notas || "Sin observaciones", "print-notes"));
  window.print();
}

$("#ejemplo").addEventListener("click", async () => {
  try {
    await grabar((actuales) => {
      if (actuales.ordenes.length) return actuales;
      const servicios = Object.entries(actuales.catalogo).filter(([, item]) => item.activo);
      if (!servicios.length) throw new Error("Activa un servicio antes de cargar el ejemplo.");
      const ejemplos = [
        ["Nora Vega", "Giant Escape 2 azul", "Revisar ruido en el pedalier al subir.", "reparando"],
        ["Elías Torres", "Trek Marlin 5 negra", "Frenos calibrados; bicicleta lista para retirar.", "lista"],
        ["Lucía Paredes", "Specialized Sirrus gris", "Solicitó revisión al final de la tarde.", "reservada"],
      ];
      return ejemplos.reduce((resultado, [cliente, bicicleta, notas, etapa], indice) => {
        const id = "muestra-cadencia-" + indice;
        const [servicioId, servicio] = servicios[indice % servicios.length];
        const fecha = Array.from({ length: 8 }, (_, dia) => fechaDentro(dia + 1))
          .find((dia) => horarios(dia, servicioId, resultado.ordenes, new Date(), resultado.catalogo, resultado.horario).length > 0);
        const turno = etapa === "reservada" && fecha ? { fecha, inicio: horarios(fecha, servicioId, resultado.ordenes, new Date(), resultado.catalogo, resultado.horario)[0] } : null;
        let actualizado = crearOrden(resultado, { id, cliente, contacto: "", bicicleta, notas, servicioId, turno, abono: indice === 1 ? centavos(servicio.precio) : 0 });
        if (etapa === "reparando" || etapa === "lista") actualizado = avanzarOrden(actualizado, id, "reparando");
        if (etapa === "lista") actualizado = avanzarOrden(actualizado, id, "lista");
        return actualizado;
      }, actuales);
    });
    mostrarPanel("operacion");
    estado("estado-general", "Se cargaron órdenes de ejemplo. Puedes retirarlas desde Ajustes.");
  } catch (error) {
    estado("estado-general", error.message, true);
  }
});
$("#quitar-ejemplo").addEventListener("click", async () => {
  try {
    await grabar((actuales) => ({ ...actuales, ordenes: actuales.ordenes.filter((orden) => !orden.id.startsWith("muestra-cadencia-")) }));
    estado("estado-general", "Órdenes de ejemplo retiradas.");
  } catch (error) {
    estado("estado-general", error.message, true);
  }
});

window.addEventListener("storage", ({ key }) => {
  if (key !== clave || !discoDisponible) return;
  try {
    datos = cargar();
    render();
  } catch {
    estado("estado-general", "Otra pestaña cambió los datos. Comprueba que el respaldo sea válido.", true);
  }
});

if (!discoDisponible) $(".local-note").textContent = "El navegador no pudo abrir el almacenamiento local. Descarga un respaldo antes de cerrar.";
render();
