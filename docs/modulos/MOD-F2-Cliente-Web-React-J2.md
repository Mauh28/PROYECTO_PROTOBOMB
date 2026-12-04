# MOD F2 — Cliente Web 2: Manual de J2

[Índice y contratos compartidos](../../AGENTS.md)

**Propósito.** Mostrar el manual que J2 usa para deducir qué posición debe desconectar J1. B mantiene las reglas en JSON; acordar con B y E cómo obtenerlas de la BD mediante el servidor y presentarlas antes, durante y después de la partida.

**Actual.** `src/main.jsx` monta `ProtobombManual.jsx` en la app React/Vite existente. El manual consulta el estado a través del proxy y contempla reglas de demostración. Adaptar ese componente para cargar las reglas publicadas al abrir la web sin depender del inicio de una partida.

## Entradas y salidas

- Entrada de la interfaz: al abrir el manual, cargar del servidor las reglas guardadas en la BD al arrancar Python. No hace falta escuchar cambios en vivo: las reglas se editan fuera de las partidas.
- Entrada del procedimiento: los cinco colores que J1 relata por el bot en orden de posición `1`–`5`. Dejar clara la orientación y numeración con el mismo criterio que el diagrama de J1.
- Salida del procedimiento: J2 obtiene una única posición y se la comunica a J1 por texto. El sitio solo presenta las reglas: no consulta el armado actual, el reloj ni la solución de la BD.
- Las reglas oficiales y su prioridad están pendientes. No publicar reglas provisionales como definitivas. Si falta un color o el orden no está claro, el manual debe pedir que se confirme con J1.

## Pendientes del responsable

- [ ] Obtener las reglas, su prioridad y la referencia visual para numerar las posiciones.
- [ ] Redactar y publicar el manual. Verificar con el responsable de Python que la prioridad obtiene la misma solución para cada una de las 120 permutaciones.
- [ ] Probar que J2 puede leer el manual desde su dispositivo y resolver un armado solo con la descripción de J1.
