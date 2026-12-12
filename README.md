# Cadencia Taller

Sitio de demostración para un taller de bicicletas ficticio. El cliente elige un servicio y ve únicamente los turnos que admiten su duración.

[Probar la demo](https://diego-santacruz-portafolio.ruralgull3.chatgpt.site/demos/cadencia-taller/)

- Catálogo con duración y precios de ejemplo.
- Disponibilidad de lunes a sábado, con pausa de mediodía y sin cruces entre turnos de prueba.
- Confirmación y cancelación. Las reservas se guardan en el navegador, y las pestañas del mismo origen se coordinan cuando admiten Web Locks.

## Ejecutar

Abre un servidor estático en esta carpeta. Con Node.js instalado, puedes usar `npx http-server . -p 4173` y abrir `http://localhost:4173`.

```sh
node --test pruebas.mjs
```

## Diseño

La lógica de agenda vive en `agenda.mjs`. La interfaz en `app.mjs` usa HTML y CSS sin dependencias. Los turnos son ficticios. Para conectarlo a un negocio real haría falta un sistema de reservas compartido.

Prototipo creado con apoyo de IA para el portafolio de Diego Santacruz.

**Imagen.** Portada de taller generada para la demo con la herramienta integrada de generación de imágenes y optimizada como `taller.jpg`.
