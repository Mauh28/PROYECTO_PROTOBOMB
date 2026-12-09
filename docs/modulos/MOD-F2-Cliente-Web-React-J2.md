# MOD F2 — Cliente Web 2: Manual de J2

[Índice y contratos compartidos](../../AGENTS.md)

**Propósito.** Mostrar el manual que J2 usa para deducir qué posición debe desconectar J1. B mantiene el JSON de reglas y lo publica al arrancar; E guarda y sirve el registro vigente.

**Actual.** `src/App.jsx` consulta el JSON con `consultar_reglas` por Socket.IO y usa `GET /api/reglas` como respaldo. El manual presenta las reglas sin depender de la imagen del armado de J1 ni del inicio de la partida.

## Entradas y salidas

- Entrada de la interfaz: al abrir el manual, cargar del servidor las reglas guardadas en la BD al arrancar Python. No hace falta escuchar cambios en vivo: las reglas se editan fuera de las partidas.
- Entrada del procedimiento: los cinco colores que J1 relata por el bot en orden de posición `1`–`5`. Dejar clara la orientación y numeración con el mismo criterio que el diagrama de J1.
- Salida del procedimiento: J2 obtiene una única posición y se la comunica a J1 por texto. El sitio solo presenta las reglas: no consulta el armado actual, el reloj ni la solución de la BD.
- Las reglas oficiales y su prioridad están pendientes. No publicar reglas provisionales como definitivas. Si falta un color o el orden no está claro, el manual debe pedir que se confirme con J1.

## Pendientes del responsable

- [ ] Redactar y publicar el manual. Verificar con el responsable de Python que la prioridad obtiene la misma solución para cada una de las 120 permutaciones.
- [ ] Probar que J2 puede leer el manual desde su dispositivo y resolver un armado solo con la descripción de J1.
