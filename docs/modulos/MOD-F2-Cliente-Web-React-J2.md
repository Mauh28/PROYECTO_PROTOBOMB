# MOD F2 — Cliente Web 2: Manual de J2

[Índice y contratos compartidos](../../AGENTS.md)

**Propósito.** Mostrar el manual que J2 usa para deducir qué posición debe desconectar J1. B mantiene las reglas en JSON; acordar con B y E cómo obtenerlas de la BD mediante el servidor y presentarlas antes, durante y después de la partida.

**Actual.** `src/ProtobombManual.jsx` escucha `estado_actualizado` y busca una imagen del manual, con `/imagen1` como alternativa. Al adaptar la web al JSON de B, no usar la imagen del armado de J1 como manual ni depender del inicio de partida para leer las reglas.

## Entradas y salidas

- Entrada de la interfaz: al abrir el manual, cargar del servidor las reglas guardadas en la BD al arrancar Python. No hace falta escuchar cambios en vivo: las reglas se editan fuera de las partidas.
- Entrada del procedimiento: los cinco colores que J1 relata por el bot en orden de posición `1`–`5`. Dejar clara la orientación y numeración con el mismo criterio que el diagrama de J1.
- Salida del procedimiento: J2 obtiene una única posición y se la comunica a J1 por texto. El sitio solo presenta las reglas: no consulta el armado actual, el reloj ni la solución de la BD.
- Las reglas oficiales y su prioridad están pendientes. No publicar reglas provisionales como definitivas. Si falta un color o el orden no está claro, el manual debe pedir que se confirme con J1.

## Pendientes del responsable

- [ ] Adaptar `ProtobombManual.jsx` al JSON publicado por B y presentar las reglas en su orden. Reemplazar las referencias «arriba/abajo»: con el ESP32 a la izquierda, el primer cable es el más a la izquierda y el último el más a la derecha.
- [ ] Redactar y publicar el manual. Verificar con el responsable de Python que la prioridad obtiene la misma solución para cada una de las 120 permutaciones.
- [ ] Probar que J2 puede leer el manual desde su dispositivo y resolver un armado solo con la descripción de J1.
