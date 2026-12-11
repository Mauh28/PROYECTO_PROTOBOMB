
import html
import threading
import time
import requests
import socketio

# Configurar credenciales y red antes de ejecutar (ver MOD A y D Android y Telegram/README.md)
TOKEN = "TU_BOT_TOKEN_AQUI"  # Token del bot generado con @BotFather
TG_URL = f"https://api.telegram.org/bot{TOKEN}"
SERVER_BASE = "http://TU_IP_SERVIDOR_AQUI:3010"  # Misma IP local del servidor Node.js (MOD E)
#SERVER_BASE = "http://localhost:3010"

SERVIDOR_URL = f"{SERVER_BASE}/api/estado"

# IDs numericos de los jugadores en Telegram (Artificiero con protoboard y Experto a la espera)
ID_ARTIFICIERO = 0  # Chat ID de J1 (quien manda INICIAR)
ID_EXPERTO = 0      # Chat ID de J2 (quien espera el inicio de comunicacion)

pareja = {
    ID_ARTIFICIERO: ID_EXPERTO,
    ID_EXPERTO: ID_ARTIFICIERO
}

TECLADO_ARTIFICIERO = {
    "keyboard": [
        ["Rojo", "Naranja", "Amarillo"],
        ["Verde", "Azul", "Repite"],
        ["Posición 1", "Posición 2", "Posición 3"],
        ["Posición 4", "Posición 5"]
    ],
    "resize_keyboard": True,
    "is_persistent": True,
    "input_field_placeholder": "Describe los cables..."
}

TECLADO_EXPERTO = {
    "keyboard": [
        ["Corta 1", "Corta 2", "Corta 3"],
        ["Corta 4", "Corta 5", "Espera"],
        ["¿Qué colores ves?"]
    ],
    "resize_keyboard": True,
    "is_persistent": True,
    "input_field_placeholder": "Envía instrucciones..."
}

REMOVER_TECLADO = {"remove_keyboard": True}

session = requests.Session()


def tg_post(metodo, payload, timeout=5):
    try:
        r = session.post(f"{TG_URL}/{metodo}", json=payload, timeout=timeout)
        data = r.json() if r.content else {}
        if r.ok and data.get("ok", True):
            return data
        print(f"Error en {metodo} ({r.status_code}): {r.text}")
    except (requests.RequestException, ValueError) as e:
        print(f"Error de red en {metodo}:", e)
    return None


def enviar_tg(chat_id, texto, reply_markup=None, disable_notification=False):
    payload = {
        "chat_id": chat_id,
        "text": texto,
        "parse_mode": "HTML",
        "disable_notification": disable_notification
    }
    if reply_markup is not None:
        payload["reply_markup"] = reply_markup
    res = tg_post("sendMessage", payload)
    if res and isinstance(res.get("result"), dict):
        return res["result"].get("message_id")
    return None


def editar_tg(chat_id, message_id, texto):
    if not message_id:
        return
    tg_post("editMessageText", {
        "chat_id": chat_id,
        "message_id": message_id,
        "text": texto,
        "parse_mode": "HTML"
    })


def fijar_tg(chat_id, message_id):
    if message_id:
        tg_post("pinChatMessage", {
            "chat_id": chat_id,
            "message_id": message_id,
            "disable_notification": True
        })


def desfijar_tg(chat_id, message_id):
    if message_id:
        tg_post("unpinChatMessage", {"chat_id": chat_id, "message_id": message_id})


def eliminar_mensaje_tg(chat_id, message_id):
    if message_id:
        tg_post("deleteMessage", {"chat_id": chat_id, "message_id": message_id})


def reaccionar_tg(chat_id, message_id, emoji="👍"):
    if message_id:
        tg_post("setMessageReaction", {
            "chat_id": chat_id,
            "message_id": message_id,
            "reaction": [{"type": "emoji", "emoji": emoji}]
        })


def registrar_comandos():
    tg_post("setMyCommands", {
        "commands": [
            {"command": "start", "description": "Ver tu rol y reglas básicas"},
            {"command": "ayuda", "description": "Recordar instrucciones del canal"},
            {"command": "tiempo", "description": "Consultar tiempo restante y errores"}
        ]
    })


sio = socketio.Client(reconnection=True, reconnection_delay=1)
estado_lock = threading.Lock()
evento_estado = threading.Event()
estado_remoto = {}


@sio.event
def connect():
    print(f"[Socket.IO] Conectado a {SERVER_BASE}")


@sio.event
def disconnect():
    print("[Socket.IO] Desconectado del servidor")


@sio.on("estado_actualizado")
def on_estado_actualizado(data):
    if not isinstance(data, dict):
        return
    with estado_lock:
        estado_remoto.clear()
        estado_remoto.update(data)
    evento_estado.set()


@sio.on("tiempo_actualizado")
def on_tiempo_actualizado(data):
    if not isinstance(data, dict):
        return
    with estado_lock:
        estado_remoto.update(data)


@sio.on("penalizacion_aplicada")
def on_penalizacion_aplicada(data):
    if not isinstance(data, dict):
        return
    with estado_lock:
        if "errores" in data:
            estado_remoto["errores"] = data["errores"]
        if "descuentoSeg" in data:
            estado_remoto["ultimoDescuentoSeg"] = data["descuentoSeg"]
        elif "ultimoDescuentoSeg" in data:
            estado_remoto["ultimoDescuentoSeg"] = data["ultimoDescuentoSeg"]


@sio.on("resultado_juego")
def on_resultado_juego(data):
    if not isinstance(data, dict):
        return
    with estado_lock:
        estado_remoto.update(data)
        if data.get("resultado") is not None:
            estado_remoto["fase"] = "finalizada"
    evento_estado.set()


def conectar_socket():
    if sio.connected:
        return
    try:
        sio.connect(SERVER_BASE, transports=["websocket", "polling"], wait_timeout=5)
    except Exception as e:
        print("[Socket.IO] No se pudo conectar aún (se usará respaldo HTTP):", e)


def consultar_estado():
    try:
        r = session.get(SERVIDOR_URL, timeout=3)
        if r.status_code == 200:
            return r.json()
    except (requests.RequestException, ValueError) as e:
        print("Error consultando /api/estado:", e)
    return None


def obtener_estado_actual():
    if sio.connected:
        with estado_lock:
            if estado_remoto:
                return dict(estado_remoto)
    return consultar_estado()


def esta_activo(estado):
    if not estado:
        return False
    return estado.get("fase") == "activa" or (
        estado.get("juegoIniciado") is True and estado.get("resultado") is None
    )


def limpiar_cola_updates():
    try:
        init_res = session.get(f"{TG_URL}/getUpdates", params={"offset": -1}, timeout=5).json()
        if init_res.get("result"):
            return init_res["result"][-1]["update_id"] + 1
    except (requests.RequestException, ValueError, KeyError, IndexError) as e:
        print("Error limpiando cola inicial de Telegram:", e)
    return 0


def obtener_updates(offset):
    try:
        r = session.get(
            f"{TG_URL}/getUpdates",
            params={"offset": offset, "timeout": 1},
            timeout=5
        ).json()
        return r.get("result", [])
    except (requests.RequestException, ValueError) as e:
        print("Error en polling:", e)
        time.sleep(1)
        return []


def formatear_estado_hud(estado):
    tiempo = int((estado or {}).get("tiempoRestanteSeg", 0))
    errores = (estado or {}).get("errores", 0)
    max_errores = (estado or {}).get("maxErrores", 3)
    return f"⏱️ Tiempo: <b>{tiempo}s</b> | Errores: <b>{errores}/{max_errores}</b>"


def responder_comando(remitente, texto, estado):
    cmd = texto.split()[0].lower()
    if cmd in ("/start", "/ayuda"):
        rol = "💣 Artificiero" if remitente == ID_ARTIFICIERO else "📘 Experto"
        enviar_tg(
            remitente,
            f"<b>Rol:</b> {rol}. Comunicación solo por texto (sin fotos ni audios)."
        )
        return True
    if cmd == "/tiempo":
        enviar_tg(remitente, formatear_estado_hud(estado))
        return True
    return cmd.startswith("/")


def mensaje_cierre_por_resultado(resultado):
    if resultado == "victoria":
        return "🎉 <b>¡BOMBA DESACTIVADA!</b> Victoria."
    if resultado == "derrota":
        return "💥 <b>¡BOOM!</b> Derrota."
    return "🛑 <b>Partida cancelada</b> por el servidor."


def cerrar_canal(texto, pines=None):
    if pines:
        for chat_id, msg_id in pines.items():
            desfijar_tg(chat_id, msg_id)
    enviar_tg(ID_ARTIFICIERO, texto, reply_markup=REMOVER_TECLADO)
    enviar_tg(ID_EXPERTO, texto, reply_markup=REMOVER_TECLADO)


def bucle_intermediario(offset, estado_inicial):
    estado_actual = estado_inicial or {}
    errores_previos = estado_actual.get("errores", 0)
    alerta_30s_enviada = False

    enviar_tg(
        ID_ARTIFICIERO,
        "💣 <b>Canal abierto.</b> Describe los cables al Experto.",
        reply_markup=TECLADO_ARTIFICIERO
    )
    enviar_tg(
        ID_EXPERTO,
        "🚨 <b>¡Bomba armada!</b> Guía al Artificiero.",
        reply_markup=TECLADO_EXPERTO
    )

    texto_pin = formatear_estado_hud(estado_actual)
    pines = {
        ID_ARTIFICIERO: enviar_tg(ID_ARTIFICIERO, texto_pin, disable_notification=True),
        ID_EXPERTO: enviar_tg(ID_EXPERTO, texto_pin, disable_notification=True)
    }
    for chat_id, msg_id in pines.items():
        fijar_tg(chat_id, msg_id)

    ultimo_refresco_pin = time.monotonic()

    while True:
        ahora = time.monotonic()
        estado = obtener_estado_actual()
        if estado is not None:
            estado_actual = estado
            if not esta_activo(estado):
                cerrar_canal(mensaje_cierre_por_resultado(estado.get("resultado")), pines)
                return

            errores_actuales = estado.get("errores", 0)
            hubo_error = errores_actuales > errores_previos
            if hubo_error:
                errores_previos = errores_actuales
                descuento_s = estado.get("ultimoDescuentoSeg", 0)
                enviar_tg(
                    ID_ARTIFICIERO,
                    f"<b>⚠️ Corte incorrecto ({errores_actuales}):</b> -{descuento_s}s."
                )

            tiempo_restante = int(estado.get("tiempoRestanteSeg", 0))
            if not alerta_30s_enviada and 0 < tiempo_restante <= 30:
                alerta_30s_enviada = True
                enviar_tg(ID_ARTIFICIERO, "⏰ <b>¡Quedan 30 segundos o menos!</b>")
                enviar_tg(ID_EXPERTO, "⏰ <b>¡Quedan 30 segundos o menos!</b>")

            if hubo_error or (ahora - ultimo_refresco_pin >= 5.0):
                nuevo_texto_pin = formatear_estado_hud(estado)
                if nuevo_texto_pin != texto_pin:
                    texto_pin = nuevo_texto_pin
                    ultimo_refresco_pin = ahora
                    for chat_id, msg_id in pines.items():
                        editar_tg(chat_id, msg_id, texto_pin)

        for update in obtener_updates(offset):
            offset = update["update_id"] + 1
            msg = update.get("message") or {}
            chat = msg.get("chat") or {}
            remitente = chat.get("id")
            msg_id = msg.get("message_id")

            if chat.get("type") != "private" or remitente not in pareja:
                continue

            texto = (msg.get("text") or "").strip()
            if not texto:
                eliminar_mensaje_tg(remitente, msg_id)
                enviar_tg(remitente, "🚫 Solo se permiten mensajes de texto durante la partida.")
                continue

            if responder_comando(remitente, texto, estado_actual):
                continue

            destinatario = pareja[remitente]
            rol = "💣 <b>[Artificiero]</b>" if remitente == ID_ARTIFICIERO else "📘 <b>[Experto]</b>"
            if enviar_tg(destinatario, f"{rol}: {html.escape(texto)}"):
                reaccionar_tg(remitente, msg_id, "👍")


def esperar_estado_inicio():
    print(f"Esperando partida activa vía Socket.IO en {SERVER_BASE}...")
    while True:
        conectar_socket()
        estado = obtener_estado_actual()
        if esta_activo(estado):
            print("Partida activa detectada! Esperando cierre de Android para iniciar puente...")
            time.sleep(1)
            return estado
        evento_estado.wait(timeout=1.0)
        evento_estado.clear()


if __name__ == "__main__":
    try:
        registrar_comandos()
        conectar_socket()
        while True:
            estado_actual = esperar_estado_inicio()
            offset_actual = limpiar_cola_updates()
            bucle_intermediario(offset_actual, estado_actual)
    except KeyboardInterrupt:
        print("\nPuente de Telegram detenido.")
    finally:
        if sio.connected:
            sio.disconnect()
