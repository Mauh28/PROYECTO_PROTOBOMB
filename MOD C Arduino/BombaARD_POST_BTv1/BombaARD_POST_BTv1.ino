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
const char* SERVER_HOST = "172.16.184.225";
const uint16_t SERVER_PORT = 3010;
const char* SOCKET_PATH = "/socket.io/?modulo=arduino&EIO=4";
const char* EVENTO_CORTE = "cable_desconectado";

const char* WIFI_SSID = "UAS/DOCENTES";
const char* WIFI_PASS = "print('estas_reprobado')";
WiFiMulti wifiMulti;
SocketIOclient socketIO;
QueueHandle_t colaEventos;
QueueHandle_t colaFeedback;
bool socketIniciado = false;
bool socketConectado = false;
bool desconexionReportada = true;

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

void playShockwaveExplosion(int pin) {
  randomSeed(esp_random());

  // 1. Golpe seco inicial ("boom" rápido de alta energía percibida)
  for (int freq = 1900; freq >= 550; freq -= 140) {
    tone(pin, freq);
    delayMicroseconds(1800);  // Barrido ultra rápido para golpe seco
  }
  noTone(pin);
  delay(8);

  // 2. Ráfaga densa de detonación (frecuencias mezcladas sin pausas largas)
  for (int i = 0; i < 40; i++) {
    int f = random(260, 1350);
    tone(pin, f);
    delay(random(2, 6));
  }

  // 3. Onda de choque / eco decreciente (rebotes cada vez más separados y suaves)
  int echoDelay = 12;
  for (int echo = 0; echo < 6; echo++) {
    noTone(pin);
    delay(echoDelay);

    int echoFreq = random(220, 780) - (echo * 25);
    if (echoFreq < 120) echoFreq = 120;

    int pulseDuration = 18 - (echo * 2);
    if (pulseDuration < 6) pulseDuration = 6;

    for (int t = 0; t < pulseDuration; t++) {
      tone(pin, echoFreq + random(-60, 60));
      delay(2);
    }

    echoDelay += 14;
  }

  noTone(pin);
}

void tareaSocket(void* param) {
  int posicion;
  for (;;) {
    if (WiFi.status() != WL_CONNECTED) {
      socketConectado = false;
      puedeSonarResultado = false;
      if (!desconexionReportada) {
        Serial.println("[SocketIO] Desconectado");
        desconexionReportada = true;
      }
      wifiMulti.run();
      vTaskDelay(pdMS_TO_TICKS(250));
      continue;
    }

    if (!socketIniciado) {
      socketIO.begin(SERVER_HOST, SERVER_PORT, SOCKET_PATH);
      socketIO.onEvent(socketIOEvent);
      socketIO.setReconnectInterval(3000);
      socketIniciado = true;
    }

    socketIO.loop();

    if (socketConectado && socketIO.isConnected()) {
      if (xQueuePeek(colaEventos, &posicion, 0) == pdTRUE) {
        if (enviarEventoSocket(posicion)) {
          xQueueReceive(colaEventos, &posicion, 0);
        }
      }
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
  wifiMulti.addAP(WIFI_SSID, WIFI_PASS);

  pinMode(LED_ERROR_PIN, OUTPUT);
  digitalWrite(LED_ERROR_PIN, LOW);

  colaEventos = xQueueCreate(16, sizeof(int));
  colaFeedback = xQueueCreate(8, sizeof(FeedbackTipo));
  xTaskCreatePinnedToCore(tareaSocket, "TareaSocket", 8192, NULL, 1, NULL, 0);

  for (int i = 0; i < NUM_CABLES; i++) {
    pinMode(cables[i].pin, INPUT_PULLUP);
    cables[i].conectado = (digitalRead(cables[i].pin) == LOW);
    cables[i].estadoAnterior = cables[i].conectado;
  }

  Serial.println("C1    | C2    | C3    | C4    | C5    | TODOS");
  Serial.println("------|-------|-------|-------|-------|------");
  imprimirFilaTabla();

  // Prueba del buzzer al iniciar
  //playShockwaveExplosion(SPEAKER_PIN);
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
      playShockwaveExplosion(SPEAKER_PIN);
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