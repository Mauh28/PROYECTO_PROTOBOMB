# Protobomb

Protobomb es un juego escolar cooperativo para dos personas. Una monta cinco cables en una protoboard y debe saber cuál desconectar antes de que se agote el tiempo. La otra tiene el manual para deducir la respuesta. La «explosión» del juego se representa con sonido y un mensaje de derrota.

## Cómo se juega

Las únicas pantallas propias del juego son las dos webs: el HUD de J1 y el manual de J2. Los jugadores se comunican por Telegram y J1 actúa sobre la protoboard. Una vez preparados, el cliente Python, el puente Android y el servidor deben funcionar en segundo plano sin que los jugadores tengan que abrirlos ni operarlos.

1. **J1** copia el armado que aparece en su pantalla. Hay cinco cables, uno de cada color: rojo, naranja, amarillo, verde y azul.
2. **J1** escribe `/inicia` en el chat privado con el bot. El teléfono comprueba por Bluetooth que los cinco cables estén conectados. Si falta alguno, el bot avisa únicamente a J1.
3. Cuando arranca la partida, el HUD de J1 oculta la imagen y muestra la cuenta regresiva. Se abre el chat a través del bot. **J2** consulta su manual y pregunta a J1 por el orden de los cables.
4. Desconectar el cable correcto da la victoria. Un corte incorrecto resta tiempo. Si el reloj llega a cero, hay derrota. El resultado se envía a ambos jugadores, se cierra el chat y el HUD muestra el siguiente armado tras una pausa.

## Arquitectura

El diagrama representa la arquitectura objetivo. Hoy B envía el PNG y la posición por `POST /api/partidas`. E guarda ambos en `solucion`, registra el armado listo y devuelve su ID. Aún faltan el orden de colores, los eventos de B por socket y la publicación de reglas para F2.

![Arquitectura del proyecto](./docs/arquitectura.svg)

## Estructura del modulo ARD/ESP32

![Estructura del modulo ARD/ESP32](./MOD%20C%20Arduino/BombaARD_POST_BTv1/diagrama_esp32.svg)

## Puesta en marcha

El repositorio tiene una integración parcial. Los pasos siguientes distinguen qué se puede probar hoy y qué requiere el trabajo de los módulos.

| Paso | Qué preparar |
| --- | --- |
| 1. Servidor y BD | En `MOD E Servidor Web NodeJS/`, preparar MySQL con `script BD.sql` (crea `solucion`), ejecutar `npm ci` y `node app.js`. El puerto HTTP y Socket.IO predeterminado es `3010`. |
| 2. ESP32 | Seguir el [README de hardware](MOD%20C%20Arduino/README.md) para instalar las bibliotecas y configurar la red. El sketch verifica continuidad por Bluetooth, reporta cortes al servidor por Socket.IO y usa un único buzzer para avisar de un corte incorrecto y del final de la partida. |
| 3. Android y Telegram | Preparar el teléfono y seleccionar el dispositivo Bluetooth antes de jugar. Android reconoce `INICIAR`; el comando objetivo es `/inicia`. Existe un relay Python separado en `TelegramProtomb/comunicacion.py`; acordar con A y D quién leerá los mensajes del bot. |
| 4. HUD de J1 | En `MOD F Cliente Web React/CLIENTE_WEB_PRE_ARMADO/my-app/`, ejecutar `npm ci` y `npm run dev`. Configurar `VITE_SERVER_URL`. El HUD usa rutas heredadas y un reloj local que baja desde 60 segundos. |
| 5. Generador | En `MOD B Cliente python/`, instalar las dependencias con `python -m pip install Pillow requests "python-socketio[client]"`. Ejecutar `python Crear_Imagen_Pre-Armado.py`: publica las reglas por Socket.IO, intenta enviar el armado inicial por HTTP y queda a la escucha de `partida_iniciada` para preparar el siguiente por Socket.IO. Si ya hay un armado listo, lo conserva. El manual consulta las reglas por Socket.IO, con `GET /api/reglas` como respaldo. |
| 6. Manual de J2 | En `MOD F2 Cliente Web React/`, ejecutar `npm ci` y `npm run dev`. El manual React escucha el estado y busca una imagen del manual; la lectura del JSON de Python sigue pendiente. |

Para la primera integración, usar una red local que permita al teléfono, al ESP32 y a los navegadores llegar al servidor. El acceso a Telegram requiere Internet. Después de implementar los módulos, abrir el HUD y el manual, dejar Python en ejecución y comprobar que aparece el armado antes de enviar `/inicia`. Los tiempos de partida, penalización y pausa final y las reglas oficiales del manual siguen pendientes.

El [índice técnico](AGENTS.md) enlaza las fichas de los siete módulos y define los contratos compartidos.
