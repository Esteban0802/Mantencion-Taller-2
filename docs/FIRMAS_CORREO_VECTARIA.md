# Firmas corporativas de Vectaria

Diseño aprobado: logo oficial, fondo azul marino, acento verde y familia Inter/Segoe UI/Roboto/Arial. La tipografía del texto depende del cliente; el logo conserva su diseño. Las firmas usan tablas y estilos en línea para compatibilidad con correo.

## Envío automático

`functions/firmas-correo.js` agrega el pie al mensaje al procesar la cola. Conserva destinatario, remitente y Reply-To del Planificador. El logo se incorpora como PNG mediante Content-ID, desde un archivo local fijo (`functions/assets/vectaria-logo-firma.png`); no depende de que el cliente descargue el logo desde una web. Se incluye alternativa de texto. No se modifica la programación ni se reenvían correos previos.

La prueba MIME confirmó logo incorporado y Reply-To intacto. La suite unitaria completa pasó: 423 pruebas. No se enviaron correos de prueba para este cambio. La entrega corporativa pendiente de HostGator #34195 continúa siendo una investigación separada; la firma no se presenta como solución a ese problema.

## Administración en Titan

El usuario prefirió instalar la firma siguiendo instrucciones. No se accedió a su cuenta ni se modificó Titan. La sesión de Chrome solicitó iniciar sesión.

Archivo visual para copiar: `output/firmas-vectaria/firma-administracion.html`. Código alternativo: `output/firmas-vectaria/firma-administracion-codigo.txt`.

1. Abrir el archivo visual en el navegador y copiar su contenido (Ctrl+A, Ctrl+C).
2. En el correo web de admin@vectaria.cl: Configuración → Preferencias → Firmas → Añadir firma.
3. Nombrarla «Vectaria – Administración» y pegarla en el editor visual. Alternativamente, «Editar como HTML» permite pegar el contenido del archivo de código.
4. Guardar y establecerla como predeterminada para nuevos mensajes y, si se desea, respuestas/reenvíos.
5. Abrir un borrador nuevo y comprobar logo, correo y enlaces, sin necesidad de enviarlo.

La imagen pública usada por Titan respondió HTTP 200 con image/png en `https://app.vectaria.cl/img/vectaria-logo-official.png`. Algunos clientes bloquean imágenes externas hasta que el destinatario las permite.

Referencia consultada: https://support.titan.email/hc/en-us/articles/20635869728665-Creating-and-managing-email-signatures

Publicación completada: enviarCorreoProgramacion actualizado correctamente en overtrack-42387. El pie se aplica a los próximos mensajes procesados; la firma de Titan sigue pendiente de instalación por el usuario.
