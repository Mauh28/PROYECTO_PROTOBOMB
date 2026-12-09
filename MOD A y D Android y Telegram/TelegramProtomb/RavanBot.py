import logging
import os
import requests
from telegram import Update, ReplyKeyboardMarkup, ReplyKeyboardRemove
from telegram.ext import Application, CommandHandler, MessageHandler, filters, ContextTypes
from UsingLLMs import UseLLM


class MyBot(object):
    def __init__(self, llm: UseLLM):
        logging.basicConfig(
            format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
            level=logging.INFO
        )
        self.logger = logging.getLogger(__name__)
        self.BOT_TOKEN = "8990981558:AAExkbtqg1JilrYUHVmO-oMA7R3373kQ7Bk"
        self.app = None
        self.llm = llm

        # --- Configuración Protobomb ---
        self.SERVER_BASE = "http://172.16.184.225:3010"
        self.SERVIDOR_URL = "http://172.16.184.225:3010/estado"

        # Recuerda poner aquí tu ID numérico de Telegram si vas a iniciar/probar desde tu cuenta
        self.ID_ARTIFICIERO = 8338452778
        self.ID_EXPERTO = 8988285896
        self.pareja = {
            self.ID_ARTIFICIERO: self.ID_EXPERTO,
            self.ID_EXPERTO: self.ID_ARTIFICIERO
        }
        self.bridge_activo = False

        # Teclados rápidos para acelerar la comunicación durante la partida
        self.teclado_artificiero = ReplyKeyboardMarkup(
            [["🔴 Cable Rojo", "🔵 Cable Azul", "🟡 Cable Amarillo"],
             ["✅ Módulo Listo", "⚠️ ¡Fallo!", "🔁 Repite instrucción"]],
            resize_keyboard=True
        )
        self.teclado_experto = ReplyKeyboardMarkup(
            [["✂️ Córtalo", "⏸️ Espera / No toques", "🔘 Mantén presionado"],
             ["❓ ¿Cuántos cables?", "❓ ¿Color de luz?", "✅ Siguiente módulo"]],
            resize_keyboard=True
        )

    def obtener_rol(self, chat_id):
        if chat_id == self.ID_ARTIFICIERO:
            return "💣 [Artificiero]"
        elif chat_id == self.ID_EXPERTO:
            return "📘 [Experto]"
        return "👤 [Jugador]"

    async def vigilar_estado_juego(self, context: ContextTypes.DEFAULT_TYPE):
        """Consulta el servidor NodeJS cada segundo y abre/cierra el canal con el contador."""
        try:
            r = requests.get(self.SERVIDOR_URL, timeout=2)
            if r.status_code == 200:
                data = r.json()
                juego_iniciado = (data.get("estado") == 1 or data.get("juegoIniciado") is True)

                if juego_iniciado and not self.bridge_activo:
                    self.bridge_activo = True
                    print("Estado=1 detectado! Canal abierto y teclados rápidos enviados.")
                    await context.bot.send_message(
                        chat_id=self.ID_ARTIFICIERO,
                        text="💣 ¡CONTADOR INICIADO! Canal abierto (solo texto). Describe los módulos al Experto:",
                        reply_markup=self.teclado_artificiero
                    )
                    await context.bot.send_message(
                        chat_id=self.ID_EXPERTO,
                        text="🚨 ¡BOMBA ARMADA! El contador está corriendo (solo texto). Guía al Artificiero:",
                        reply_markup=self.teclado_experto
                    )

                elif not juego_iniciado and self.bridge_activo:
                    self.bridge_activo = False
                    print("Partida finalizada. Canal cerrado.")
                    for uid in [self.ID_ARTIFICIERO, self.ID_EXPERTO]:
                        await context.bot.send_message(
                            chat_id=uid,
                            text="🛑 La partida ha terminado. Canal de comunicación cerrado.",
                            reply_markup=ReplyKeyboardRemove()
                        )
        except Exception as e:
            self.logger.debug(f"Error consultando /estado: {e}")

    async def read_command(self, update: Update, context: ContextTypes.DEFAULT_TYPE):
        comando = update.message.text.split()
        remitente = update.message.chat.id

        if 'start' in comando[0]:
            if remitente == self.ID_ARTIFICIERO:
                msg = (
                    "💣 Rol detectado: **Artificiero**.\n"
                    "Escribe `iniciar` para arrancar el contador en el servidor y abrir el canal con el Experto (solo texto)."
                )
            elif remitente == self.ID_EXPERTO:
                msg = (
                    "📘 Rol detectado: **Experto**.\n"
                    "Ten listo el manual; te avisaré en cuanto el Artificiero arranque el contador (solo texto)."
                )
            else:
                msg = (
                    "¡Hola! Estoy activo.\n"
                    "• Escríbeme cualquier mensaje para conversar con Gemma (texto).\n"
                    "• Usa /imagen <descripción> para generar una imagen con Stable Diffusion.\n"
                    "• Usa /puente on o /puente off para probar el canal sin servidor."
                )
            await update.message.reply_text(msg, parse_mode="Markdown")

        elif 'reiniciar' in comando[0]:
            try:
                res = requests.post(
                    f"{self.SERVER_BASE}/api/reiniciar-juego",
                    json={"origen": "telegram"},
                    timeout=3
                )
                if res.status_code == 200:
                    self.bridge_activo = False
                    await update.message.reply_text("🔄 Servidor reiniciado a estado 0.", reply_markup=ReplyKeyboardRemove())
                else:
                    await update.message.reply_text(f"⚠️ Error al reiniciar ({res.status_code}): {res.text}")
            except Exception as e:
                await update.message.reply_text(f"❌ No se pudo conectar con Node.js: {e}")

        elif 'puente' in comando[0]:
            if len(comando) > 1 and comando[1].lower() == 'on':
                self.bridge_activo = True
                await context.bot.send_message(self.ID_ARTIFICIERO, "✅ Canal activado manualmente.", reply_markup=self.teclado_artificiero)
                await context.bot.send_message(self.ID_EXPERTO, "✅ Canal activado manualmente.", reply_markup=self.teclado_experto)
            else:
                self.bridge_activo = False
                await update.message.reply_text("🛑 Canal desactivado.", reply_markup=ReplyKeyboardRemove())

        elif 'imagen' in comando[0]:
            prompt = " ".join(comando[1:])
            if not prompt:
                await update.message.reply_text("Escribe una descripción después de /imagen. Ejemplo: /imagen a futuristic city at sunset")
                return

            await update.message.reply_text("Generando imagen... (la primera vez puede tardar unos minutos mientras descarga el modelo)")
            img_path = self.llm.generate_image(prompt)

            with open(img_path, "rb") as local_file:
                await update.message.reply_photo(photo=local_file, caption=f"Imagen para: {prompt}")

        elif 'steps' in comando[0]:
            val = int(comando[1])
            self.llm.set_num_inference_steps(val)
            await update.message.reply_text(f"Se cambió el número de pasos a {val}")
        elif 'size' in comando[0]:
            h = int(comando[1])
            w = int(comando[2])
            self.llm.set_size(h, w)
            await update.message.reply_text(f"Se cambió el tamaño a Height={h} y Width={w}")
        elif 'output' in comando[0]:
            name = comando[1]
            self.llm.set_image_name(name)
            await update.message.reply_text(f"Se cambió el nombre del archivo a {name}")
        elif 'mostrar' in comando[0]:
            val = comando[1]
            self.llm.set_show(val)
            await update.message.reply_text(f"Se cambió el status de muestra de imagen a {val}")
        elif 'model' in comando[0]:
            m = int(comando[1])
            self.llm.set_model(m)
            await update.message.reply_text(f"Se cambió el modelo a {m}")
        elif 'modify' in comando[0]:
            c = comando[1]
            if 'lora' in c:
                l = int(comando[2])
                self.llm.set_lora(l)
                await update.message.reply_text(f"Se cambió el LoRA {l}")
            elif 'guidance_scale' in c:
                l = float(comando[2])
                self.llm.set_guidance_scale(l)
                await update.message.reply_text(f"Se cambió el Guidance Scale {l}")
            elif 'scheduler' in c:
                s = comando[2]
                self.llm.set_scheduler(s)
                await update.message.reply_text(f"Se cambió el Scheduler {s}")

    async def detectar_multimedia(self, update: Update, context: ContextTypes.DEFAULT_TYPE):
        """Bloquea fotos, audios, videos, stickers y documentos para exigir solo texto."""
        remitente = update.message.chat.id
        msg = update.message

        if remitente in self.pareja and not self.bridge_activo:
            await msg.reply_text("⏳ ¡Alto! El contador aún no arranca y las reglas exigen únicamente mensajes de texto.")
            return

        if msg.photo or msg.video:
            print(f"⚠️ Intento de envío visual detectado de {self.obtener_rol(remitente)}")
            await msg.reply_text(
                "🚫 **¡Imagen/Video bloqueado!** Por reglas del juego está prohibido mostrar la bomba o el manual. Usa únicamente texto.",
                parse_mode="Markdown"
            )
            return

        if msg.voice or msg.audio:
            print(f"⚠️ Intento de envío de audio detectado de {self.obtener_rol(remitente)}")
            await msg.reply_text(
                "🚫 **¡Audio bloqueado!** Las reglas exigen comunicación **solo por texto**. Escribe tu mensaje.",
                parse_mode="Markdown"
            )
            return

        await msg.reply_text("🚫 Formato no permitido. Comunícate únicamente mediante mensajes de texto.")

    async def read_message(self, update: Update, context: ContextTypes.DEFAULT_TYPE):
        remitente = update.message.chat.id
        texto = update.message.text
        texto_lower = texto.lower()

        # 1. Antes de que arranque el contador (bridge_activo == False)
        if remitente in self.pareja and not self.bridge_activo:
            # Si el Artificiero escribe "iniciar" o "inicia" -> arranca el juego en Node.js
            if remitente == self.ID_ARTIFICIERO and texto_lower.strip() in ["iniciar", "inicia"]:
                try:
                    res = requests.post(
                        f"{self.SERVER_BASE}/api/iniciar-juego",
                        json={"estado": 1, "origen": "telegram"},
                        timeout=3
                    )
                    if res.status_code == 200:
                        await update.message.reply_text("🚀 Orden enviada al servidor Node.js. ¡Arrancando contador!")
                    else:
                        await update.message.reply_text(f"⚠️ Error del servidor ({res.status_code}): {res.text}")
                except Exception as e:
                    await update.message.reply_text(f"❌ No se pudo conectar con Node.js en {self.SERVER_BASE}: {e}")
                return

            # Si el Experto intenta iniciar antes de tiempo -> bloquearlo
            if remitente == self.ID_EXPERTO and any(p in texto_lower for p in ["iniciar", "inicia", "empezar", "arranca"]):
                await update.message.reply_text(
                    "🚫 **Solo el Artificiero** puede iniciar la partida. Espera a que arranque el contador.",
                    parse_mode="Markdown"
                )
                return

            # Cualquier otro mensaje antes del arranque -> retenerlo
            await update.message.reply_text(
                "⏳ **Mensaje retenido:** El contador aún no empieza. Tu compañero no recibirá mensajes hasta que inicie la partida.",
                parse_mode="Markdown"
            )
            return

        # 2. Si el juego está activo -> reenviar rápido entre Artificiero y Experto
        if self.bridge_activo and remitente in self.pareja:
            destinatario = self.pareja[remitente]
            rol = self.obtener_rol(remitente)

            # Si el mensaje es largo (> 20 palabras), Gemma lo resume para ahorrar tiempo
            if len(texto.split()) > 20:
                resumen = self.llm.generate_text(
                    f"Resume este mensaje urgente de desactivación de bombas en máximo 12 palabras clave sin perder datos: '{texto}'"
                )
                await context.bot.send_message(
                    chat_id=destinatario,
                    text=f"{rol} (⚡ Resumen rápido): {resumen}"
                )
            else:
                await context.bot.send_message(chat_id=destinatario, text=f"{rol}: {texto}")
            return

        # 3. Fuera de partida para otros usuarios -> responder con Gemma
        user = update.message.from_user
        print(f"\n--- New Message from {user.first_name} (@{user.username}) ---")
        print(f"Content: {texto}")

        respuesta = self.llm.generate_text(texto)
        await update.message.reply_text(respuesta)

    def execute(self):
        self.app = Application.builder().token(self.BOT_TOKEN).build()

        # Vigilar estado del contador cada 1 segundo
        self.app.job_queue.run_repeating(self.vigilar_estado_juego, interval=1.0, first=1.0)

        self.app.add_handler(CommandHandler("start", self.read_command))
        self.app.add_handler(CommandHandler("reiniciar", self.read_command))
        self.app.add_handler(CommandHandler("puente", self.read_command))
        self.app.add_handler(CommandHandler("imagen", self.read_command))
        self.app.add_handler(CommandHandler("steps", self.read_command))
        self.app.add_handler(CommandHandler("size", self.read_command))
        self.app.add_handler(CommandHandler("output", self.read_command))
        self.app.add_handler(CommandHandler("model", self.read_command))
        self.app.add_handler(CommandHandler("mostrar", self.read_command))
        self.app.add_handler(CommandHandler("modify", self.read_command))

        filtro_no_texto = (
            filters.PHOTO
            | filters.VOICE
            | filters.AUDIO
            | filters.VIDEO
            | filters.Sticker.ALL
            | filters.Document.ALL
        )
        self.app.add_handler(MessageHandler(filtro_no_texto, self.detectar_multimedia))
        self.app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, self.read_message))

        print(f"Bot is polling... Vigilando contador en {self.SERVIDOR_URL}")
        self.app.run_polling()
