# Módulo B — Cliente Python

**Entorno probado:** Windows 11 con Python 3.12.8.

### Dependencias

| Paquete | Versión probada |
| --- | --- |
| `Pillow` | 11.3.0 |
| `requests` | 2.32.5 | 
| `python-socketio[client]` | 5.17.1 |

Python ya incluye `base64`, `io`, `itertools`, `json`, `pathlib`, `random`, `threading` y `time`.

pip instala automáticamente las dependencias indirectas. En la prueba se usaron: `bidict` 0.24.1, `certifi` 2026.11.20, `charset-normalizer` 3.5.3, `h11` 0.16.0, `idna` 3.22, `python-engineio` 4.15.3, `simple-websocket` 1.1.0, `urllib3` 2.8.0, `websocket-client` 1.9.2 y `wsproto` 1.3.2.

### Instalación y comprobación

Desde `MOD B Cliente python`, ejecuta `python --version`. Si no tienes Python, instala [Python 3.12.8 para Windows](https://www.python.org/downloads/release/python-3128/) con pip, marca **Add python.exe to PATH** y abre otra consola.

```powershell
python -m pip install Pillow==11.3.0 requests==2.32.5 "python-socketio[client]==5.17.1"
python -m pip check
python -B -c "from PIL import Image, ImageDraw; import requests, socketio, websocket, evaluador_reglas; print('Cliente listo para arrancar')"
```

El primer comando conserva las versiones solicitadas si ya están instaladas. Los dos siguientes deben mostrar `No broken requirements found.` y `Cliente listo para arrancar`. No necesitan conexión al servidor del juego.

### Arranque

1. Confirma con el encargado del servidor que está encendido y pídele la red y la IP. Conéctate a esa red y comprueba que `URL_SERVIDOR` en `Crear_Imagen_Pre-Armado.py` apunta a `http://IP_DEL_SERVIDOR:3010`. Si la IP cambió, actualízala.
2. Desde la misma carpeta, arranca el cliente:

   ```powershell
   python Crear_Imagen_Pre-Armado.py
   ```

3. Comprueba en la consola que aparece `Reglas guardadas en el servidor` y después `Nuevos datos de partida enviados` o `El servidor ya tiene un armado listo.` Deja el cliente en ejecución: al iniciarse una partida, si falta el siguiente armado, verás `Armado guardado: <id>`. Confirma la recepción con el encargado del servidor.
