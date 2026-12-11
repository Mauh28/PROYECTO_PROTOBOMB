# MOD C — Arduino, ESP32 y Hardware

Firmware para ESP32 encargado de verificar la continuidad de 5 cables, responder a la app Android por Bluetooth (`INICIAR`), reportar desconexiones en tiempo real al servidor Node.js (`MOD E`) mediante Socket.IO v4 y avisar un corte incorrecto con el LED integrado del ESP32 y el final de partida (victoria o derrota) con un único buzzer.

## 1. Entorno probado
- **Sistema Operativo:** Windows 11 (`Windows NT 10.0.26300.0`)
- **IDE / Editor:** Arduino IDE 2.3.10
- **Plataforma / Placa:** ESP32 (`ESP32-D0WD-V3 rev 3.1`, DevKit 38 pines)

## 2. Requisitos previos (SDKs, placas y drivers)
- **Board Manager (Gestor de Tarjetas) en Arduino IDE:**
  - Instalar **`esp32` by Espressif Systems** *(confirmar versión exacta en el Gestor de Tarjetas)*.
  - Si no aparece en el gestor, agregar la URL oficial de Espressif en *Archivo → Preferencias → URLs adicionales de gestor de tarjetas*:
    `https://espressif.github.io/arduino-esp32/package_esp32_index.json`
- **Placa a seleccionar:** **`ESP32 Dev Module`** (*Herramientas → Placa → esp32 → ESP32 Dev Module*).
- **Puerto serial:** Seleccionar el puerto **`COM`** correspondiente a la placa (probado en `COM3`).
- **Driver USB-UART (si Windows no detecta el puerto COM):** `CP210x` o `CH340`, según el convertidor USB de tu placa ESP32.

## 3. Dependencias y librerías
Instalar desde el **Gestor de Bibliotecas** (*Library Manager*) de Arduino IDE:
- **`WebSockets`** por **Markus Sattler** *(provee `WebSocketsClient.h` y `SocketIOclient.h` para Socket.IO v4 / `EIO=4`; confirmar versión exacta instalada)*.
- **`ArduinoJson`** por **Benoit Blanchon** (`v7.4.3`) *(para serializar y deserializar los eventos JSON de Socket.IO; confirmar versión exacta instalada)*.

**Incluidas automáticamente con el core `esp32` (no se instalan aparte):**
- `Arduino.h`, `WiFi.h`, `WiFiMulti.h`, `HardwareSerial.h` y FreeRTOS (`QueueHandle_t`, `xQueueCreate`, `xQueueSend`, `xQueuePeek`, `xQueueReceive`, `xTaskCreatePinnedToCore`).

## 4. Configuración antes de compilar
En la parte superior de `BombaARD_POST_BTv1/BombaARD_POST_BTv1.ino`, ajustar según tu red local:
- **Servidor (`MOD E`):**
  - `SERVER_HOST`: IP local de la máquina donde corre el servidor Node.js (ej. `"172.16.184.225"`).
  - `SERVER_PORT`: `3010`
  - `SOCKET_PATH`: `"/socket.io/?modulo=arduino&EIO=4"`
- **Wi-Fi (debe ser red 2.4 GHz compatible con ESP32):**
  - `WIFI_SSID`: nombre de la red Wi-Fi.
  - `WIFI_PASS`: contraseña de la red Wi-Fi.

## 5. Cómo levantar y ejecutar el proyecto
1. Abrir Arduino IDE e instalar la plataforma **`esp32` by Espressif Systems** en el Gestor de Tarjetas.
2. Instalar las librerías **`WebSockets`** (Markus Sattler) y **`ArduinoJson`** (v7.x) desde el Gestor de Bibliotecas.
3. Abrir `MOD C Arduino/BombaARD_POST_BTv1/BombaARD_POST_BTv1.ino`.
4. Editar `SERVER_HOST`, `WIFI_SSID` y `WIFI_PASS` con los datos de tu red local.
5. Conectar el ESP32 por USB, seleccionar la placa **`ESP32 Dev Module`** y el puerto **`COM`** correspondiente.
6. Compilar y subir el sketch (*Subir*).
7. Abrir el **Monitor Serial** a **`115200` baudios**:
   - Al iniciar mostrará la tabla de estado de los 5 cables (`C1`–`C5` y `TODOS`).
   - Cuando el servidor `MOD E` esté corriendo, mostrará `[SocketIO] Conectado a: ...` y `[SocketIO] Registrado en sala: arduino`.
   - Si el servidor no responde y `DEBUG_RED` está en `1`, mostrará mensajes `[Diag]` con el resultado de la prueba TCP/HTTP y la repetirá cada 10 s mientras no haya conexión.

## 6. Hardware y conexiones
- **5 cables del circuito (`INPUT_PULLUP`, conectados a `GND`):**
  - Posición `1` → `GPIO 32` | Posición `2` → `GPIO 25` | Posición `3` → `GPIO 33` | Posición `4` → `GPIO 27` | Posición `5` → `GPIO 26`
  - Lógica: `LOW` = conectado (`true`), `HIGH` = desconectado (`false`).
- **Buzzer:** `GPIO 13` → resistencia → base de transistor NPN (buzzer alimentado desde `VIN 5V` y `GND`).
  - Sonido ascendente tipo campana en victoria (`resultado_juego: "victoria"`) y sonido de explosión en derrota (`resultado_juego: "derrota"`).
- **LED:** el circuito no lleva ningún LED externo; solo se usa el LED integrado del ESP32 (`GPIO 2`). Al recibir `corte_fallido` parpadea 3 veces (1 s encendido y 1 s apagado) como aviso de corte incorrecto, y se detiene si llega victoria o derrota. El buzzer no suena en un corte incorrecto: solo suena al ganar o perder.
- **Módulo Bluetooth externo `HC-05` (UART2 a `9600` baudios, `SERIAL_8N1`):**
  - `GPIO 16` (RX2 ESP32) → `TX` del módulo Bluetooth.
  - `GPIO 17` (TX2 ESP32) → `RX` del módulo Bluetooth.
  - `GND` compartido con el ESP32.
  - Comando recibido: `INICIAR\n` → responde `TRUE\n` si los 5 cables están conectados o `FALSE\n` en caso contrario.
  - **Emparejamiento:** para que la comunicación funcione, el `HC-05` debe estar emparejado previamente con el dispositivo Android que tiene instalada la app del módulo Android (`MOD A`). Sin ese emparejamiento, la app no puede enviar `INICIAR` ni recibir la respuesta `TRUE`/`FALSE`. El emparejamiento se hace una sola vez desde los ajustes de Bluetooth del dispositivo, antes de abrir la app.
