# MOD B — Cliente Python

[Índice y contratos compartidos](../../AGENTS.md)

**Actual.** `Crear_Imagen_Pre-Armado.py` sortea los colores, dibuja sobre `assets/protoboard-base.png` con Pillow y calcula la solución con el JSON local. Al arrancar, publica las reglas e intenta enviar el primer armado por `POST /api/partidas`. Envía el PNG, el orden de colores, la solución y la versión del JSON.

**Publicación acordada con E.** En cada ejecución, Python publica el JSON local de reglas una vez por Socket.IO y E confirma el reemplazo del registro único en la BD. Después del envío HTTP inicial, Python queda a la escucha sin argumentos adicionales. Si el servidor ya tiene un armado listo, Python conserva ese armado y también entra en escucha. Al conectar, reconectar o recibir `partida_iniciada`, consulta si hay uno listo; si falta, lo genera y lo envía por Socket.IO. Véase el [contrato del cliente persistente](../superpowers/plans/2026-12-09-cliente-python-socket.md).

**Generación.** Usar el mismo procedimiento para el primer armado que falte y para preparar el siguiente cada vez que el servidor avise que empezó una partida:

1. Sortear los cinco colores sin repetirlos. Evaluar ese orden con las reglas del archivo JSON mantenido por B para obtener la posición exacta que debe cortarse.
2. Dibujar los cables sobre la plantilla con la orientación definida por el HUD de J1. Las coordenadas de los cinco trazos están fijas en el código Python; solo cambia el color. Cada trazo muestra sus dos orificios concretos, incluido el de la línea común de tierra. El HUD indica esas mismas casillas en texto.
3. Enviar la imagen, `orden_colores`, `posicion_solucion` y `reglas_version`: por HTTP para el primer intento del arranque y por Socket.IO para los armados que prepare la escucha. Usar los nombres de color del contrato, no los códigos hexadecimales de Pillow. No señalar la solución en la imagen.

**Reglas y manual.** B edita el JSON fuera de las partidas. El arranque de Python publica los cambios; F2 obtiene el JSON vigente mediante el servidor al abrir el manual.

**Por cerrar con los módulos vecinos:**

- **Completado en B (plantilla y trazos base):** `assets/protoboard-base.png` ya incluye las separaciones de los rieles de alimentación y `Crear_Imagen_Pre-Armado.py` ajusta los 5 trazos (`I31`, `I36`, `I40`, `I44`, `I47` hacia el riel negativo inferior) para coincidir con los orificios de esa plantilla. Verificar los dos orificios de cada cable con F y C antes de fijar las etiquetas del HUD.
- **Pendiente visual a futuro en B:** mejorar el diagrama actual (agregar el resto de componentes de la protoboard real como el buzzer, el módulo Bluetooth y el resto de cables; dar curvatura a los cables generados y agregar la parte negra en sus extremos; mejorar la calidad de la imagen evitando secciones pixeladas o con tonos grisáceos distintos al fondo).

- Con F y C: plantilla orientada y tabla común `posición → orificio de señal → orificio de tierra`.
- Con E: verificar en el servidor desplegado que `partida_iniciada` se envía después de guardar el estado `activa` y que se acepta el siguiente armado sin afectar la comprobación de la partida en curso.
- Con F2: verificar con un mismo orden de colores que el manual conduce a la posición que calculó Python.
