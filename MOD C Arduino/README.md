# MOD C — Arduino, ESP32 y Hardware

Firmware para ESP32 encargado de verificar la continuidad de 5 cables, responder a la app Android por Bluetooth (`INICIAR`), reportar desconexiones en tiempo real al servidor Node.js (`MOD E`) mediante Socket.IO v4 y emitir avisos sonoros con un único buzzer (corte incorrecto y final de partida).

## 1. Entorno probado
- **Sistema Operativo:** Windows 11 (`Windows NT 10.0.26300.0`)
- **IDE / Editor:** Arduino IDE *(confirmar versión exacta, ej. `2.3.x`)*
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
- **`ArduinoJson`** por **Benoit Blanchon** (`v7.x`) *(para serializar y deserializar los eventos JSON de Socket.IO; confirmar versión exacta instalada)*.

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

## 6. Hardware y conexiones
- **5 cables del circuito (`INPUT_PULLUP`, conectados a `GND`):**
  - Posición `1` → `GPIO 32` | Posición `2` → `GPIO 25` | Posición `3` → `GPIO 33` | Posición `4` → `GPIO 27` | Posición `5` → `GPIO 26`
  - Lógica: `LOW` = conectado (`true`), `HIGH` = desconectado (`false`).
- **Buzzer:** `GPIO 13` → resistencia → base de transistor NPN (buzzer alimentado desde `VIN 5V` y `GND`).
  - Sonido ascendente tipo campana en victoria (`resultado_juego: "victoria"`) y sonido de explosión en derrota (`resultado_juego: "derrota"`).
- **Sin LEDs:** el montaje no lleva ningún LED, tampoco RGB. El aviso de un corte incorrecto debe ser sonoro, con el mismo buzzer. El firmware actual todavía parpadea el LED integrado de la placa al recibir `corte_fallido`; ese parpadeo no forma parte del juego y debe sustituirse por un aviso corto del buzzer.
- **Módulo Bluetooth externo (UART2 a `9600` baudios, `SERIAL_8N1`):**
  - `GPIO 16` (RX2 ESP32) → `TX` del módulo Bluetooth.
  - `GPIO 17` (TX2 ESP32) → `RX` del módulo Bluetooth.
  - `GND` compartido con el ESP32.
  - Comando recibido: `INICIAR\n` → responde `TRUE\n` si los 5 cables están conectados o `FALSE\n` en caso contrario.
