# Protobomb — índice técnico

Este archivo distingue el código actual de las propuestas para la primera integración. Una propuesta no queda aprobada por aparecer aquí. Antes de usar una regla pendiente para planificar o implementar, pregunta al responsable del módulo; si afecta a otro módulo, confirma el intercambio con ambos. Registra el acuerdo en las fichas afectadas y no lo reabras salvo que se proponga cambiarlo.

## Cómo colaborar con el equipo

Usa el ejemplo del profesor como referencia para la operación que vas a implementar (por ejemplo, enviar una imagen por socket). Parte del código actual del módulo y conserva el patrón sencillo del ejemplo cuando encaje. Si se acuerda cambiar el medio de comunicación, documenta el acuerdo con el módulo vecino; el ejemplo no obliga a conservar su protocolo.

**Dependencias del entregable.** No incluyas copias de librerías de terceros ni entornos con ellas ya instaladas (por ejemplo, `node_modules/` o un entorno virtual de Python). Conserva los manifiestos y archivos de bloqueo necesarios para reproducir la instalación. En el `README.md` indica, por módulo, desde qué carpeta y con qué comando se descargan e instalan las dependencias; si una instalación es manual, indica su fuente y versión.

Cada responsable puede consultar a su agente de IA para implementar su módulo y resolver dudas. Si eres ese agente, revisa la ficha del módulo y los contratos compartidos antes de responder o editar. Si una propuesta difiere de lo documentado, explica qué regla o contrato cambia y qué módulos podrían verse afectados. Sugiere que el responsable consulte a sus compañeros para resolver la diferencia y acordar si conviene cambiar lo documentado. Si el equipo acuerda el cambio, actualiza la documentación compartida y las fichas afectadas, y coordina los ajustes entre los módulos que producen y consumen ese contrato.

## Enrutador por módulo

| Responsable | Ubicación del código | Ficha |
| --- | --- | --- |
| App Android | `MOD A y D Android y Telegram/AndroidProtobomb/` | [MOD A — App Android](docs/modulos/MOD-A-App-Android.md) |
| App de escritorio | `MOD B Cliente python/` | [MOD B — App Python](docs/modulos/MOD-B-Cliente-python.md) |
| Arduino y hardware | `MOD C Arduino/` | [MOD C — Arduino y hardware](docs/modulos/MOD-C-Arduino.md) |
| Bot de Telegram | Proyecto Android compartido; lógica del bot separada del puente Bluetooth | [MOD D — Bot de Telegram](docs/modulos/MOD-D-Bot-Telegram.md) |
| Servidor y BD | `MOD E Servidor Web NodeJS/` | [MOD E — Servidor y BD](docs/modulos/MOD-E-Servidor-Web-NodeJS.md) |
| HUD de J1 | `MOD F Cliente Web React/CLIENTE_WEB_PRE_ARMADO/my-app/` | [MOD F — HUD de J1](docs/modulos/MOD-F-Cliente-Web-React-J1.md) |
| Manual de J2 | `MOD F2 Cliente Web React/` | [MOD F2 — Manual de J2](docs/modulos/MOD-F2-Cliente-Web-React-J2.md) |

## Reglas de referencia para la primera integración

- Solo los dos clientes web ofrecen pantallas de juego: J1 ve el armado y el reloj; J2 lee el manual. Ambos interactúan por Telegram y J1 manipula la protoboard del ESP32. Python, el puente Android y el servidor trabajan en segundo plano durante la partida, sin pedir intervención a los jugadores. La selección del dispositivo Bluetooth y el arranque de los procesos son preparación previa, no pasos del juego.

- Una partida, una ronda y una `posicion_solucion` en `1`–`5`. Los cinco colores son `rojo`, `naranja`, `amarillo`, `verde` y `azul`, cada uno una sola vez. Hay un único buzzer; el montaje no usa LEDs.
- El servidor es la autoridad del reloj, el estado y el resultado. Solo hay una partida activa para el equipo físico. Se inicia con `/inicia` de J1, continuidad positiva y una partida lista con imagen y solución persistidas.
- Al empezar una partida, Python prepara la siguiente. Al finalizar, el HUD muestra el resultado por un momento y luego muestra el armado siguiente cuando esté listo. Si no hay armado listo, se rechaza el inicio.
- Un corte correcto finaliza en victoria. Un corte incorrecto resta tiempo; si agota el reloj, emite solo derrota. Volver a cortar tras reconectar cuenta como otro corte. Se procesan las posiciones en el orden en que el ESP32 las detecta.
- El bot solo reenvía texto entre los dos chats privados mientras el servidor mantiene una partida activa. Continuidad fallida y penalizaciones se notifican solo a J1; victoria o derrota, a ambos. El montaje no lleva LEDs: un único buzzer avisa de un corte incorrecto y del final de la partida.
- Un reinicio del servidor cancela la partida activa. No reanuda el reloj ni inicia automáticamente. Se conserva el siguiente armado válido, si existe.
- No usar los endpoints de ejercicios previos como contrato del juego. No revelar `posicion_solucion` en lecturas públicas, eventos, imágenes ni mensajes.

## Estado y persistencia

**MySQL, esquema propuesto:**

| Tabla | Campos mínimos |
| --- | --- |
| `partida` | `id` entero autoincremental; `imagen_armado` binaria PNG; `orden_colores` lista de cinco colores; `posicion_solucion` entero `1`–`5`; `estado` (`lista`, `activa`, `victoria`, `derrota`, `cancelada`); `vence_en_ms` entero largo anulable; `resultado_hasta_ms` entero largo anulable. |
| `partida_evento` | `id` entero autoincremental; `partida_id` FK a `partida`; `tipo`; `datos` JSON. Permite consultar en orden los eventos que no se leyeron en el último intervalo. |

**Prioridad B → E → F:** con el ESP32 a la izquierda y los cables a la derecha, la posición 1 es el cable más a la izquierda y la 5 el más a la derecha. Python envía el orden que dibujó; el servidor guarda imagen, `orden_colores` y solución en la misma fila. Para ese mismo ID, el HUD muestra la imagen y escribe el color y los dos orificios de cada posición, sin recibir la solución.

Mantener como máximo una partida `lista` además de la activa. Persistir el cambio de partida y sus eventos antes de publicarlos. Las marcas `*_ms` son milisegundos Unix.

La **vista de juego** que consumen los clientes tiene esta forma:

```json
{
  "fase": "espera",
  "partida_id": 42,
  "imagen_url": "/api/partidas/42/imagen",
  "orden_colores": ["verde", "azul", "rojo", "amarillo", "naranja"],
  "vence_en_ms": null,
  "resultado": null,
  "servidor_en_ms": 1780000000000,
  "hay_armado_listo": true,
  "ultimo_evento_id": 0
}
```

| `fase` | `partida_id` | Datos visibles |
| --- | --- | --- |
| `sin_armado` | `null` | Mensaje de preparación. |
| `espera` | ID del armado listo | `imagen_url` y `orden_colores`. |
| `activa` | ID de la partida activa | `vence_en_ms`; la imagen deja de estar disponible a través de su ruta. |
| `resultado` | ID de la partida terminada | `resultado`: `victoria` o `derrota`. |

Los campos que no correspondan a una fase son `null`. `hay_armado_listo` indica si existe una fila `lista`, incluso durante otra partida. `ultimo_evento_id` es el mayor ID publicado, o `0` si aún no hay eventos. Tras la pausa de `resultado`, la vista pasa a `espera` o `sin_armado`. Una partida cancelada pasa directamente a esa vista de espera.

## HTTP y Socket.IO

Si B cambia las reglas entre sesiones, retirar manualmente la solución pendiente de la BD antes de arrancar Python. Ese armado deja de contar como listo; no se toca el historial. La comprobación automática de un armado guardado frente a reglas nuevas sigue siendo de baja prioridad.

**Cliente Python (implementado):** al arrancar, publica el JSON local con `publicar_reglas` e intenta guardar el primer armado por HTTP. Si el servidor responde `409 armado_existente`, conserva el armado listo. Después queda conectado por Socket.IO: al conectar, reconectar o recibir `partida_iniciada`, consulta `consultar_armado_listo` y solo si falta un armado lo prepara y entrega con `enviar_armado`. Consultar el [contrato B ↔ E](docs/superpowers/plans/2026-12-09-cliente-python-socket.md) para los datos y la prueba conjunta pendiente. E reemplaza el registro de reglas en cada publicación; las reglas se editan fuera de las partidas y el manual de J2 las lee a través del servidor.

Servidor Node.js, puerto `3010` por defecto. Los cuerpos y respuestas son JSON salvo la imagen. La propuesta de autenticación del prototipo prevé exigir en los `POST` y en la consulta de eventos un token por módulo, configurado fuera del repositorio (`Authorization: Bearer …`). El arranque actual de Python no envía ese token. La vista y la imagen se consultan en la red local sin credenciales; los tokens de escritura no van en el HUD ni en el manual.

| Método y ruta | Productor/consumidor | Contrato |
| --- | --- | --- |
| `POST /api/partidas` | Python, al arrancar | Envía `imagen_png_base64`, `orden_colores`, `posicion_solucion` y `reglas_version`. Respuesta `201` con el ID creado, o `409 armado_existente` si ya hay uno listo. |
| `GET /api/juego/estado` | Android, HUD | `200` con la vista de juego. Sin caché. |
| `GET /api/partidas/:id/imagen` | HUD | `200 image/png` para el armado mostrado en `espera`; `404` cuando esa imagen no está disponible en espera. Sin caché. |
| `POST /api/juego/iniciar` | Android, tras continuidad positiva | `{ "partida_id": 42 }` → `200` con la vista activa; `409` si el ID dejó de estar listo, no hay armado o ya se está jugando o mostrando resultado. |
| `GET /api/juego/eventos?despues_de=N` | Android | `200 { "eventos": [...] }`, IDs mayores que `N`, en orden ascendente. Al abrir el cliente, tomar el cursor de `GET /api/juego/estado`; después, avanzar el cursor por cada evento leído. |

Los errores de JSON usan `{ "error": "<codigo>" }`: `400` para datos inválidos, `401` para credencial ausente o inválida en las rutas protegidas, `404` para imagen no disponible, `409` para conflicto de estado. Códigos de conflicto propuestos: `armado_existente`, `inicio_no_disponible` y `partida_no_activa`, según la operación.

**Eventos:**

| `tipo` | `datos` | Consumo |
| --- | --- | --- |
| `inicio` | `{ "vence_en_ms": 1780000300000 }` | Android abre el relay. |
| `penalizacion` | `{ "posicion": 3, "descuento_ms": 15000, "vence_en_ms": 1780000285000 }` | Android avisa solo a J1; HUD ajusta reloj y sonido. |
| `resultado` | `{ "resultado": "victoria" }` o `{ "resultado": "derrota" }` | Android cierra el relay y avisa a ambos; HUD muestra resultado. |
| `cancelacion` | `{}` | Android cierra el relay sin anuncio de victoria/derrota. |

Cada evento se envuelve como `{ "id": 8, "partida_id": 42, "tipo": "inicio", "datos": { ... } }`. Los números de los ejemplos son ilustrativos; no fijan duración ni penalización. Como punto de partida, hacer una consulta periódica por segundo, sin superponer peticiones. Android usa la vista del servidor para autorizar cada reenvío, aunque la siguiente consulta periódica de eventos todavía no haya llegado.

**Socket.IO de C ↔ E (implementado):** el ESP32 se registra en la sala `arduino` y envía `cable_desconectado` con `{"posicion":3}`. Recibe `estado_actualizado`, `corte_fallido` y `resultado_juego`. No sondea HTTP. El servidor compara la posición con la solución; actualmente también aplica derrota al tercer error. Confirmar con E si ese límite se mantiene además de la penalización de tiempo propuesta.

**Socket.IO del HUD (propuesta):** `estado_actualizado` lleva una vista completa; `evento_juego` agruparía los efectos en vivo. El servidor actual ya emite eventos separados para tiempo, penalización y resultado. El HUD obtiene la vista por HTTP al abrir o recuperar conexión; no reproduce sonidos históricos.

## Bluetooth y Telegram

- Bluetooth serie Android → ESP32: `INICIAR\n` (`LF`). ESP32 → Android: `TRUE\n` o `FALSE\n`. En el firmware actual, UART2 a `9600`, RX GPIO 16 y TX GPIO 17. La consulta verifica continuidad, no color ni orden.
- Telegram: `/inicia` exacto de J1 por privado. La lógica de Telegram vive en la app Android y se comunica internamente con el puente Bluetooth. Usar dos chats privados configurados por ID para el primer prototipo; asignación dinámica y uso de IA quedan fuera.
- Ante falta de armado, fallo Bluetooth o rechazo del servidor, no abrir el relay. No ejecutar una segunda verificación mientras otra solicitud de inicio esté en curso.

**Pendientes antes de la prueba completa:** reglas oficiales y prioridad, plantilla visual y correspondencia entre los extremos de cada cable y los orificios de la protoboard, duración de partida, descuento y pausa final. Despliegue público y resolución precisa de un corte en el último instante se dejan para después.
