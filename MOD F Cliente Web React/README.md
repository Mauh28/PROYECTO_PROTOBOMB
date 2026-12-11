# MOD F — Cliente Web React (HUD J1 / Pre-Armado)

Aplicación web en React + Vite que muestra la imagen de pre-armado con su guía visual e interactiva de pines (`I31`, `I36`, `I40`, `I44`, `I47` → línea `-`) y cambia al cronómetro en tiempo real mediante Socket.IO cuando inicia la partida (con alertas de penalización y respaldo local de 5 minutos / `300` s).

## 1. Entorno probado
- **Sistema Operativo:** Windows
- **IDE / Editor:** Antigravity IDE / VS Code
- **Lenguaje / Runtime:** Node.js `v24.20.0`, npm `11.19.0` (JavaScript ES Modules / React 19)

## 2. Requisitos previos (SDKs, placas, drivers o servicios)
- **Node.js** (v18 o superior recomendado) y **npm**
- Servidor **MOD E** (`MOD E Servidor Web NodeJS`) ejecutándose en el puerto `3010` (HTTP + Socket.IO)
- Servicio **MySQL** activo para que MOD E sirva las imágenes de pre-armado (`127.0.0.1:3306`, base de datos `tscu`)

## 3. Dependencias y librerías
Todas se instalan dentro de `CLIENTE_WEB_PRE_ARMADO/my-app` ejecutando `npm ci` (o `npm install`):

- **Producción:**
  - `react == ^19.3.1`
  - `react-dom == ^19.3.1`
  - `socket.io-client == ^4.8.4`
- **Desarrollo:**
  - `vite == ^8.3.6`
  - `@vitejs/plugin-react == ^6.1.2`
  - `oxlint == ^1.90.0`
  - `@types/react == ^19.3.0`
  - `@types/react-dom == ^19.3.0`

## 4. Configuración y credenciales (NO subir claves reales al repo)
- **Red / Servidor:** por defecto `src/services/servidorApi.js` apunta a `http://172.16.195.59:3010`.
  - **HTTP:** consulta `GET /imagen1` (y respaldo `GET /metrics`) para descargar la imagen de pre-armado.
  - **Socket.IO:** se conecta enviando `auth: { modulo: 'hud', cliente: 'MOD-F-PreArmado' }` y escucha `estado_actualizado`, `tiempo_actualizado`, `penalizacion_aplicada` y `resultado_juego`.
- **Variables de entorno / Claves:** si el servidor corre en otra IP o en tu misma PC, crea un archivo `.env` dentro de `CLIENTE_WEB_PRE_ARMADO/my-app/` (ignorado por Git) con:
  ```env
  VITE_SERVER_URL=http://localhost:3010
  ```
  *(Este módulo no requiere tokens ni credenciales privadas en el frontend).*

## 5. Cómo levantar y ejecutar el proyecto
1. Entra a la carpeta de la aplicación React:
   ```powershell
   cd "MOD F Cliente Web React\CLIENTE_WEB_PRE_ARMADO\my-app"
   ```
2. Instala las dependencias:
   ```powershell
   npm ci
   ```
   *(Si falla o no usas `package-lock.json`, usa `npm install`).*
3. Configura el archivo `.env` con `VITE_SERVER_URL` si no usarás la IP por defecto (`172.16.195.59:3010`).
4. Asegúrate de que **MOD E** esté corriendo (`node app.js` en el puerto `3010`) y arranca el cliente:
   ```powershell
   npm run dev
   ```
   - Si quieres compartirlo en la misma red Wi-Fi / LAN, usa:
     ```powershell
     npm run dev -- --host
     ```
     y abre la URL **`Network: http://<TU_IP>:5173/`** desde otro dispositivo.
   - Si PowerShell bloquea `npm`, ejecuta `npm.cmd run dev`.
5. Abre `http://localhost:5173` en el navegador y verifica que aparezca la imagen de pre-armado con su guía lateral de pines y el aviso **`⚪ Esperando inicio de partida`** (al iniciar una partida en el servidor cambiará automáticamente al cronómetro).

### Scripts y verificación
Dentro de `CLIENTE_WEB_PRE_ARMADO/my-app`:
- `npm run dev` — Modo desarrollo (Vite)
- `npm run build` — Compilación de producción en `dist/`
- `npm run preview` — Vista previa de producción
- `npm run lint` — Verificación con `oxlint`

### Estructura del módulo
```text
MOD F Cliente Web React/
├── README.md
└── CLIENTE_WEB_PRE_ARMADO/
    └── my-app/
        ├── index.html
        ├── package.json
        └── src/
            ├── App.jsx
            ├── index.css
            ├── services/servidorApi.js
            └── components/
                ├── PanelPreArmado.jsx
                ├── VisorImagenBD.jsx
                └── Cronometro.jsx
```
