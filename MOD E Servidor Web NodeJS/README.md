# MOD E — Servidor Web Node.js y MySQL

Servidor central de Protobomb (HTTP + Socket.IO) que gestiona el estado de la partida, el cronómetro de 60 segundos, las penalizaciones/cortes desde Arduino, el almacenamiento de armados/reglas en MySQL y la sincronización en tiempo real con Python y los clientes web.

## 1. Entorno probado
- *Sistema Operativo:* Windows 11 (64 bits)
- *IDE / Editor:* Visual Studio Code
- *Gestor de base de datos:* MySQL Workbench
- *Lenguaje / Runtime:* Node.js `v24.20.0` y npm `11.19.0`

## 2. Requisitos previos
- **Node.js** (v20 LTS o superior, probado en `v24.20.0`; incluye `npm` y `npx`).
- **MySQL Server 8.x** corriendo en el puerto `3306` (junto con MySQL Workbench o cliente `mysql` para ejecutar el script inicial).
- *(Opcional para desarrollo)* **`nodemon`** para reinicio automático al editar código; se puede ejecutar sin instalación permanente mediante `npx nodemon app.js`.

## 3. Dependencias y librerías
Incluye únicamente los archivos fuente (`app.js`, `config/`, `models/`, `services/`, `routes/`, `sockets/`, `script BD.sql`, `README.md`).

**Librerías necesarias para ejecutar el servidor (`dependencies`):**
- `express`: `^5.2.1` (servidor HTTP y rutas REST)
- `socket.io`: `^4.8.4` (comunicación en tiempo real con MOD B, MOD C y MOD F)
- `mysql2`: `^3.16.3` (conexión y pool de consultas a MySQL)
- `cors`: `^2.8.6` (permisos de acceso desde clientes en la red local)
- `morgan`: `^1.10.1` (registro de peticiones HTTP en consola)
- `body-parser`: lectura de cuerpos JSON en peticiones HTTP (incluido con `express` o instalable directo)

**Herramientas opcionales de desarrollo (`devDependencies`):**
- `nodemon`: reinicia el servidor automáticamente al guardar cambios (`npx nodemon app.js` o `npm run dev`)
- `eslint`: `^9.38.0` (revisión estática de código con `npm run lint`; `nodemon` no depende de `eslint`)

## 4. Configuración y credenciales
- *Red / Servidor:* Escucha en `0.0.0.0:3010` (`http://localhost:3010` o `http://<IP_LOCAL_SERVIDOR>:3010`). El archivo [app.js](app.js) permite conexiones de origen `localhost`, `127.0.0.1` y redes privadas (`192.168.*`, `172.*`, `10.*`).
- *Variables de entorno (opcionales, con valores locales por defecto en [config/db.js](config/db.js) y [app.js](app.js)):*
  - `PORT`: puerto del servidor HTTP + Socket.IO (por defecto `3010`).
  - `DB_HOST`: host de MySQL (por defecto `127.0.0.1`).
  - `DB_PORT`: puerto de MySQL (por defecto `3306`).
  - `DB_USER`: usuario de MySQL (por defecto `root`).
  - `DB_PASSWORD`: contraseña de MySQL (configurar en el equipo destino; por defecto usa el valor local de pruebas).
  - `DB_NAME`: nombre de la base de datos (por defecto `tscu`).

*(Si cambias de dispositivo o de red Wi-Fi, asegúrate de que el firewall de Windows permita tráfico entrante en el puerto TCP `3010` y actualiza la IP del servidor en los demás módulos: MOD A, MOD B, MOD C, MOD F y MOD F2).*

## 5. Cómo levantar y ejecutar el proyecto
1. **Abrir la carpeta del módulo:**
   Abre una terminal (cmd) dentro de la carpeta `MOD E Servidor Web NodeJS/`.
2. **Importar la base de datos en MySQL Workbench:**
   1. Abre tu conexión local en **MySQL Workbench** (asegúrate de que el servicio MySQL esté corriendo en el puerto `3306`).
   2. En el menú superior ve a **`Server`** → **`Data Import`**.
   3. Selecciona **`Import from Self-Contained File`** y busca tu archivo `tscu_backup.sql` exportado.
   4. En **`Default Target Schema`**, elige **`tscu`** (si aún no existe, haz clic en **`New...`**, escribe `tscu` y acepta; si el `tscu_backup.sql` se exportó con *Include Create Schema*, lo creará automáticamente).
   5. Haz clic en **`Start Import`**.
   - **En caso de que no se pueda importar la base de datos** (o no cuentes con el archivo de respaldo), el script SQL con la estructura vacía de las tablas (`solucion` y `reglas_manual`) se encuentra en **`MOD E Servidor Web NodeJS/script BD.sql`** ([script BD.sql](script%20BD.sql)):
     1. En MySQL Workbench abre una pestaña SQL y crea la base si no existe: `CREATE DATABASE IF NOT EXISTS tscu;`.
     2. Abre el archivo [script BD.sql](script%20BD.sql) (`File` → `Open SQL Script...`) y ejecútalo completo (ícono del rayo).
3. **Descargar e instalar las librerías de terceros (`node_modules/`, `package.json`, `package-lock.json` y `eslint.config.js`):**
   En la terminal dentro de **`MOD E Servidor Web NodeJS/`**, instala las librerías externas necesarias:
   ```cmd
   cd "MOD E Servidor Web NodeJS"
   npm init -y
   npm install express@^5.2.1 socket.io@^4.8.4 mysql2@^3.16.3 cors@^2.8.6 morgan@^1.10.1 body-parser
   npm install -D eslint@^9.38.0 nodemon
   ```
   *(Nota: si en otro caso sí incluyeras `package.json` y `package-lock.json`, basta con ejecutar `npm ci` dentro de `MOD E Servidor Web NodeJS/`.)*
4. **Configurar variables de entorno (si tu MySQL usa otro usuario, contraseña o puerto):**
   En PowerShell, antes de arrancar:
   ```powershell
   $env:DB_HOST="127.0.0.1"
   $env:DB_PORT="3306"
   $env:DB_USER="tu_usuario"
   $env:DB_PASSWORD="tu_password"
   $env:DB_NAME="tscu"
   ```
5. **Arrancar el servidor y verificar que funciona:**
   - Para iniciar el servidor normalmente (uso directo / demostración):
     ```cmd
     node app.js
     ```
   - Para iniciar el servidor en modo desarrollo (sirve para que no se interrumpa tu flujo al cambiar código):
     ```cmd
     npx nodemon app.js
     ```
   En la consola debe aparecer:
   ```text
   server on port 3010 (HTTP + Socket.IO)
   ```
   Para comprobar que responde correctamente, abre en el navegador `http://localhost:3010/api/estado` (debe devolver un JSON con `estado: 0`, `fase: "espera"` y `tiempoInicialSeg: 60`) y revisa que no aparezcan errores de conexión a MySQL en la terminal.
