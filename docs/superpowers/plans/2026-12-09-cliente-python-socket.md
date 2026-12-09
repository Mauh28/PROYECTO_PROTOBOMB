# Cliente Python persistente por Socket.IO

**Objetivo:** al iniciar una partida, el servidor avisa a Python para que prepare y entregue el siguiente armado. El modo de prueba actual sigue enviando reglas por socket y un armado por HTTP.

### 1. Reutilizar el generador

- [ ] En `MOD B Cliente python/Crear_Imagen_Pre-Armado.py`, extraer una función que devuelva el armado: el mismo sorteo alimenta `orden_colores`, el PNG y la solución. Reutilizar el dibujo y el Base64 actuales.
- [ ] Mantener la solución aleatoria en la prueba HTTP. Para `--socket`, usar `calcular_solucion(reglas, orden_colores)` de `evaluador_reglas.py` y enviar también `reglas_version`, tomada de la confirmación de `publicar_reglas`. `imagen_png_base64`, `orden_colores` y `posicion_solucion` conservan sus nombres.

### 2. Añadir `--socket` y mantener una conexión

- [ ] Crear un solo `socketio.Client` con reconexión, conectarlo al mismo servidor con `auth={"modulo": "python"}` y registrar los receptores antes de conectar. El receptor de `partida_iniciada` solicita una revisión del armado pendiente; el de `connect` hace lo mismo para el arranque y las reconexiones.
- [ ] Usar un `threading.Event` para despertar el bucle principal. Los receptores solo activan la señal: el bucle es el único que llama al servidor y genera armados, así dos avisos cercanos no provocan dos envíos simultáneos.
- [ ] Publicar `reglas.json` al arrancar y esperar `{ok: true, version}`. Por cada señal, llamar a `consultar_armado_listo`. Si `hay_armado_listo` es verdadero, conservarlo. Si no hay uno, generar y llamar a `enviar_armado`; registrar el `partida_id` de la confirmación. Si el servidor responde `armado_existente`, consultar qué quedó guardado. Si se pierde la conexión o la confirmación, reconsultar antes de volver a enviar: el servidor pudo haber guardado el primer intento.
- [ ] Si el armado existente tiene otra versión de reglas o no tiene versión, avisar y acordar su retiro con el responsable del servidor; no reemplazarlo desde Python. Mantener la prueba HTTP separada de una sesión con el manual para que un armado con solución aleatoria no se use para jugar con esas reglas.

### 3. Coordinar el aviso y verificar el flujo

- [ ] Confirmar con MOD E el cambio en `models/estadoJuego.js`: emitir `partida_iniciada` a Python solo después de que MySQL confirme el paso de `lista` a `activa`, con el ID de esa partida ya fijado. Hoy el aviso puede adelantarse al guardado y el siguiente armado puede ser rechazado como `armado_existente`. Mantener la comprobación de cortes por ID de la partida activa.
- [ ] Probar con un servidor Socket.IO local: arranque vacío genera uno; arranque con armado listo no genera otro; `partida_iniciada` genera el siguiente; reconectar con un reemplazo ya guardado no duplica la fila. Probar también el reenvío tras perder la confirmación de guardado.
- [ ] Con MOD E y MySQL, iniciar una partida, esperar a que se guarde la siguiente y comprobar que un corte sigue evaluándose con la solución del ID activo. Verificar también que el comando sin `--socket` sigue intentando ambos envíos y termina.

### Código propuesto para el cliente

Extraer de `enviar_armado_http()` una función `crear_armado(reglas=None)` que
devuelva los tres campos actuales. Dentro de esa función, una vez sorteados
`orden_colores`, usar `randint(1, 5)` si `reglas is None` y
`calcular_solucion(reglas, orden_colores)` en el modo persistente. El modo
HTTP llama a `crear_armado()` y conserva su `POST`. El nuevo argumento
`--socket` selecciona `ejecutar_socket()` en lugar de la secuencia actual.

```python
from threading import Event
from time import sleep

import socketio
from evaluador_reglas import calcular_solucion


def ejecutar_socket():
    reglas = cargar_reglas(carpeta / "reglas.json")
    cliente = socketio.Client(request_timeout=5)
    revisar = Event()
    version = None

    @cliente.event
    def connect():
        revisar.set()

    @cliente.on("partida_iniciada")
    def partida_iniciada(_datos):
        revisar.set()

    cliente.connect(URL_SERVIDOR, auth={"modulo": "python"}, wait_timeout=5)
    try:
        while True:
            revisar.wait()
            revisar.clear()

            for intento in range(2):
                try:
                    if version is None:
                        respuesta = cliente.call("publicar_reglas", reglas, timeout=5)
                        if not respuesta["ok"]:
                            raise SystemExit(f"Reglas rechazadas: {respuesta['error']}")
                        version = respuesta["version"]

                    estado = cliente.call("consultar_armado_listo", timeout=5)
                    if not estado["ok"]:
                        print(f"No se pudo consultar el armado: {estado['error']}")
                        break
                    if estado["hay_armado_listo"]:
                        if estado["reglas_version"] != version:
                            print("El armado listo usa otra versión de reglas o no tiene versión.")
                        break

                    armado = crear_armado(reglas)
                    armado["reglas_version"] = version
                    respuesta = cliente.call("enviar_armado", armado, timeout=5)
                    if respuesta["ok"]:
                        print(f"Armado guardado: {respuesta['partida_id']}")
                        break
                    if respuesta["error"] != "armado_existente":
                        print(f"Armado rechazado: {respuesta['error']}")
                        break
                    if intento == 1:
                        print("El servidor ya tiene un armado; revisar antes de otro envío.")
                except socketio.exceptions.SocketIOError as error:
                    if intento == 1:
                        print(f"No se completó el intercambio: {type(error).__name__}")
                # Un segundo intento consulta el estado antes de volver a enviar.
                if intento == 0:
                    sleep(1)
    finally:
        if cliente.connected:
            cliente.disconnect()
```

El bucle concentra las llamadas `cliente.call()` en un solo lugar. Los
eventos que lleguen durante un envío quedan pendientes para otra consulta.
La reconexión vuelve a consultar si hay armado listo, pero no republica
unas reglas ya confirmadas durante esa misma ejecución. El ejemplo limita
el reintento inmediato a uno; si los fallos se repiten, revisar el error
mostrado y la conexión antes de iniciar otra partida.

### Acuerdo de reglas con MOD E

Python envía el JSON completo en cada ejecución y no consulta si ya hay
reglas almacenadas. Se reemplaza siempre el registro único, incluso si el
contenido no cambió. El manual lee el registro vigente mediante
`GET /api/reglas`. Aumentar `version` al cambiar las reglas y publicar esos
cambios fuera de una partida: si ya existe un armado pendiente de otra
versión, hay que retirarlo antes de jugar con el nuevo manual.

En el repositorio, `models/reglas.js` ya usa `INSERT ... ON DUPLICATE KEY
UPDATE` sobre `id = 1`. Cumple el reemplazo sin un `SELECT` previo y sin
dejar un intervalo sin reglas. Si MOD E aplica literalmente `DELETE` e
`INSERT`, validar primero el JSON, ejecutar ambas operaciones en una
transacción y responder `{ok: true, version}` después del `COMMIT`; ante
un error, revertir para conservar las reglas anteriores.
