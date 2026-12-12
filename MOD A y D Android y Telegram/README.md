# MOD A y MOD D — App Android (Puente Bluetooth) y Bot de Telegram

Módulo encargado de conectar el teléfono de J1 por Bluetooth con el ESP32 para validar la continuidad del armado (`MOD A` en `AndroidProtobomb/`) y de gestionar la comunicación privada entre J1 y J2 mediante un bot de Telegram coordinado con el servidor Node.js (`MOD D` en `TelegramProtomb/`).

---

## 1. Entorno probado
- *Sistema Operativo:* Windows 11 (PC para desarrollo/script Python) y teléfono físico Android (`minSdk 24` / Android 7.0+, probado en dispositivo real con Bluetooth)
- *IDE / Editor:* Android Studio (para `AndroidProtobomb/`) y Visual Studio Code (para `TelegramProtomb/python_script.py`)
- *Lenguaje / Runtime:* Java 11 (`JavaVersion.VERSION_11`) con Gradle `9.5.0` / AGP `9.3.3` y Python `3.12` / `3.14`

---

## 2. Requisitos previos (SDKs, placas, drivers o servicios)
- **Android SDK:** `compileSdk 37`, `targetSdk 37`, `minSdk 24` (instalado desde Android Studio SDK Manager).
- **JDK:** Java 11+ (incluido como JetBrains Runtime en Android Studio o instalado en el sistema).
- **Python:** Python 3.12 o superior con `pip`.
- **Red local y Firewall:** La PC (servidor `MOD E` y `python_script.py`) y el teléfono Android deben estar conectados a la **misma red Wi-Fi / LAN** (o hotspot), con el puerto `3010` TCP permitido en el firewall de Windows.
- **Servidor Node.js (MOD E):** Corriendo en la red local en el puerto `3010` (por defecto `http://<IP_SERVIDOR>:3010`) y en fase inicial `espera` (no `activa`).
- **Hardware (MOD C):** ESP32 / módulo Bluetooth clásico (SPP) emparejado previamente en los ajustes de Bluetooth del teléfono Android.
- **Telegram:** Un bot creado con `@BotFather` y los Chat IDs privados de J1 (Artificiero) y J2 (Experto).

---

## 3. Dependencias y librerías

### App Android (`MOD A y D Android y Telegram/AndroidProtobomb/main/`)
El repositorio contiene únicamente la carpeta `main/` (`java/`, `res/` y `AndroidManifest.xml`). Al crear el proyecto en Android Studio (Java 11, `minSdk 24`, `compileSdk`/`targetSdk 37`), se requieren estas dependencias estándar en `app/build.gradle.kts` / `gradle/libs.versions.toml` (descargadas automáticamente por Gradle):
- `androidx.appcompat:appcompat:1.8.0`
- `com.google.android.material:material:1.14.0`
- `androidx.activity:activity-ktx:1.13.0`
- `androidx.constraintlayout:constraintlayout:2.2.2`
- `junit:junit:4.13.2`, `androidx.test.ext:junit:1.3.0`, `androidx.test.espresso:espresso-core:3.7.0` (pruebas)

### Script puente de Telegram (`MOD A y D Android y Telegram/TelegramProtomb/`)
- `requests==2.34.2`
- `python-socketio==5.19.0` (incluye cliente Socket.IO / Engine.IO)

Comando de instalación desde `MOD A y D Android y Telegram/TelegramProtomb/`:
```powershell
pip install requests python-socketio websocket-client
```

---

## 4. Configuración y credenciales 
Los archivos del repositorio usan valores de marcador (`TU_*_AQUI` o `0`) con comentarios en cada línea para que coloques tus datos locales antes de compilar/ejecutar:

- *Red / Servidor:*
  - En `AndroidProtobomb/main/java/com/example/myapp/background/MyService.java` y `MiPeticionREST.java`: reemplazar `serverIp = "TU_IP_SERVIDOR_AQUI"` por la IP local del servidor Node.js (puerto `3010`).
  - En `AndroidProtobomb/main/res/xml/network_security_config.xml`: reemplazar `TU_IP_SERVIDOR_AQUI` dentro de `<domain includeSubdomains="true">TU_IP_SERVIDOR_AQUI</domain>` (junto con `android:usesCleartextTraffic="true"` en `AndroidManifest.xml`, ya configurado).
  - En `TelegramProtomb/python_script.py`: reemplazar `SERVER_BASE = "http://TU_IP_SERVIDOR_AQUI:3010"` (debe coincidir exactamente con la IP usada en Android).
- *Variables / Claves de Telegram y API:*
  - En `MyService.java`, `MiPeticionREST.java` y `python_script.py`: reemplazar `botTel = "TU_BOT_TOKEN_AQUI"` / `TOKEN = "TU_BOT_TOKEN_AQUI"` por el token de `@BotFather`.
  - **2 Chat IDs diferentes (2 cuentas de Telegram distintas):**
    - En `MyService.java` y `MiPeticionREST.java`: reemplazar `chatId = "TU_CHAT_ID_J1_AQUI"` por el Chat ID de **J1 (Artificiero)**.
    - En `python_script.py`: reemplazar `ID_ARTIFICIERO = 0` por el Chat ID numérico de **J1** (el mismo de `chatId` en Android) e `ID_EXPERTO = 0` por el Chat ID numérico de **J2 (Experto)**. **Ambos deben ser diferentes** (`ID_ARTIFICIERO != ID_EXPERTO`), provenientes de dos cuentas/dispositivos de Telegram distintos hablando al mismo bot.
  - En `AndroidProtobomb/main/java/com/example/myapp/background/GeminiNLP.java` (opcional, si se usa clasificación con Gemini): reemplazar `GEMINI_API_KEY = "TU_API_KEY_AQUI"` por tu clave de Google AI Studio. Si se deja como `"TU_API_KEY_AQUI"`, la app omite Gemini y usa coincidencia directa de texto (`INICIAR`).

### Cómo crear el bot y obtener el `TOKEN` y los `chat_id` de Telegram
1. **Crear el bot (`TOKEN`):**
   - Abre `@BotFather` en Telegram, envía `/newbot`, elige un nombre y un `@username` terminado en `bot`.
   - `@BotFather` devolverá el token con formato `1234567890:ABCdef...`.
2. **Obtener el `chat_id` de cada jugador (Opción A — usando la API oficial del bot):**
   - **Importante:** asegúrate de que ni la app Android ni `python_script.py` estén corriendo en ese momento (para no provocar `409 Conflict`).
   - Cada jugador (J1 y J2) debe abrir el chat privado con tu bot en Telegram y enviar `/start` o cualquier mensaje de texto (por ejemplo, `"hola"`).
   - Abre en un navegador web o con `curl` la URL:
     ```text
     https://api.telegram.org/bot<TOKEN_BOT_TELEGRAM>/getUpdates
     ```
   - En la respuesta JSON, busca dentro de `result[].message.chat` el campo numérico `"id"` correspondiente a cada usuario (`"type": "private"`):
     ```json
     "chat": {
       "id": 1234567890,
       "first_name": "Nombre",
       "type": "private"
     }
     ```
   - Copia ese número en `ID_ARTIFICIERO` / `chatId` (J1) y en `ID_EXPERTO` (J2).
3. **Obtener el `chat_id` (Opción B — alternativa rápida):**
   - Cada jugador puede abrir `@userinfobot` o `@RawDataBot` en Telegram y enviar `/start`; el bot responderá con su `Id` numérico personal.

---

## 5. Cómo levantar y ejecutar el proyecto

### A. App Android (`AndroidProtobomb`)
1. Crear un proyecto nuevo en **Android Studio** (*Empty Views Activity*, lenguaje **Java**, `minSdk 24`, `compileSdk`/`targetSdk 37`, package `com.example.myapp`) y reemplazar la carpeta `app/src/main/` del proyecto por `MOD A y D Android y Telegram/AndroidProtobomb/main/` (que incluye `java/`, `res/` y `AndroidManifest.xml`).
2. Verificar que la IP del servidor y `network_security_config.xml` coincidan con la PC donde corre `MOD E`, y sincronizar Gradle (**Sync Project with Gradle Files**).
3. Conectar el teléfono Android por USB (con depuración USB activada) y presionar **Run** para instalar el APK.
4. En el teléfono, otorgar permisos de **Dispositivos cercanos (Bluetooth)** y **Ubicación** (obligatorios en Android 12+ para `BLUETOOTH_SCAN` / `BLUETOOTH_CONNECT`), elegir el dispositivo Bluetooth del ESP32 en la lista y dejar el servicio corriendo.

### B. Script puente de Telegram (`TelegramProtomb`)
1. Comprobar desde la PC o navegador que el servidor `MOD E` responde en `http://<IP_SERVIDOR>:3010/api/estado`.
2. Abrir una terminal en `MOD A y D Android y Telegram/TelegramProtomb/`.
3. Instalar dependencias (si no se han instalado): `pip install requests python-socketio websocket-client`.
4. Verificar que `SERVER_BASE`, `TOKEN`, `ID_ARTIFICIERO` e `ID_EXPERTO` estén configurados y guardados.
5. Ejecutar:
   ```powershell
   python python_script.py
   ```
6. **Verificación y flujo de uso:**
   - En consola debe mostrar `[Socket.IO] Conectado a http://<IP_SERVIDOR>:3010` y `Esperando partida activa vía Socket.IO...`.
   - **Coordinación de `getUpdates`:** mientras el servidor está en `espera`, solo Android consulta `getUpdates`. Al enviar `INICIAR` desde el chat privado de J1, Android verifica continuidad por Bluetooth, notifica al servidor (`POST /estado`) y pausa su `getUpdates` mientras la partida esté `activa`; `python_script.py` espera `2.5s`, toma `getUpdates` y abre el canal entre J1 y J2 sin errores `409 Conflict`.
   - **Comandos en partida:** `/start` y `/ayuda` muestran el rol del jugador; `/tiempo` muestra tiempo restante y errores. Solo se permite texto (archivos/fotos/audios se eliminan durante la partida). Al finalizar la partida, ambos vuelven automáticamente al estado inicial para la siguiente ronda.

---

## 6. Hardware o dispositivos externos
- **Emparejamiento Bluetooth:** El teléfono Android debe estar emparejado previamente con el módulo Bluetooth conectado al ESP32 desde *Ajustes → Bluetooth* (la contraseña / PIN de emparejamiento por defecto es `1234`).
- **Protocolo serie Bluetooth (Android ↔ ESP32):**
  - UART2 en ESP32 a `9600` baudios (RX GPIO 16, TX GPIO 17).
  - Android envía `INICIAR\n` y espera hasta `5000 ms` la respuesta `TRUE\n` o `FALSE\n`.
