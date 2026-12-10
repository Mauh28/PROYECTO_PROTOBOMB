# MOD C — Arduino, ESP32 y hardware

[Contratos compartidos](../../AGENTS.md) · [Instalación, bibliotecas y montaje](../../MOD%20C%20Arduino/README.md)

El firmware `BombaARD_POST_BTv1.ino` verifica continuidad y comunica posiciones físicas; no identifica colores ni decide qué cable gana. Las posiciones `1`–`5` corresponden respectivamente a GPIO `32`, `25`, `33`, `27`, `26` (`INPUT_PULLUP`; conectado = `LOW`).

| Canal actual | Comportamiento |
| --- | --- |
| Android ↔ ESP32 | UART2 a `9600`, RX `16`, TX `17`. A `INICIAR\n` responde `TRUE\n` si hay continuidad en los cinco cables o `FALSE\n` si falta alguno. |
| ESP32 → servidor | Socket.IO v4, sala `arduino`, registro `registrar_cliente`. Al detectar una desconexión, encola la posición y envía `cable_desconectado`, por ejemplo `{"posicion":3}`. |
| Servidor → ESP32 | `estado_actualizado` permite reconocer una partida activa. `corte_fallido` debe producir un aviso corto del buzzer (GPIO 13). Tras observar una partida activa, `resultado_juego` produce campana en victoria o explosión en derrota. El montaje no lleva LEDs. |

**Para la integración:** la cola actual guarda solo posiciones, sin `partida_id`. La marca de partida activa controla el sonido de resultado, no la detección de cortes. Comprobar con E que un corte fuera de partida o pendiente de una partida anterior no altere la siguiente. No añadir un segundo canal HTTP para los cortes. El firmware actual todavía responde a `corte_fallido` con el LED integrado de la placa; sustituirlo por un aviso corto del buzzer, ya que el montaje no lleva LEDs.

**Pendiente con B y F:** con el ESP32 a la izquierda, comprobar en la placa real que los cables de izquierda a derecha activan las posiciones `1` a `5`. Entregar los dos orificios por posición para alinear plantilla y HUD. El mapa de GPIO no identifica por sí solo las casillas de la protoboard.
