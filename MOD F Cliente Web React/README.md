# MOD F — Cliente Web React (HUD J1 / Pre-Armado)

Aplicación web en React + Vite que muestra la imagen de pre-armado desde el servidor y cambia al cronómetro en tiempo real mediante Socket.IO cuando Android o el servidor activan el estado de juego.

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
- **Red / Servidor:** por defecto `src/services/servidorApi.js` apunta a `http://172.16.184.225:3010`. Consume `GET /imagen1`, `GET /metrics`, `GET /estado`, `GET /api/estado` y el evento Socket.IO `estado_actualizado`.
- **Variables de entorno / Claves:** si el servidor corre en otra IP o en tu misma PC, crea un archivo `.env` dentro de `CLIENTE_WEB_PRE_ARMADO/my-app/` (ignorado por Git) con:
  ```env
  VITE_SERVER_URL=http://localhost:3010
  ```
  *(Este módulo de visualización no requiere tokens ni credenciales privadas en el frontend).*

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
3. Configura el archivo `.env` con `VITE_SERVER_URL` si no usarás la IP por defecto.
4. Verifica que el servidor de **MOD E** esté activo (`node app.js` en el puerto `3010`) e inicia el cliente:
   ```powershell
   npm run dev
   ```
   *(Usa `npm run dev -- --host` si quieres abrirlo desde otro dispositivo en la red local).*  
   Abre `http://localhost:5173` en el navegador y confirma en el monitor que aparezca **`🟢 Socket.IO conectado (tiempo real)`**.
