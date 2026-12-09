import argparse
import base64
from io import BytesIO
from pathlib import Path
from random import randint, shuffle

from PIL import Image, ImageDraw
import requests

from evaluador_reglas import cargar_reglas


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

def publicar_reglas():
    import socketio

    cliente = socketio.Client(reconnection=False, request_timeout=5)
    try:
        reglas = cargar_reglas(carpeta / "reglas.json")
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

    print(f"Reglas guardadas en el servidor (versión {respuesta['version']}).")


def enviar_armado_http():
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

    payload = {
        "imagen_png_base64": base64.b64encode(buffer.getvalue()).decode("ascii"),
        "orden_colores": orden_colores,
        "posicion_solucion": randint(1, 5),
    }
    requests.post(f"{URL_SERVIDOR}/api/partidas", json=payload)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--publicar-reglas", action="store_true", help="Publica solo las reglas, sin enviar un armado.")
    args = parser.parse_args()
    publicar_reglas()
    if not args.publicar_reglas:
        enviar_armado_http()
