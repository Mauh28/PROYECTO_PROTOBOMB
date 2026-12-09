# MOD B — Cliente Python

[Índice y contratos compartidos](../../AGENTS.md)

**Actual.** `Crear_Imagen_Pre-Armado.py` ya sortea los colores y dibuja sobre `assets/protoboard-base.png` con Pillow. Envía el PNG y una posición elegida con `randint(1, 5)` por `POST /api/partidas` y termina. Conservar el dibujo; faltan la solución derivada de reglas y el cliente persistente sin interfaz gráfica. Como referencia docente, `Cliente-Python/ClientePython/ClientProject.py` muestra el intercambio por Socket.IO.

**Arranque confirmado por Adan.** Conectarse al servidor por socket y enviar siempre el archivo JSON local de reglas: el servidor lo crea en la BD si falta o lo sobrescribe si existe. Después, preguntar al servidor si ya hay un armado listo con imagen y solución. Conservarlo si existe; generar y enviar uno si falta. En ambos casos, quedar a la espera.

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
