# MOD F2 — Manual del Jugador 2 (Cliente Web React)

Aplicación web en React + Vite que muestra el manual de desactivación de cables del Jugador 2 (J2). Las reglas se obtienen por Socket.IO y, si no hay respuesta en 2 segundos, por HTTP `GET /api/reglas`. La pantalla indica el estado de la conexión y muestra las ramas del manual según el color del primer cable.

## 1. Entorno probado
- **Sistema Operativo:** Windows 11
- **IDE / Editor:** Visual Studio Code / Antigravity IDE
- **Lenguaje / Runtime:** Node.js `v24.21.0`, npm `11.19.0` (JavaScript ES Modules / React 19)
- **Navegador:** Chrome, Edge o Firefox actualizado

## 2. Requisitos previos (SDKs, placas, drivers o servicios)
- **Node.js** v20.19+ o v22.12+ (probado con `v24.21.0`) y **npm**.
- Servidor **MOD E** (`MOD E Servidor Web NodeJS`) ejecutándose en el puerto `3010` (HTTP + Socket.IO).
- Servicio **MySQL** de MOD E activo si el servidor lo requiere para entregar las reglas.
- Reglas publicadas por **MOD B** (cliente Python) o por el módulo que las genere.
- PC cliente y servidor en la **misma red local**, con el puerto `3010` permitido en el firewall.

## 3. Dependencias y librerías
Todas se instalan dentro de `MOD F2 Cliente Web React` ejecutando `npm ci` (o `npm install`):

- **Producción:**
  - `react == ^19.2.0`
  - `react-dom == ^19.2.0`
  - `socket.io-client == ^4.8.4`
- **Desarrollo:**
  - `vite == ^7.3.1`
  - `@vitejs/plugin-react == ^5.1.1`
  - `eslint == ^9.39.1`
  - `@eslint/js == ^9.39.1`
  - `eslint-plugin-react-hooks == ^7.0.1`
  - `eslint-plugin-react-refresh == ^0.4.24`
  - `globals == ^16.5.0`
  - `@types/react == ^19.2.7`
  - `@types/react-dom == ^19.2.3`

## 4. Configuración y credenciales (NO incluir claves reales)
- **Red / Servidor:** por defecto `src/services/reglasApi.js` apunta a `http://172.16.184.225:3010`.
  - **HTTP:** consulta `GET /api/reglas` como respaldo.
  - **Socket.IO:** se conecta al mismo servidor, registra `{ modulo: 'manual_j2' }` y escucha `reglas_manual` y `reglas_publicadas`.
- **Variables de entorno / Claves:** si el servidor corre en otra IP o en la misma PC, crea un archivo `.env` en la raíz de `MOD F2 Cliente Web React` con:
  ```env
  VITE_SERVER_URL=http://localhost:3010
  ```
  El archivo `.env.example` incluido sirve como plantilla. El `.env` es local de cada equipo y no forma parte de la entrega. *(Este módulo no requiere tokens ni credenciales privadas en el frontend).*
- **Proxy de Vite:** si usas rutas relativas `/api`, actualiza el `target` en `vite.config.js` con la misma IP y puerto.

## 5. Cómo levantar y ejecutar el proyecto
1. Abre PowerShell en la carpeta del módulo:
   ```powershell
   cd "C:\ruta al proyecto\MOD F2 Cliente Web React"
   ```
2. Instala las dependencias:
   ```powershell
   npm ci
   ```
   *(Si falla o no usas `package-lock.json`, usa `npm install`).*
3. Configura el archivo `.env` con `VITE_SERVER_URL` si no usarás la IP por defecto (`172.16.184.225:3010`).
4. Asegúrate de que **MOD E** esté corriendo (`node app.js` en el puerto `3010`) y de que las reglas estén publicadas.
5. Arranca el cliente:
   ```powershell
   npm run dev
   ```
   - Para compartirlo en la misma red Wi-Fi / LAN:
     ```powershell
     npm run dev -- --host
     ```
     y abre la URL **`Network: http://<TU_IP>:5173/`** desde otra computadora.
   - Si PowerShell bloquea `npm`, ejecuta `npm.cmd run dev`.
6. Abre `http://localhost:5173` y verifica:
   - **`🟢 Socket.IO conectado`**
   - **`✅ Manual cargado (v1)`**
   - Si no conecta, revisa la IP, el firewall y que MOD E esté encendido.

### Scripts y verificación
Dentro de `MOD F2 Cliente Web React`:
- `npm run dev` — Modo desarrollo (Vite)
- `npm run build` — Compilación de producción en `dist/`
- `npm run preview` — Vista previa de producción
- `npm run lint` — Verificación con ESLint

### Estructura del módulo
```text
MOD F2 Cliente Web React/
├── README.md
├── .env.example
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
├── eslint.config.js
├── public/
│   └── xvite.svg
└── src/
    ├── main.jsx
    ├── App.jsx
    ├── App.css
    ├── index.css
    ├── components/
    │   └── NodoRegla.jsx
    ├── services/
    │   └── reglasApi.js
    └── utils/
        └── formatearReglas.js
```

## 6. Comunicación con el servidor

### Socket.IO
La aplicación se conecta a `VITE_SERVER_URL` usando los transportes `websocket` y `polling`.

| Evento | Dirección | Descripción |
| --- | --- | --- |
| `connect` | cliente ← servidor | Al conectar, registra el módulo y solicita las reglas. |
| `registrar_cliente` | cliente → servidor | Envía `{ modulo: 'manual_j2' }`. |
| `consultar_reglas` | cliente → servidor | Solicita las reglas con callback de respuesta. |
| `reglas_manual` | cliente ← servidor | Recibe las reglas publicadas. |
| `reglas_publicadas` | cliente ← servidor | Avisa que hay reglas nuevas y se vuelven a solicitar. |
| `disconnect` / `connect_error` | cliente ← servidor | Manejo de desconexión y errores. |

### Respaldo HTTP
Si Socket.IO no responde en **2 segundos**, la aplicación intenta:

```text
GET {VITE_SERVER_URL}/api/reglas
```

Si ambas vías fallan, se muestra el estado de error en pantalla.

### Formato esperado de las reglas
El cliente acepta el objeto directamente o envuelto en `{ reglas: ... }`. Debe tener una raíz con ramas por color:

```json
{
  "titulo": "Manual de Desactivación — Módulo de Cables",
  "version": 1,
  "raiz": {
    "posicion": 1,
    "ramas": {
      "rojo": {
        "tipo": "si",
        "condicion": { "op": "posicion_par", "color": "azul" },
        "entonces": { "tipo": "cortar", "objetivo": "color", "valor": "rojo" },
        "sino": { "tipo": "cortar", "objetivo": "posicion", "valor": 3 }
      }
    }
  }
}
```

## 7. Solución de problemas
| Síntoma | Posible causa / solución |
| --- | --- |
| `🟡 Conectando Socket.IO…` indefinidamente | Backend apagado, IP/puerto incorrectos o equipos en redes distintas. Verifica con `ping 172.16.184.225` y que el puerto `3010` esté abierto. |
| `❌ Error: HTTP 404` | El backend no tiene publicado `GET /api/reglas`. Revisa la ruta en MOD E. |
| `❌ Error: Failed to fetch` | Problema de red, firewall o CORS en el backend. |
| El manual aparece vacío | Las reglas no incluyen `raiz` o el formato es inválido. Revisa la respuesta del servidor. |
| Error al instalar dependencias | Usa Node.js v20.19+ o v22.12+ (`node -v`) y borra `node_modules` + `package-lock.json` antes de reinstalar. |
| Cambié `.env` y no se refleja | Reinicia `npm run dev` o vuelve a compilar; las variables `VITE_*` se leen al iniciar o compilar. |
| No abre desde otra PC | Ejecuta `npm run dev -- --host` y permite el puerto `5173` en el firewall. |

## 8. Checklist rápido para otra computadora
- [ ] Node.js v20.19+ o v22.12+ instalado.
- [ ] Carpeta del módulo copiada completa.
- [ ] `npm ci` ejecutado sin errores.
- [ ] `.env` creado con la IP correcta del servidor.
- [ ] MOD E encendido y con reglas publicadas.
- [ ] Ambos equipos en la misma red.
- [ ] `npm run dev` funcionando en `http://localhost:5173`.
- [ ] Estado en pantalla: **🟢 Socket.IO conectado** y **✅ Manual cargado**.
