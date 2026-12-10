import base64
from io import BytesIO
from pathlib import Path
from random import shuffle
from threading import Event
from time import sleep

from PIL import Image, ImageDraw
import requests

from evaluador_reglas import calcular_solucion, cargar_reglas

URL_SERVIDOR = "http://172.16.184.225:3010"
carpeta = Path(__file__).resolve().parent

# Cada par va del orificio de la fila I al riel de tierra inferior.
cables = [
    ((746, 258), (767, 607)),    # 1: I31
    ((853, 258), (877, 607)),    # 2: I36
    ((938, 258), (964, 607)),    # 3: I40
    ((1024, 258), (1054, 607)),  # 4: I44
    ((1087, 258), (1140, 607)),  # 5: I47
]

COLORES = {
    "rojo": "#DC2626",
    "naranja": "#F97316",
    "amarillo": "#EAB308",
    "verde": "#16A34A",
    "azul": "#2563EB",
}

def publicar_reglas(reglas):
    import socketio

    cliente = socketio.Client(reconnection=False, request_timeout=5)
    try:
        cliente.connect(URL_SERVIDOR, auth={"modulo": "python"}, wait_timeout=5)
        respuesta = cliente.call("publicar_reglas", reglas, timeout=5)
    except (OSError, ValueError, socketio.exceptions.SocketIOError) as error:
        raise SystemExit(f"No se pudieron publicar las reglas: {error or type(error).__name__}") from None
    finally:
        if cliente.connected:
            cliente.disconnect()

    if not isinstance(respuesta, dict) or respuesta.get("ok") is not True:
        detalle = respuesta.get("error") if isinstance(respuesta, dict) else None
        raise SystemExit(f"No se pudieron publicar las reglas: {detalle or 'confirmación inválida'}")
    if respuesta.get("version") != reglas["version"]:
        raise SystemExit("La versión de reglas confirmada no coincide con la versión local")
    print(f"Reglas guardadas en el servidor (versión {reglas['version']}).")


def crear_armado(reglas):
    orden_colores = list(COLORES.keys())
    shuffle(orden_colores)

    with Image.open(carpeta / "assets" / "protoboard-base.png") as plantilla:
        imagen = plantilla.convert("RGB")

    dibujo = ImageDraw.Draw(imagen)
    for (inicio, fin), nombre_color in zip(cables, orden_colores):
        dibujo.line([inicio, fin], fill=COLORES[nombre_color], width=6)

    buffer = BytesIO()
    # La paleta reduce el tamaño del Base64 sin cambiar las dimensiones.
    imagen.quantize(colors=48, method=Image.Quantize.FASTOCTREE).save(
        buffer, format="PNG", optimize=True
    )

    return {
        "imagen_png_base64": base64.b64encode(buffer.getvalue()).decode("ascii"),
        "orden_colores": orden_colores,
        "posicion_solucion": calcular_solucion(reglas, orden_colores),
        "reglas_version": reglas["version"],
    }


def enviar_armado_http(reglas):
    respuesta = requests.post(f"{URL_SERVIDOR}/api/partidas", json=crear_armado(reglas), timeout=5)
    if respuesta.status_code == 409 and respuesta.json().get("error") == "armado_existente":
        print("El servidor ya tiene un armado listo.")
        return
    respuesta.raise_for_status()

    print(f"Nuevos datos de partida enviados")


def preparar_armado_pendiente(cliente, reglas):
    estado = cliente.call("consultar_armado_listo", timeout=5)
    if not isinstance(estado, dict) or "ok" not in estado:
        raise RuntimeError("Confirmación inválida al consultar el armado")
    if not estado["ok"]:
        raise RuntimeError(f"No se pudo consultar el armado: {estado.get('error')}")
    if type(estado.get("hay_armado_listo")) is not bool:
        raise RuntimeError("El servidor no indicó si hay un armado listo")
    if estado["hay_armado_listo"]:
        if estado.get("reglas_version") != reglas["version"]:
            print("El armado listo usa otra versión de reglas o no tiene versión.")
        return

    respuesta = cliente.call("enviar_armado", crear_armado(reglas), timeout=5)
    if not isinstance(respuesta, dict) or respuesta.get("ok") is not True:
        detalle = respuesta.get("error") if isinstance(respuesta, dict) else None
        raise RuntimeError(f"Armado no confirmado: {detalle or 'confirmación inválida'}")
    print(f"Armado guardado: {respuesta.get('partida_id')}")


def ejecutar_socket(reglas):
    import socketio

    cliente = socketio.Client(request_timeout=5)
    revisar = Event()

    @cliente.event
    def connect():
        revisar.set()

    @cliente.on("partida_iniciada")
    def partida_iniciada(_datos):
        revisar.set()

    try:
        cliente.connect(URL_SERVIDOR, auth={"modulo": "python"}, wait_timeout=5)
    except (OSError, ValueError, socketio.exceptions.SocketIOError) as error:
        raise SystemExit(f"No se pudo iniciar el cliente Socket.IO: {error}") from None

    try:
        while True:
            revisar.wait()
            revisar.clear()
            for intento in range(2):
                try:
                    preparar_armado_pendiente(cliente, reglas)
                    break
                except (RuntimeError, socketio.exceptions.SocketIOError) as error:
                    if intento == 1:
                        print(f"No se completó el intercambio: {error or type(error).__name__}")
                    else:
                        # Consultar de nuevo antes de reenviar: el primer intento pudo guardarse.
                        sleep(1)
    except KeyboardInterrupt:
        pass
    finally:
        cliente.shutdown()


if __name__ == "__main__":
    reglas = cargar_reglas(carpeta / "reglas.json")
    try:
        publicar_reglas(reglas)
    finally:
        enviar_armado_http(reglas)
    ejecutar_socket(reglas)
