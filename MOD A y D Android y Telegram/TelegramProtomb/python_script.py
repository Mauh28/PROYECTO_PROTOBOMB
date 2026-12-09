
import time, requests

TOKEN = "8990981558:AAExkbtqg1JilrYUHVmO-oMA7R3373kQ7Bk"  #
TG_URL = f"https://api.telegram.org/bot{TOKEN}"
SERVER_BASE = "http://172.16.184.225:3010"
#SERVER_BASE = "http://localhost:3010"

SERVIDOR_URL = f"{SERVER_BASE}/api/estado"

# IDs de los jugadores (Artificiero con protoboard y Experto a la espera)
ID_ARTIFICIERO = 8338452778  # Quien manda /inicia
ID_EXPERTO = 8988285896      # Quien espera el inicio de comunicacion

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
    "resize_keyboard": True
}

TECLADO_EXPERTO = {
    "keyboard": [
        ["Corta 1", "Corta 2", "Corta 3"],
        ["Corta 4", "Corta 5", "Espera"],
        ["¿Qué colores ves?"]
    ],
    "resize_keyboard": True
}

REMOVER_TECLADO = {"remove_keyboard": True}

session = requests.Session()


def enviar_tg(chat_id, texto, reply_markup=None):
    payload = {"chat_id": chat_id, "text": texto}
    if reply_markup is not None:
        payload["reply_markup"] = reply_markup
    try:
        r = session.post(f"{TG_URL}/sendMessage", json=payload, timeout=5)
        if not r.ok:
            print(f"Error enviando a {chat_id} ({r.status_code}): {r.text}")
    except requests.RequestException as e:
        print(f"Error de red enviando a {chat_id}:", e)


def consultar_estado():
    try:
        r = session.get(SERVIDOR_URL, timeout=3)
        if r.status_code == 200:
            return r.json()
    except (requests.RequestException, ValueError) as e:
        print("Error consultando /api/estado:", e)
    return None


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


def responder_comando(remitente, texto):
    cmd = texto.split()[0].lower()
    if cmd in ("/start", "/ayuda"):
        rol = "💣 Artificiero" if remitente == ID_ARTIFICIERO else "📘 Experto"
        enviar_tg(
            remitente,
            f"Rol: {rol}. Comunicación solo por texto (sin fotos ni audios)."
        )
        return True
    return cmd.startswith("/")


def mensaje_cierre_por_resultado(resultado):
    if resultado == "victoria":
        return "🎉 ¡BOMBA DESACTIVADA! Victoria."
    if resultado == "derrota":
        return "💥 ¡BOOM! Derrota."
    return "🛑 Partida cancelada por el servidor."


def cerrar_canal(texto):
    enviar_tg(ID_ARTIFICIERO, texto, reply_markup=REMOVER_TECLADO)
    enviar_tg(ID_EXPERTO, texto, reply_markup=REMOVER_TECLADO)


def bucle_intermediario(offset, estado_inicial):
    errores_previos = (estado_inicial or {}).get("errores", 0)

    enviar_tg(
        ID_ARTIFICIERO,
        "💣 Canal abierto. Describe los cables al Experto.",
        reply_markup=TECLADO_ARTIFICIERO
    )
    enviar_tg(
        ID_EXPERTO,
        "🚨 ¡Bomba armada! Guía al Artificiero.",
        reply_markup=TECLADO_EXPERTO
    )

    ultima_consulta = time.monotonic()

    while True:
        ahora = time.monotonic()
        if ahora - ultima_consulta >= 1.0:
            ultima_consulta = ahora
            estado = consultar_estado()
            if estado is not None:
                if not esta_activo(estado):
                    cerrar_canal(mensaje_cierre_por_resultado(estado.get("resultado")))
                    return offset

                errores_actuales = estado.get("errores", 0)
                if errores_actuales > errores_previos:
                    errores_previos = errores_actuales
                    descuento_s = estado.get("ultimoDescuentoSeg", 0)
                    enviar_tg(
                        ID_ARTIFICIERO,
                        f"⚠️ Corte incorrecto ({errores_actuales}): -{descuento_s}s."
                    )

        for update in obtener_updates(offset):
            offset = update["update_id"] + 1
            msg = update.get("message") or {}
            chat = msg.get("chat") or {}
            remitente = chat.get("id")

            if chat.get("type") != "private" or remitente not in pareja:
                continue

            texto = (msg.get("text") or "").strip()
            if not texto:
                enviar_tg(remitente, "🚫 Solo se permiten mensajes de texto durante la partida.")
                continue

            if responder_comando(remitente, texto):
                continue

            destinatario = pareja[remitente]
            rol = "💣 [Artificiero]" if remitente == ID_ARTIFICIERO else "📘 [Experto]"
            enviar_tg(destinatario, f"{rol}: {texto}")


def esperar_estado_inicio(offset):
    print(f"Esperando partida activa en {SERVIDOR_URL}...")
    ultima_consulta = 0.0

    while True:
        ahora = time.monotonic()
        if ahora - ultima_consulta >= 1.0:
            ultima_consulta = ahora
            estado = consultar_estado()
            if esta_activo(estado):
                print("Partida activa detectada! Iniciando puente de Telegram...")
                return offset, estado

        for update in obtener_updates(offset):
            offset = update["update_id"] + 1
            msg = update.get("message") or {}
            chat = msg.get("chat") or {}
            remitente = chat.get("id")

            if chat.get("type") != "private" or remitente not in pareja:
                continue

            texto = (msg.get("text") or "").strip()
            if not texto:
                enviar_tg(remitente, "🚫 Solo se permiten mensajes de texto.")
                continue

            if responder_comando(remitente, texto):
                continue

            enviar_tg(remitente, "⏳ La partida aún no inicia. Espera a que arranque.")


if __name__ == "__main__":
    try:
        offset_actual = limpiar_cola_updates()
        while True:
            offset_actual, estado_actual = esperar_estado_inicio(offset_actual)
            offset_actual = bucle_intermediario(offset_actual, estado_actual)
    except KeyboardInterrupt:
        print("\nPuente de Telegram detenido.")
