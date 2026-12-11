#include <Arduino.h>
#include <WiFi.h>
#include <WiFiMulti.h>
#include <ArduinoJson.h>
#include <WebSocketsClient.h>
#include <SocketIOclient.h>
#include <HardwareSerial.h>

const int MySerialRX = 16;  // GPIO 16
const int MySerialTX = 17;  // GPIO 17
HardwareSerial MySerial(2);

const int SPEAKER_PIN = 13;      // GPIO 13 -> Resistencia -> Base del NPN (buzzer alimentado desde VIN)
const int LED_ERROR_PIN = 2;     // GPIO 2 -> LED integrado del ESP32 Dev Module

const unsigned long LED_INTERVALO_MS = 1000;
const int LED_CICLOS_ERROR = 3;

enum FeedbackTipo : uint8_t {
  FEEDBACK_ERROR_LED = 1,
  FEEDBACK_VICTORIA = 2,
  FEEDBACK_DERROTA = 3
};

struct Cable { 
  const int posicion;  // Posicion del cable (1 a 5)
  const int pin;
  bool conectado;
  bool estadoAnterior;
};

// 5 cables configurados (posiciones 1 a 5)
Cable cables[] = {
  {1, 32, true, true},  // Posicion 1 -> GPIO 32
  {2, 25, true, true},  // Posicion 2 -> GPIO 25
  {3, 33, true, true},  // Posicion 3 -> GPIO 33
  {4, 27, true, true},  // Posicion 4 -> GPIO 27
  {5, 26, true, true}   // Posicion 5 -> GPIO 26
};

const int NUM_CABLES = sizeof(cables) / sizeof(cables[0]);

// Configuracion de red, servidor y Socket.IO (v4 / EIO=4)
const char* SERVER_HOST = "172.16.89.48";
const uint16_t SERVER_PORT = 3010;
const char* SOCKET_PATH = "/socket.io/?modulo=arduino&EIO=4";
const char* EVENTO_CORTE = "cable_desconectado";

//const char* WIFI_SSID = "Acer Felipe";
//const char* WIFI_PASS = "felipe2005";
//const char* WIFI_SSID = "UAS/DOCENTES";
//const char* WIFI_PASS = "print('estas_reprobado')";
//const char* WIFI_SSID = "JORGE_HERRERA_H";
//const char* WIFI_PASS = "12345678";
const char* WIFI_SSID = "TECNM/CEN INF";
const char* WIFI_PASS = "";
WiFiMulti wifiMulti;
SocketIOclient socketIO;
QueueHandle_t colaEventos;
QueueHandle_t colaFeedback;
bool socketIniciado = false;
bool socketConectado = false;
bool desconexionReportada = false;
bool wifiConectado = false;

// Bandera de estado: solo permite sonar resultado si se observo una partida activa en esta sesion
bool puedeSonarResultado = false;

// Estado no bloqueante para el parpadeo del LED integrado
bool ledParpadeando = false;
bool ledEncendido = false;
int ledCiclosRestantes = 0;
unsigned long ledUltimoCambioMs = 0;

bool todosConectados() {
  for (int i = 0; i < NUM_CABLES; i++) {
    if (digitalRead(cables[i].pin) != LOW) {
      return false;
    }
  }
  return true;
}

void encolarFeedback(FeedbackTipo tipo) {
  xQueueSend(colaFeedback, &tipo, 0);
}

void iniciarLedError() {
  ledParpadeando = true;
  ledEncendido = true;
  ledCiclosRestantes = LED_CICLOS_ERROR;
  ledUltimoCambioMs = millis();
  digitalWrite(LED_ERROR_PIN, HIGH);
}

void detenerLedError() {
  ledParpadeando = false;
  ledEncendido = false;
  ledCiclosRestantes = 0;
  digitalWrite(LED_ERROR_PIN, LOW);
}

void actualizarLedError() {
  if (!ledParpadeando) {
    return;
  }

  unsigned long ahora = millis();
  if (ahora - ledUltimoCambioMs < LED_INTERVALO_MS) {
    return;
  }

  ledUltimoCambioMs = ahora;
  if (ledEncendido) {
    digitalWrite(LED_ERROR_PIN, LOW);
    ledEncendido = false;
    ledCiclosRestantes--;
    if (ledCiclosRestantes <= 0) {
      ledParpadeando = false;
    }
  } else if (ledCiclosRestantes > 0) {
    digitalWrite(LED_ERROR_PIN, HIGH);
    ledEncendido = true;
  }
}

void registrarModuloArduino() {
  JsonDocument doc;
  JsonArray array = doc.to<JsonArray>();
  array.add("registrar_cliente");
  array.add("arduino");

  String payload;
  serializeJson(doc, payload);
  socketIO.sendEVENT(payload);
}

void manejarEventoServidor(const uint8_t* payload, size_t length) {
  if (payload == nullptr || length == 0) {
    return;
  }

  JsonDocument doc;
  DeserializationError error = deserializeJson(doc, payload, length);
  if (error) {
    Serial.printf("[SocketIO] Error parseando JSON: %s\n", error.c_str());
    return;
  }

  const char* eventName = doc[0] | "";
  JsonObject data = doc[1].as<JsonObject>();

  if (strcmp(eventName, "estado_actualizado") == 0) {
    const char* fase = data["fase"] | "";
    bool juegoIniciado = data["juegoIniciado"] | false;

    if (strcmp(fase, "activa") == 0 || (juegoIniciado && data["resultado"].isNull())) {
      puedeSonarResultado = true;
    } else if (strcmp(fase, "espera") == 0) {
      puedeSonarResultado = false;
    }
    return;
  }

  if (strcmp(eventName, "corte_fallido") == 0) {
    int errores = data["errores"] | 0;
    int maxErrores = data["maxErrores"] | 3;
    Serial.printf("[SocketIO] Corte fallido (%d/%d). Activando LED de peligro.\n", errores, maxErrores);
    encolarFeedback(FEEDBACK_ERROR_LED);
    return;
  }

  if (strcmp(eventName, "resultado_juego") == 0) {
    if (!puedeSonarResultado) {
      Serial.println("[SocketIO] Resultado ignorado (sin partida activa previa en esta sesion)");
      return;
    }

    puedeSonarResultado = false;
    const char* resultado = data["resultado"] | "";

    if (strcmp(resultado, "victoria") == 0) {
      Serial.println("[SocketIO] Resultado: VICTORIA -> Sonido de campana");
      encolarFeedback(FEEDBACK_VICTORIA);
    } else if (strcmp(resultado, "derrota") == 0) {
      Serial.println("[SocketIO] Resultado: DERROTA -> Sonido de explosion");
      encolarFeedback(FEEDBACK_DERROTA);
    }
    return;
  }

  if (strcmp(eventName, "error_corte") == 0) {
    const char* errCod = data["error"] | "";
    const char* errMsg = data["msg"] | "";
    Serial.printf("[SocketIO] Corte rechazado (%s): %s\n", errCod, errMsg);
    return;
  }

  if (strcmp(eventName, "cliente_registrado") == 0) {
    const char* sala = data["sala"] | "";
    Serial.printf("[SocketIO] Registrado en sala: %s\n", sala);
  }
}

void socketIOEvent(socketIOmessageType_t type, uint8_t* payload, size_t length) {
  switch (type) {
    case sIOtype_DISCONNECT:
      socketConectado = false;
      puedeSonarResultado = false;
      if (!desconexionReportada) {
        Serial.println("[SocketIO] Desconectado");
        desconexionReportada = true;
      }
      break;

    case sIOtype_CONNECT:
      Serial.printf("[SocketIO] Conectado a: %.*s\n", (int)length, (const char*)payload);
      // Requerido en Socket.IO v3/v4 para unirse al namespace raiz "/"
      socketIO.send(sIOtype_CONNECT, "/");
      socketConectado = true;
      desconexionReportada = false;
      puedeSonarResultado = false;
      registrarModuloArduino();
      break;

    case sIOtype_EVENT:
      Serial.printf("[SocketIO] Evento recibido: %.*s\n", (int)length, (const char*)payload);
      manejarEventoServidor(payload, length);
      break;

    case sIOtype_ACK:
      Serial.printf("[SocketIO] ACK (%u bytes)\n", (unsigned int)length);
      break;

    case sIOtype_ERROR:
      socketConectado = false;
      puedeSonarResultado = false;
      Serial.printf("[SocketIO] Error (%u bytes)\n", (unsigned int)length);
      break;

    case sIOtype_BINARY_EVENT:
    case sIOtype_BINARY_ACK:
      break;
  }
}

bool enviarEventoSocket(int posicion) {
  if (WiFi.status() != WL_CONNECTED || !socketConectado || !socketIO.isConnected()) {
    return false;
  }

  JsonDocument doc;
  JsonArray array = doc.to<JsonArray>();
  array.add(EVENTO_CORTE);

  JsonObject data = array.add<JsonObject>();
  data["posicion"] = posicion;

  String payload;
  serializeJson(doc, payload);

  bool enviado = socketIO.sendEVENT(payload);
  Serial.printf("[SocketIO] Emitido %s -> %s\n", payload.c_str(), enviado ? "OK" : "ERROR");
  return enviado;
}

void playVictoryChime(int pin) {
  const int notas[] = { 523, 659, 784, 1047 };  // Do5, Mi5, Sol5, Do6
  const int duraciones[] = { 90, 90, 90, 260 };

  for (int i = 0; i < 4; i++) {
    tone(pin, notas[i]);
    delay(duraciones[i]);
    noTone(pin);
    delay(25);
  }
}

void playDeltaruneExplosion(int pin) {
  randomSeed(esp_random());

  // 1. Impacto inicial: barrido descendente rapido para marcar el golpe
  for (int freq = 3100; freq >= 1350; freq -= 220) {
    tone(pin, freq);
    delay(7);
  }
  noTone(pin);
  delay(6);

  // 2. Cuerpo de la explosion: caida progresiva del tono base con textura chiptune
  const int pasos = 38;
  for (int i = 0; i < pasos; i++) {
    int baseFreq = map(i, 0, pasos - 1, 2450, 1250);
    int jitter = random(-260, 260);
    int f = constrain(baseFreq + jitter, 1150, 3200);
    int dur = random(11, 22);

    tone(pin, f);
    delay(dur);

    // Corte rapido para dar grano/ruido sin perder toda la energia del buzzer
    noTone(pin);
    delay(random(2, 6));
  }

  // 3. Cola decreciente: rebotes cortos cada vez mas espaciados
  for (int i = 0; i < 7; i++) {
    delay(12 + i * 7);
    int baseCola = map(i, 0, 6, 1750, 1180);
    int f = constrain(baseCola + random(-180, 180), 1100, 2400);
    int dur = max(8, 18 - i * 2);

    tone(pin, f);
    delay(dur);
    noTone(pin);
  }

  noTone(pin);
}

const char* wifiStatusTexto(wl_status_t status) {
  switch (status) {
    case WL_NO_SSID_AVAIL: return "WL_NO_SSID_AVAIL (red no encontrada / posible 5 GHz)";
    case WL_CONNECT_FAILED: return "WL_CONNECT_FAILED (clave o autenticacion rechazada)";
    case WL_CONNECTION_LOST: return "WL_CONNECTION_LOST";
    case WL_DISCONNECTED: return "WL_DISCONNECTED";
    case WL_IDLE_STATUS: return "WL_IDLE_STATUS";
    case WL_CONNECTED: return "WL_CONNECTED";
    default: return "OTRO";
  }
}

void diagnosticarConexionServidor() {
  WiFiClient probe;
  Serial.printf("[Diag] Probando TCP a %s:%u...\n", SERVER_HOST, SERVER_PORT);

  if (!probe.connect(SERVER_HOST, SERVER_PORT, 2000)) {
    Serial.printf("[Diag] TCP FALLO hacia %s:%u (firewall, servidor caido o aislamiento de red)\n",
      SERVER_HOST, SERVER_PORT);
    return;
  }

  Serial.printf("[Diag] TCP OK hacia %s:%u. Probando HTTP polling...\n", SERVER_HOST, SERVER_PORT);
  probe.print(String("GET ") + SOCKET_PATH + "&transport=polling HTTP/1.1\r\n" +
              "Host: " + SERVER_HOST + ":" + SERVER_PORT + "\r\n" +
              "Connection: close\r\n\r\n");

  unsigned long inicio = millis();
  while (!probe.available() && millis() - inicio < 2000) {
    vTaskDelay(pdMS_TO_TICKS(20));
  }

  if (probe.available()) {
    String statusLine = probe.readStringUntil('\n');
    statusLine.trim();
    Serial.printf("[Diag] Respuesta HTTP: %s\n", statusLine.c_str());
  } else {
    Serial.println("[Diag] TCP conecto pero el servidor no respondio HTTP en 2s");
  }

  probe.stop();
}

void tareaSocket(void* param) {
  int posicion;
  bool wifiIntentoReportado = false;
  int ultimoWifiEstado = -1;
  unsigned long ultimoLogWifiMs = 0;
  unsigned long ultimoDiagSocketMs = 0;

  for (;;) {
    if (WiFi.status() != WL_CONNECTED) {
      if (wifiConectado) {
        wifiConectado = false;
        wifiIntentoReportado = false;
        ultimoWifiEstado = -1;
        Serial.println("[WiFi] Conexion perdida");
      }

      socketConectado = false;
      puedeSonarResultado = false;
      if (!desconexionReportada) {
        Serial.println("[SocketIO] Desconectado");
        desconexionReportada = true;
      }

      if (!wifiIntentoReportado) {
        Serial.printf("[WiFi] Conectando a %s...\n", WIFI_SSID);
        wifiIntentoReportado = true;
        ultimoLogWifiMs = millis();
      }

      wl_status_t estado = (wl_status_t)wifiMulti.run();
      unsigned long ahora = millis();
      if (estado != WL_CONNECTED && ((int)estado != ultimoWifiEstado || ahora - ultimoLogWifiMs >= 10000)) {
        ultimoWifiEstado = (int)estado;
        ultimoLogWifiMs = ahora;
        Serial.printf("[WiFi] Sin conexion -> %s (%d)\n", wifiStatusTexto(estado), (int)estado);
      }

      vTaskDelay(pdMS_TO_TICKS(250));
      continue;
    }

    if (!wifiConectado) {
      wifiConectado = true;
      wifiIntentoReportado = false;
      ultimoWifiEstado = WL_CONNECTED;
      Serial.printf("[WiFi] Conectado! IP: %s | Mascara: %s | GW: %s | Canal: %d | BSSID: %s | RSSI: %d dBm\n",
        WiFi.localIP().toString().c_str(),
        WiFi.subnetMask().toString().c_str(),
        WiFi.gatewayIP().toString().c_str(),
        WiFi.channel(),
        WiFi.BSSIDstr().c_str(),
        WiFi.RSSI());
    }

    if (!socketIniciado) {
      diagnosticarConexionServidor();
      desconexionReportada = false;
      Serial.printf("[SocketIO] Iniciando cliente hacia %s:%u%s\n", SERVER_HOST, SERVER_PORT, SOCKET_PATH);
      socketIO.begin(SERVER_HOST, SERVER_PORT, SOCKET_PATH);
      socketIO.setExtraHeaders("");
      socketIO.onEvent(socketIOEvent);
      socketIO.setReconnectInterval(3000);
      socketIniciado = true;
      ultimoDiagSocketMs = millis();
    }

    socketIO.loop();

    if (socketConectado && socketIO.isConnected()) {
      if (xQueuePeek(colaEventos, &posicion, 0) == pdTRUE) {
        if (enviarEventoSocket(posicion)) {
          xQueueReceive(colaEventos, &posicion, 0);
        }
      }
    } else if (millis() - ultimoDiagSocketMs >= 10000) {
      ultimoDiagSocketMs = millis();
      Serial.printf("[SocketIO] Sin conexion con %s:%u (reintentando...)\n", SERVER_HOST, SERVER_PORT);
      diagnosticarConexionServidor();
    }

    vTaskDelay(pdMS_TO_TICKS(5));
  }
}

void imprimirFilaTabla() {
  Serial.printf("%-5s | %-5s | %-5s | %-5s | %-5s | %s\n",
    cables[0].conectado ? "true" : "false",
    cables[1].conectado ? "true" : "false",
    cables[2].conectado ? "true" : "false",
    cables[3].conectado ? "true" : "false",
    cables[4].conectado ? "true" : "false",
    todosConectados() ? "true" : "false");
}

void setup() {
  MySerial.begin(9600, SERIAL_8N1, MySerialRX, MySerialTX);
  Serial.begin(115200);
  WiFi.mode(WIFI_STA);
  wifiMulti.addAP(WIFI_SSID, WIFI_PASS);

  pinMode(LED_ERROR_PIN, OUTPUT);
  digitalWrite(LED_ERROR_PIN, LOW);

  colaEventos = xQueueCreate(16, sizeof(int));
  colaFeedback = xQueueCreate(8, sizeof(FeedbackTipo));

  for (int i = 0; i < NUM_CABLES; i++) {
    pinMode(cables[i].pin, INPUT_PULLUP);
    cables[i].conectado = (digitalRead(cables[i].pin) == LOW);
    cables[i].estadoAnterior = cables[i].conectado;
  }

  Serial.println("C1    | C2    | C3    | C4    | C5    | TODOS");
  Serial.println("------|-------|-------|-------|-------|------");
  imprimirFilaTabla();

  xTaskCreatePinnedToCore(tareaSocket, "TareaSocket", 8192, NULL, 1, NULL, 0);

  // Prueba del buzzer al iniciar (quitar cuando termines las pruebas)
  //playDeltaruneExplosion(SPEAKER_PIN);
  //playVictoryChime(SPEAKER_PIN);
}

void loop() {
  FeedbackTipo fb;
  while (xQueueReceive(colaFeedback, &fb, 0) == pdTRUE) {
    if (fb == FEEDBACK_ERROR_LED) {
      iniciarLedError();
    } else if (fb == FEEDBACK_VICTORIA) {
      detenerLedError();
      playVictoryChime(SPEAKER_PIN);
    } else if (fb == FEEDBACK_DERROTA) {
      detenerLedError();
      playDeltaruneExplosion(SPEAKER_PIN);
    }
  }
  actualizarLedError();
  if (MySerial.available() > 0) {
    String mensaje = MySerial.readStringUntil('\n');
    mensaje.trim();
    Serial.print("[BT] Peticion recibida: [");
    Serial.print(mensaje);
    Serial.println("]");

    String msgUpper = mensaje;
    msgUpper.toUpperCase();

    if (msgUpper.indexOf("INICIAR") >= 0) {
      bool armado = todosConectados();
      MySerial.print(armado ? "TRUE\n" : "FALSE\n");
      MySerial.flush();
      Serial.printf("[BT] Respuesta enviada con exito: %s\n", armado ? "TRUE" : "FALSE");
    }
  }

  bool huboCambio = false;

  for (int i = 0; i < NUM_CABLES; i++) {
    cables[i].conectado = (digitalRead(cables[i].pin) == LOW);

    if (cables[i].conectado != cables[i].estadoAnterior) {
      cables[i].estadoAnterior = cables[i].conectado;
      huboCambio = true;

      // Cuando un cable pasa a false (desconectado), encola su posicion para enviarla por Socket.IO
      if (!cables[i].conectado) {
        int pos = cables[i].posicion;
        xQueueSend(colaEventos, &pos, 0);
      }
    }
  }

  if (huboCambio) {
    imprimirFilaTabla();
    delay(20);
  }
}