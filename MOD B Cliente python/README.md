# Módulo B — Cliente Python

### Requisitos iniciales

- **Windows 11** es el sistema en el que se probó el cliente.
- **Python 3.12.8 con pip** es la versión probada. En PowerShell, ejecuta `python --version` y `python -m pip --version`. Si Python no está instalado o es anterior, descarga el [instalador oficial de Python 3.12.8 para Windows](https://www.python.org/downloads/release/python-3128/), incluye **pip**, marca **Add python.exe to PATH** y abre una consola nueva. Si ya tienes Python pero falta pip, ejecuta `python -m ensurepip --upgrade`. Si tu Python es posterior, puedes conservarlo si pasa las comprobaciones y el arranque descritos abajo.
- **Visual Studio Code** fue el editor utilizado. Si quieres usarlo y aún no lo tienes, descarga [VS Code para Windows](https://code.visualstudio.com/download). Para el arranque por PowerShell basta con Python; puedes editar la IP con el Bloc de notas.
- **Extensión opcional para VS Code:** si quieres ejecutar el cliente con el botón ▶, abre **Extensiones** (`Ctrl+Shift+X`), busca `ms-python.python` y pulsa **Instalar** en **Python** de **Microsoft**. Para editar la IP o ejecutar el comando en la terminal no necesitas esta extensión.
- Necesitas acceso a Internet para descargar lo que falte y conexión a la red del servidor del **módulo E** para jugar. El cliente no necesita Git, Node.js ni un SDK adicional.

### Abrir la carpeta del módulo

La carpeta `MOD B Cliente python` debe contener `Crear_Imagen_Pre-Armado.py`, `evaluador_reglas.py`, `reglas.json` y `assets\protoboard-base.png`. Conserva esa estructura.

Para ejecutar los comandos siguientes, abre PowerShell y cambia a esa carpeta. Sustituye la ruta de ejemplo por la que aparece en la barra de direcciones del Explorador:

```powershell
cd "C:\ruta al proyecto\MOD B Cliente python"
```

### Dependencias

| Paquete | Versión probada |
| --- | --- |
| `Pillow` | 11.3.0 |
| `requests` | 2.32.5 |
| `python-socketio[client]` | 5.17.1 |

Python ya incluye `base64`, `io`, `itertools`, `json`, `pathlib`, `random`, `threading` y `time`.

pip instala automáticamente las dependencias indirectas. En la prueba se usaron: `bidict` 0.24.1, `certifi` 2026.11.20, `charset-normalizer` 3.5.3, `h11` 0.16.0, `idna` 3.22, `python-engineio` 4.15.3, `simple-websocket` 1.1.0, `urllib3` 2.8.0, `websocket-client` 1.9.2 y `wsproto` 1.3.2.

### Instalación y comprobación

Si ya usas Python, `python -m pip list` muestra las versiones instaladas. Compáralas con la tabla. Para instalar desde cero, usa el primer comando del bloque siguiente. Si ya tienes paquetes **posteriores** y quieres conservarlos, usa **en lugar del primero** `python -m pip install "Pillow>=11.3.0" "requests>=2.32.5" "python-socketio[client]>=5.17.1"`: mantiene las versiones que cumplen y completa lo que falte. En ambos casos ejecuta las dos comprobaciones.

```powershell
python -m pip install Pillow==11.3.0 requests==2.32.5 "python-socketio[client]==5.17.1"
python -m pip check
python -B -c "from PIL import Image, ImageDraw; import requests, socketio, websocket, evaluador_reglas; print('Dependencias necesarias disponibles')"
```

Las comprobaciones deben mostrar `No broken requirements found.` y `Dependencias necesarias disponibles`. No necesitan conexión al servidor del juego. Si usas versiones posteriores, confirma también el intercambio con el servidor antes de darlas por compatibles. Para reproducir el entorno probado, usa Python 3.12.8 y el comando con `==`.

### Arranque

1. Confirma con el encargado que el servidor está encendido, pídele la red y la IP actual y conéctate a esa red. Abre `Crear_Imagen_Pre-Armado.py` en **Visual Studio Code** (editor utilizado en el proyecto) y busca `URL_SERVIDOR`. Si la IP es distinta, reemplaza solo la dirección IP, conserva `http://` y el puerto `:3010`, y guarda el archivo.
2. Ejecuta **`Crear_Imagen_Pre-Armado.py`** por **una** de estas vías. `evaluador_reglas.py` es el auxiliar que importa el cliente; no es el archivo de arranque.

   - **Visual Studio Code (con la extensión Python):** en **Archivo → Abrir carpeta**, elige `MOD B Cliente python`. Pulsa `Ctrl+Shift+P`, busca `Python: Select Interpreter` y elige el Python donde instalaste las dependencias (puedes consultar su ruta en PowerShell con `python -c "import sys; print(sys.executable)"`). Abre `Crear_Imagen_Pre-Armado.py` y pulsa **▶ Run Python File in Terminal** en la esquina superior derecha.
   - **PowerShell:** desde `MOD B Cliente python` (comando `cd` de arriba), ejecuta `python ".\Crear_Imagen_Pre-Armado.py"`.

3. Comprueba en la consola que aparece `Reglas guardadas en el servidor` y después `Nuevos datos de partida enviados` o `El servidor ya tiene un armado listo.` Deja el cliente en ejecución: al iniciarse una partida, si falta el siguiente armado, verás `Armado guardado: <id>`. Confirma la recepción con el encargado del servidor.
