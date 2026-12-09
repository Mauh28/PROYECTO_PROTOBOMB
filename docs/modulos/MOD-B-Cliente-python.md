# MOD B — Cliente Python

[Índice y contratos compartidos](../../AGENTS.md)

**Actual.** `Crear_Imagen_Pre-Armado.py` ya sortea los colores y dibuja sobre `assets/protoboard-base.png` con Pillow. Envía el PNG y una posición elegida con `randint(1, 5)` por `POST /api/partidas` y termina. Conservar el dibujo; faltan la solución derivada de reglas y el cliente persistente sin interfaz gráfica. Como referencia docente, `Cliente-Python/ClientePython/ClientProject.py` muestra el intercambio por Socket.IO.

**Publicación acordada con E.** Al ejecutar Python, enviar siempre el archivo JSON local de reglas por Socket.IO. E reemplaza el registro único en la BD en cada publicación y confirma el guardado. El flujo persistente propuesto continúa consultando si hay un armado listo: conservarlo si existe, generar y enviar uno si falta, y luego quedar a la espera. Véase el [plan del cliente persistente](../superpowers/plans/2026-12-09-cliente-python-socket.md).

**Generación.** Usar el mismo procedimiento para el primer armado que falte y para preparar el siguiente cada vez que el servidor avise que empezó una partida:

1. Sortear los cinco colores sin repetirlos. Evaluar ese orden con las reglas del archivo JSON mantenido por B para obtener la posición exacta que debe cortarse.
2. Dibujar los cables sobre la plantilla con la orientación definida por el HUD de J1. Las coordenadas de los cinco trazos están fijas en el código Python; solo cambia el color. Cada trazo muestra sus dos orificios concretos, incluido el de la línea común de tierra. El HUD indica esas mismas casillas en texto.
3. **Prioridad:** enviar por socket la imagen, `orden_colores` y la solución del mismo sorteo. Usar los nombres de color del contrato, no los códigos hexadecimales de Pillow. No señalar la solución en la imagen.

**Reglas y manual.** B edita el JSON fuera de las partidas. El arranque de Python publica los cambios; F2 obtiene las reglas mediante el servidor al abrir el manual. Acordar el formato con E y F2.

**Por cerrar con los módulos vecinos:**

- **Completado en B (plantilla y trazos base):** `assets/protoboard-base.png` ya incluye las separaciones de los rieles de alimentación y `Crear_Imagen_Pre-Armado.py` ajusta los 5 trazos (`I31`, `I36`, `I40`, `I44`, `I47` hacia el riel negativo inferior) para coincidir con los orificios de esa plantilla. Verificar los dos orificios de cada cable con F y C antes de fijar las etiquetas del HUD.
- **Pendiente visual a futuro en B:** mejorar el diagrama actual (agregar el resto de componentes de la protoboard real como el buzzer, el módulo Bluetooth y el resto de cables; dar curvatura a los cables generados y agregar la parte negra en sus extremos; mejorar la calidad de la imagen evitando secciones pixeladas o con tonos grisáceos distintos al fondo).

- Con F y C: plantilla orientada y tabla común `posición → orificio de señal → orificio de tierra`.
- Con E: nombres y datos de los eventos de publicación de reglas, consulta del armado listo, entrega de armado y aviso de inicio.
- Con F2: verificar con un mismo orden de colores que el manual conduce a la posición que calculó Python.
