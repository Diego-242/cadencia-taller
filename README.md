# Cadencia Taller

Puesto de trabajo para un taller de bicicletas. Gestiona los turnos, la recepción y la entrega desde una misma ficha.

[Probar la demo](https://diego-santacruz-portafolio.ruralgull3.chatgpt.site/demos/cadencia-taller/)

## Flujo de trabajo

1. En **Ajustes**, registra el nombre y contacto del taller y configura sus días de apertura, jornada y pausa. En **Servicios**, gestiona el catálogo, precios y duración de cada trabajo.
2. Crea una orden en **Agenda** para una visita futura o usa **Nueva orden** cuando la bicicleta ya esté en el taller. Registra el cliente, la bicicleta, el trabajo, el total y el abono. La agenda evita cruces según el horario y la duración del servicio.
3. Desde la ficha de la orden, reprograma la reserva o registra la recepción, reparación y entrega. La ficha conserva su folio y muestra el saldo. Usa **Imprimir orden** para compartir el documento impreso o guardarlo como PDF.
4. Busca órdenes por folio, cliente o bicicleta y filtra por etapa. Para practicar, usa **Cargar ejemplo**. Puedes retirar las órdenes ficticias desde **Ajustes**.

## Datos y copias

El flujo está pensado para un puesto, en un equipo y perfil de navegador. Las pestañas de ese origen se coordinan cuando admiten Web Locks. Desde **Ajustes**, descarga un respaldo JSON y verifica que puedas restaurarlo antes de migrar de equipo. Las citas de la primera versión se recuperan al abrir la actualización en el mismo navegador.

## Ejecutar

Abre un servidor estático en esta carpeta. Con Node.js instalado, puedes usar `npx http-server . -p 4173` y abrir `http://localhost:4173`.

```sh
node --test pruebas.mjs
```

## Diseño

La disponibilidad se calcula en `agenda.mjs`. `taller.mjs` administra órdenes, estados, importes y copias, y `app.mjs` conecta esas reglas a la interfaz. La demostración pública usa un espacio local por navegador.

Prototipo creado con apoyo de IA para el portafolio de Diego Santacruz.

**Imagen.** Portada de taller generada para la demo con la herramienta integrada de generación de imágenes y optimizada como `taller.jpg`.
