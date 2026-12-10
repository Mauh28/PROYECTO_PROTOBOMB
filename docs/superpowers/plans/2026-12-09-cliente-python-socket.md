# Cliente Python persistente por Socket.IO

Desde `MOD B Cliente python/`, ejecutar `python Crear_Imagen_Pre-Armado.py`.
La implementación está en [Crear_Imagen_Pre-Armado.py](../../../MOD%20B%20Cliente%20python/Crear_Imagen_Pre-Armado.py).

## Arranque

1. Leer `reglas.json` y publicarlo una vez con `publicar_reglas`. MOD E
   reemplaza el registro único y confirma con `{ok: true, version}` después
   de guardarlo. El manual intenta `consultar_reglas` por Socket.IO y usa
   `GET /api/reglas` como respaldo para leer el registro vigente.
2. Intentar el primer armado con `POST /api/partidas`. Tanto el armado
   inicial como los siguientes comparten el generador: del mismo sorteo
   salen `imagen_png_base64`, `orden_colores` y `posicion_solucion`.
   `reglas_version` identifica el JSON utilizado para calcular la solución.
   Si el servidor devuelve `409 armado_existente`, conservar el que ya está
   listo y continuar. Si falla la publicación, todavía se intenta el POST,
   pero se informa del fallo y no se inicia la escucha con reglas sin confirmar.
3. Abrir la conexión persistente, identificada con `auth: {modulo: "python"}`.
   Mantener el proceso en ejecución hasta detenerlo con `Ctrl+C`.

## Preparación del siguiente armado

- Al conectar, reconectar o recibir `partida_iniciada`, consultar
  `consultar_armado_listo`. La confirmación incluye
  `{ok: true, hay_armado_listo, partida_id, reglas_version}`. Si ya hay uno,
  conservarlo y avisar si su versión no coincide.
- Si falta, llamar a `enviar_armado` con los cuatro campos del generador.
  MOD E lo guarda como `lista` y responde `{ok: true, partida_id}` tras
  el guardado, o `{ok: false, error: "armado_existente"}` si ya hay otro.
  Si el envío no se confirma, Python vuelve a consultar antes de reenviar.
  Solo el bucle principal genera y envía armados; los eventos lo despiertan.
- Publicar cambios de reglas fuera de una partida y subir la versión al
  cambiar el contenido. Si hay un armado pendiente de otra versión,
  coordinar su retiro con MOD E antes de usar el nuevo manual.

## Pendiente de integración con MOD E

Emitir `partida_iniciada` con el ID de la partida activa **después** de que
MySQL confirme el paso de `lista` a `activa`. Si se emite antes, Python
puede consultar y encontrar como pendiente el armado que acaba de empezar.
Evaluar los cortes contra el ID activo aunque se guarde el siguiente armado.

En la prueba conjunta, iniciar una partida, verificar que Python guarda la
siguiente y comprobar que un corte se sigue evaluando contra la solución de
la partida activa.
