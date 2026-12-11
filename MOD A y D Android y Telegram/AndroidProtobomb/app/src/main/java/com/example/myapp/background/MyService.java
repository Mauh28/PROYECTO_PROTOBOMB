package com.example.myapp.background;

import android.annotation.SuppressLint;
import android.app.IntentService;
import android.bluetooth.BluetoothDevice;
import android.content.Intent;
import android.util.Log;

import com.example.myapp.SimpleActivity;
import com.example.myapp.data.MyData;
import com.example.myapp.data.MyJSONParser;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.MalformedURLException;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

public class MyService extends IntentService {
    private static final String TAG = "ON-MyService";
    private MyJSONParser parser = null;
    private int offset = -1;
    private String res;

    private ConectarMiBluetooth bt_connect = null;
    private ComunicarConBluetooth bt_comm = null;
    private String serverIp = "TU_IP_SERVIDOR_AQUI"; // IP local del servidor Node.js (MOD E, puerto 3010)
    private volatile boolean ejecutando = true;

    // Configurar credenciales locales antes de compilar (ver MOD A y D Android y Telegram/README.md)
    private String botTel = "TU_BOT_TOKEN_AQUI";     // Token del bot generado con @BotFather
    private String chatId = "TU_CHAT_ID_J1_AQUI";    // Chat ID privado de J1 (Artificiero)

    public MyService() {
        super("MyService");
    }

    @Override
    public void onDestroy() {
        ejecutando = false;
        super.onDestroy();
    }

    @SuppressLint("MissingPermission")
    @Override
    protected void onHandleIntent(Intent workIntent) {
        BluetoothDevice bt = workIntent != null ? workIntent.getParcelableExtra(SimpleActivity.TAG_BLUETOOTH_DEVICE) : null;
        String devName = (bt != null && bt.getName() != null) ? bt.getName() : "Dispositivo Bluetooth";
        Log.i(TAG, "onHandleIntent(): Iniciando servicio con [" + devName + "]");

        if (bt != null) {
            bt_connect = new ConectarMiBluetooth(bt);
            boolean conectado = bt_connect.execute();
            if (conectado && bt_connect.getSocket() != null) {
                bt_comm = new ComunicarConBluetooth(bt_connect.getSocket());
                this.send("Conectado por Bluetooth a " + devName + ". A la espera del comando Iniciar...");
            } else {
                bt_comm = null;
                this.send("ALERTA: No se pudo conectar por Bluetooth con " + devName + ". Verifique que esta encendido y emparejado.");
            }
        } else {
            this.send("ALERTA: No se recibio ningun dispositivo Bluetooth.");
        }

        while (ejecutando) {
            if (esPartidaActivaEnServidor()) {
                Log.i(TAG, "Partida activa en servidor; pausando getUpdates para ceder turno a Python.");
                esperarFinDePartidaEnServidor();
                continue;
            }
            MyData data = this.get_updates();
            if (data == null) {
                try {
                    Thread.sleep(1000);
                } catch (InterruptedException ignored) {}
                continue;
            }
            if (!this.process(data)) {
                break;
            }
        }
    }

    private void send(String info) {
        Log.i(TAG, "send() a Telegram: " + info);
        try {
            String textoCodificado = URLEncoder.encode(info, "UTF-8");
            URL url = new URL("https://api.telegram.org/bot" + botTel + "/sendMessage?chat_id=" + chatId + "&text="
                    + textoCodificado);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();

            conn.setRequestMethod("GET");
            conn.setUseCaches(false);
            conn.setAllowUserInteraction(false);
            conn.setConnectTimeout(3000);
            conn.setReadTimeout(3000);
            conn.connect();

            int status = conn.getResponseCode();
            if (status == 200) {
                res = "Message Send as BOT";
            }
            conn.disconnect();
        } catch (MalformedURLException e) {
            Log.e(TAG, "send(): MalformedURLException", e);
        } catch (IOException e) {
            Log.e(TAG, "send(): IOException", e);
        }
    }

    private boolean enviarEstadoAlServidor(int estado) {
        String urlString = "http://" + serverIp + ":3010/estado";
        Log.i(TAG, "enviarEstadoAlServidor(): " + estado + " enviando a " + urlString);
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlString);
            conn = (HttpURLConnection) url.openConnection();
            conn.setDoOutput(true);
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setConnectTimeout(4000);
            conn.setReadTimeout(4000);

            String jsonInput = "{\"estado\":" + estado + ",\"origen\":\"android\"}";
            OutputStream os = conn.getOutputStream();
            os.write(jsonInput.getBytes(StandardCharsets.UTF_8));
            os.flush();
            os.close();

            int code = conn.getResponseCode();
            Log.i(TAG, "enviarEstadoAlServidor responseCode: " + code);
            return (code >= 200 && code < 300);
        } catch (Exception e) {
            Log.e(TAG, "enviarEstadoAlServidor Exception hacia " + urlString + ": ", e);
            return false;
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private boolean esPartidaActivaEnServidor() {
        String urlString = "http://" + serverIp + ":3010/api/estado";
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlString);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setUseCaches(false);
            conn.setConnectTimeout(3000);
            conn.setReadTimeout(3000);

            int code = conn.getResponseCode();
            if (code != 200) {
                return false;
            }

            BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) {
                sb.append(line);
            }
            br.close();

            JSONObject obj = new JSONObject(sb.toString());
            String fase = obj.optString("fase", "");
            boolean juegoIniciado = obj.optBoolean("juegoIniciado", false);
            boolean sinResultado = obj.isNull("resultado");
            return "activa".equals(fase) || (juegoIniciado && sinResultado);
        } catch (Exception e) {
            Log.w(TAG, "esPartidaActivaEnServidor() fallo consultando " + urlString + ": " + e.getMessage());
            return false;
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private void esperarFinDePartidaEnServidor() {
        while (ejecutando && esPartidaActivaEnServidor()) {
            try {
                Thread.sleep(1000);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return;
            }
        }
        if (ejecutando) {
            // Dar margen para que python_script cierre su ultimo getUpdates(timeout=1) sin 409
            try {
                Thread.sleep(2500);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
    }

    private MyData get_updates() {
        Log.d(TAG, "get_updates()");
        MyData data = null;
        HttpURLConnection conn = null;
        try {
            String myUrl = "https://api.telegram.org/bot" + botTel + "/getUpdates?offset=" + offset + "&timeout=2";
            URL url = new URL(myUrl);
            conn = (HttpURLConnection) url.openConnection();

            conn.setRequestMethod("GET");
            conn.setUseCaches(false);
            conn.setAllowUserInteraction(false);
            conn.setConnectTimeout(4000);
            conn.setReadTimeout(5000);
            conn.connect();

            int status = conn.getResponseCode();
            if (status == 200) {
                InputStreamReader reader = new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8);
                BufferedReader br = new BufferedReader(reader);

                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = br.readLine()) != null) {
                    sb.append(line).append("\n");
                }
                br.close();
                res = sb.toString();

                this.parser = new MyJSONParser("[" + res + "]");
                data = this.parser.getValue();
            } else {
                Log.w(TAG, "get_updates(): HTTP status=" + status);
            }
            conn.disconnect();
        } catch (MalformedURLException e) {
            Log.e(TAG, "get_updates(): MalformedURLException: " + e.getMessage(), e);
            if (conn != null) conn.disconnect();
        } catch (IOException e) {
            Log.e(TAG, "get_updates(): IOException: " + e.getMessage(), e);
            if (conn != null) conn.disconnect();
        }

        return data;
    }

    private boolean process(MyData data) {
        Log.d(TAG, "process()");
        int update_id = -1;
        String msg = "";
        for (int i = 0; i < data.msg.size(); ++i) {
            update_id = data.update_id.get(i);
            msg = data.msg.get(i);

            this.offset = update_id + 1;
            String msgTrim = msg != null ? msg.trim() : "";
            if (msgTrim.isEmpty()) {
                continue;
            }

            // Clasificar intencion con Gemini o directamente
            String comando = GeminiNLP.clasificarMensaje(msgTrim);
            String msgUpper = (comando != null && !comando.isEmpty()) ? comando.toUpperCase().trim() : msgTrim.toUpperCase();

            if (msgUpper.equals("INICIAR") || msgTrim.toUpperCase().contains("INICIAR")) {
                if (bt_comm == null || !bt_comm.isConnected()) {
                    this.send("Error: Bluetooth desconectado de Arduino. Verifique la conexion.");
                    continue;
                }

                this.send("Verificando armado con Arduino...");

                // Limpiar cualquier byte residual previo
                bt_comm.flushInputStream();

                // Enviar comando INICIAR con salto de linea requerido por Arduino
                boolean enviado = bt_comm.write("INICIAR\n");
                if (!enviado) {
                    this.send("Error al enviar solicitud por Bluetooth a Arduino.");
                    continue;
                }

                // Leer respuesta booleana de Arduino (TRUE / FALSE) con timeout de 5 segundos
                String respuestaArduino = bt_comm.readWithTimeout(5000);
                Log.i(TAG, "Respuesta recibida de Arduino: [" + respuestaArduino + "]");

                String respUpper = respuestaArduino.toUpperCase().trim();
                if (respUpper.contains("TRUE") || respUpper.equals("1")) {
                    this.send("Se armo correctamente.");
                    boolean srvOk = enviarEstadoAlServidor(1);
                    if (srvOk) {
                        this.send("Servidor notificado: estado=1.");
                        esperarFinDePartidaEnServidor();
                        return true;
                    } else {
                        this.send("Aviso: Armado correcto, pero fallo la notificacion al servidor.");
                    }
                } else if (respUpper.contains("FALSE") || respUpper.equals("0")) {
                    this.send("Verifique el armado correcto.");
                } else if (respuestaArduino.isEmpty()) {
                    this.send("Sin respuesta de Arduino (Tiempo agotado). Verifique las conexiones fisicas TX/RX de Arduino.");
                } else {
                    this.send("Respuesta de Arduino: [" + respuestaArduino + "]. Verifique el armado.");
                }
            } else {
                Log.d(TAG, "Mensaje ignorado (no es INICIAR): " + msgTrim);
            }
        }

        return true;
    }
}
