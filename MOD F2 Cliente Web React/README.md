# Protobomb — Manual del Jugador 2 (Cliente Web React)

Cliente web desarrollado con **React 19 + Vite 7** que muestra el **manual de desactivación de cables del Jugador 2 (J2)**. La aplicación obtiene las reglas del servidor por **Socket.IO** y, como respaldo, por **HTTP (`GET /api/reglas`)**.

Está pensada para ejecutarse en otra computadora dentro de la misma red que el servidor de reglas.

---

## 1. Requisitos

| Herramienta | Versión recomendada |
| --- | --- |
| Node.js | 20.19+ o 22.12+ (probado con Node 24) |
| npm | 10+ |
| Git | Cualquier versión reciente |
| Navegador | Chrome, Edge o Firefox actualizado |

Además necesitas:

- Estar en la **misma red** que el equipo donde corre el backend.
- Que el **servidor de reglas esté encendido** y con las reglas publicadas.
- Acceso al puerto del backend (por defecto `3010`).

> Vite 7 no funciona con versiones antiguas de Node. Si ves un error de versión, actualiza Node.js.

---

## 2. Instalación en otra computadora

```bash
# 1. Clona el repositorio
git clone <URL_DEL_REPOSITORIO>

# 2. Entra a la carpeta
cd "MOD F2 Cliente Web React"

# 3. Instala las dependencias
npm install

# 4. Crea tu archivo de configuración
#    (copia el ejemplo y ajusta la IP del servidor)
copy .env.example .env        # Windows (CMD)
# cp .env.example .env        # Linux / macOS

# 5. Levanta el servidor de desarrollo
npm run dev
```

Abre en el navegador la URL que muestra la terminal, normalmente:

```
http://localhost:5173
```

---

## 3. Configuración del servidor

La URL del backend se toma de la variable de entorno `VITE_SERVER_URL`:

```env
# .env
VITE_SERVER_URL=http://172.16.184.225:3010
```

Si no existe `.env`, el código usa el valor por defecto definido en `src/services/reglasApi.js`:

```
http://172.16.184.225:3010
```

### Cambiar la IP o el puerto

Si el servidor de reglas corre en otro equipo o puerto, actualiza **dos lugares**:

1. **`.env`** → `VITE_SERVER_URL=http://NUEVA_IP:NUEVO_PUERTO`
2. **`vite.config.js`** → el `target` del proxy `/api`:

```js
server: {
  proxy: {
    '/api': {
      target: 'http://NUEVA_IP:NUEVO_PUERTO',
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/api/, ''),
    },
  },
},
```

> La app usa `VITE_SERVER_URL` de forma directa para Socket.IO y para `GET /api/reglas`. El proxy de Vite solo se utiliza si haces peticiones relativas a `/api`.

### Importante sobre `.env`

- Las variables `VITE_*` se **inyectan en tiempo de compilación**. Después de cambiar `.env`, reinicia `npm run dev` o vuelve a ejecutar `npm run build`.
- El archivo `.env` **no se sube al repositorio** (está en `.gitignore`). Cada computadora debe crear el suyo a partir de `.env.example`.

---

## 4. Scripts disponibles

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Inicia el servidor de desarrollo con recarga en caliente (HMR). |
| `npm run build` | Compila la aplicación para producción en la carpeta `dist/`. |
| `npm run preview` | Sirve localmente la compilación de `dist/` para probarla. |
| `npm run lint` | Ejecuta ESLint sobre el código. |

### Acceder desde otro dispositivo de la red

Por defecto Vite escucha solo en `localhost`. Para exponerlo en la red local:

```bash
npm run dev -- --host
```

Luego entra desde el otro equipo usando `http://IP_DE_LA_PC:5173`.

---

## 5. Estructura del proyecto

```
MOD F2 Cliente Web React/
├── public/
│   └── xvite.svg
├── src/
│   ├── components/
│   │   └── NodoRegla.jsx        # Renderiza condiciones SI / ENTONCES / SINO
│   ├── services/
│   │   └── reglasApi.js         # Socket.IO + respaldo HTTP
│   ├── utils/
│   │   └── formatearReglas.js   # Colores, posiciones y formateo de reglas
│   ├── App.jsx                  # Pantalla principal del manual
│   ├── App.css
│   ├── index.css
│   └── main.jsx
├── .env.example                 # Plantilla de configuración
├── eslint.config.js
├── index.html
├── package.json
├── vite.config.js
└── README.md
```

---

## 6. Cómo se comunica con el servidor

### Socket.IO

La app se conecta a `VITE_SERVER_URL` con los transportes `websocket` y `polling`.

| Evento | Dirección | Descripción |
| --- | --- | --- |
| `connect` | cliente ← servidor | Al conectar, registra el módulo y solicita las reglas. |
| `registrar_cliente` | cliente → servidor | Envía `{ modulo: 'manual_j2' }`. |
| `consultar_reglas` | cliente → servidor | Solicita las reglas con callback de respuesta. |
| `reglas_manual` | cliente ← servidor | Recibe las reglas publicadas. |
| `reglas_publicadas` | cliente ← servidor | Avisa que hay reglas nuevas; se vuelven a solicitar. |
| `disconnect` / `connect_error` | cliente ← servidor | Manejo de desconexión y errores. |

### Respaldo HTTP

Si Socket.IO no responde en **2 segundos**, la app intenta:

```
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

---

## 7. Compilar para producción

```bash
npm run build
```

El resultado queda en `dist/`. Puedes probarlo localmente con:

```bash
npm run preview
```

Para publicarlo, sirve la carpeta `dist/` con cualquier servidor estático (Nginx, Apache, IIS, `npx serve`, etc.). Recuerda que la URL del backend se fija al momento de compilar: configura `.env` **antes** de ejecutar `npm run build`.

---

## 8. Solución de problemas

| Síntoma | Posible causa / solución |
| --- | --- |
| `🟡 Conectando Socket.IO…` indefinidamente | Backend apagado, IP/puerto incorrectos o equipos en redes distintas. Verifica con `ping 172.16.184.225` y que el puerto `3010` esté abierto. |
| `❌ Error: HTTP 404` | El backend no tiene publicado `GET /api/reglas`. Revisa la ruta en el servidor. |
| `❌ Error: Failed to fetch` | Problema de red, firewall o CORS en el backend. |
| El manual aparece vacío | Las reglas no incluyen `raiz` o el formato es inválido. Revisa la respuesta del servidor. |
| Error al instalar dependencias | Usa una versión de Node compatible (`node -v`) y borra `node_modules` + `package-lock.json` antes de reinstalar. |
| Cambié `.env` y no se refleja | Reinicia `npm run dev` o vuelve a compilar; las variables `VITE_*` se leen al iniciar/compilar. |
| No abre desde otra PC | Ejecuta `npm run dev -- --host` y permite el puerto `5173` en el firewall. |

---

## 9. Checklist rápido para otra computadora

- [ ] Node.js 20.19+ / 22.12+ instalado.
- [ ] Repositorio clonado.
- [ ] `npm install` ejecutado sin errores.
- [ ] `.env` creado con la IP correcta del servidor.
- [ ] Backend encendido y con reglas publicadas.
- [ ] Ambos equipos en la misma red.
- [ ] `npm run dev` funcionando en `http://localhost:5173`.
- [ ] Estado en pantalla: **🟢 Socket.IO conectado** y **✅ Manual cargado**.

---

## 10. Notas

- `node_modules/` y `.env` están excluidos del repositorio mediante `.gitignore`.
- La carpeta `dist/` se genera con `npm run build`; no la edites a mano.
- No subas credenciales ni tokens al repositorio.
- El proyecto no incluye el backend; este cliente solo consume sus reglas.
