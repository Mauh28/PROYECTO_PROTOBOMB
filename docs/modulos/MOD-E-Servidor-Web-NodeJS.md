# MOD E — Servidor Web y MySQL

[Índice y contratos compartidos](../../AGENTS.md)

**Propósito.** Escuchar a los módulos, guardar armados y resolver cada corte. Node.js es la autoridad de cuándo empieza y termina la partida y de cuánto tiempo queda.

**Stack y estructura actual.** `app.js` monta Express y Socket.IO. `models/estadoJuego.js` gestiona la partida, el reloj y los cortes; `sockets/juegoSocket.js` comunica estado, tiempo y resultados a las salas de HUD y Arduino. El firmware actual sigue enviando a `/users`.

## Contrato y ciclo de vida

**Estado actual con B:** `app.js` monta `POST /api/partidas`. La ruta guarda el PNG y la posición en `solucion` (creada por `script BD.sql`), registra el armado listo y responde `201 { partida_id }`. Las lecturas de imágenes no exponen el valor numérico. Faltan `orden_colores`, publicación de reglas y eventos de B; conservar el POST mientras lo use Python.

- Montar las rutas documentadas en [HTTP y Socket.IO](../../AGENTS.md#http-y-socketio) en `app.js`, en el mismo servidor que Socket.IO (`PORT`, por defecto `3010`). Aplicar la migración propuesta para `partida` y `partida_evento`. La lectura de imágenes devuelve `image/png`; los demás intercambios usan JSON.
- Al arrancar B, guardar el JSON de reglas recibido por socket aunque ya exista una copia. Responder a su consulta indicando si hay un armado listo con imagen y solución. Recibir el PNG y la posición `1`–`5` juntos y avisar a B al iniciar cada partida. Sin solución guardada, no iniciar. Acordar los eventos con B y la lectura de las reglas con F2.
- `POST /api/juego/iniciar` comprueba que el ID es el del armado en espera y que no hay partida activa ni resultado en pantalla. Lo activa, asigna `vence_en_ms` y registra `inicio`. La continuidad la comprueba Android antes del POST.
- `POST /api/partidas/:id/cortes` procesa los cortes de la partida activa en orden. Si la posición coincide con la solución, registra victoria. Si no, descuenta tiempo y registra `penalizacion` solo si queda tiempo. Si el descuento llega a cero, registra únicamente `resultado: derrota`. No se aceptan cortes de partidas cerradas.
- El propio servidor registra la derrota al vencer el plazo aunque no llegue ningún corte. El cierre, el resultado y su evento se guardan juntos; emitir un solo resultado. Al leer el estado o procesar un corte, resolver el vencimiento si el plazo ya pasó. No se define una regla especial para cortes al último instante.
- Tras la pausa de resultado, publicar una nueva vista por `estado_actualizado`; si no hay armado listo, publicar `sin_armado`. Al reiniciar, marcar la partida activa como `cancelada` y registrar `cancelacion` antes de admitir otro inicio. No restaurar su reloj.

En una caída de MySQL, fallar la operación y no emitir éxito. Solo Python puede publicar el armado, Android iniciar y ESP32 reportar cortes. Los eventos no exponen la solución. Ignorar las funcionalidades heredadas que no use el proyecto; no hace falta borrarlas para integrar el juego.

## Pendientes del responsable

- [ ] **Prioridad:** recibir los cinco colores de B, guardarlos en la misma fila que el PNG y la solución, y devolver `orden_colores` con el ID y la imagen correspondiente durante la espera. El HUD no recibe la solución.

- [ ] Añadir migración y persistencia; reemplazar en el flujo del juego el estado heredado en memoria y los endpoints de métricas.
- [ ] Implementar las rutas, publicar los eventos persistidos y emitir la vista al HUD. Configurar `DURACION_PARTIDA_MS`, `PENALIZACION_MS` y `PAUSA_RESULTADO_MS` cuando el equipo defina sus valores.
- [ ] Probar: inicio sin armado rechazado, corte incorrecto con y sin tiempo restante, victoria, derrota sin corte y reinicio durante partida. Comprobar que una penalización que agota el reloj produce un solo evento de derrota.
