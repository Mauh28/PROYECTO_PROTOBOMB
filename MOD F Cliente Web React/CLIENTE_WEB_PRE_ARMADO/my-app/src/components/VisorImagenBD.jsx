import { useState } from 'react';

const COLORES_HEX = {
  rojo: '#dc2626',
  naranja: '#f97316',
  amarillo: '#eab308',
  verde: '#16a34a',
  azul: '#2563eb',
};

const PINES_CONEXION = [
  {
    cable: 1,
    orden: '1° (izquierda)',
    casilla: 'I31',
    arriba: 'Fila I · Columna 31',
    abajo: 'Línea azul (-)',
    xTop: 51.52,
    yTop: 35.64,
    xBottom: 52.97,
    yBottom: 84.1,
  },
  {
    cable: 2,
    orden: '2° cable',
    casilla: 'I36',
    arriba: 'Fila I · Columna 36',
    abajo: 'Línea azul (-)',
    xTop: 58.91,
    yTop: 35.64,
    xBottom: 60.57,
    yBottom: 84.1,
  },
  {
    cable: 3,
    orden: '3° (centro)',
    casilla: 'I40',
    arriba: 'Fila I · Columna 40',
    abajo: 'Línea azul (-)',
    xTop: 64.78,
    yTop: 35.64,
    xBottom: 66.57,
    yBottom: 84.1,
  },
  {
    cable: 4,
    orden: '4° cable',
    casilla: 'I44',
    arriba: 'Fila I · Columna 44',
    abajo: 'Línea azul (-)',
    xTop: 70.72,
    yTop: 35.64,
    xBottom: 72.79,
    yBottom: 84.1,
  },
  {
    cable: 5,
    orden: '5° (derecha)',
    casilla: 'I47',
    arriba: 'Fila I · Columna 47',
    abajo: 'Línea azul (-)',
    xTop: 75.07,
    yTop: 35.64,
    xBottom: 78.73,
    yBottom: 84.1,
  },
];

// Componente visual para mostrar la imagen de pre-armado y la guía intuitiva de pines
export default function VisorImagenBD({
  cargandoImagen,
  imagenInfo,
  errorImagen,
  onErrorImagen,
  ordenColores = null,
}) {
  const [cableHover, setCableHover] = useState(null);
  const [cableSeleccionado, setCableSeleccionado] = useState(null);
  const cableActivo = cableHover ?? cableSeleccionado;
  const mostrarGuiaPines = Boolean(imagenInfo && !errorImagen);

  const alternarSeleccion = (numCable) => {
    setCableSeleccionado((prev) => (prev === numCable ? null : numCable));
  };

  const contenidoImagen = (
    <div className="imagen-con-casillas">
      <img
        src={imagenInfo?.src}
        alt="Imagen desde la base de datos"
        onError={onErrorImagen}
      />
      <div className="capa-casillas" aria-hidden="true">
        {PINES_CONEXION.map((item, idx) => {
          const resaltado = cableActivo === item.cable;
          const claseParidad = idx % 2 === 0 ? 'casilla-arriba-alta' : 'casilla-arriba-baja';

          return (
            <div key={item.cable}>
              <div
                className={`casilla-marcador ${claseParidad} ${resaltado ? 'casilla-resaltada' : ''}`}
                style={{ left: `${item.xTop}%`, top: `${item.yTop}%` }}
              >
                <span className="casilla-etiqueta">
                  {item.cable}·{item.casilla}
                </span>
                <span className="casilla-punto" />
              </div>

              <div
                className={`casilla-marcador casilla-abajo ${resaltado ? 'casilla-resaltada' : ''}`}
                style={{ left: `${item.xBottom}%`, top: `${item.yBottom}%` }}
              >
                <span className="casilla-punto" />
                <span className="casilla-etiqueta casilla-etiqueta-abajo">-</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className={mostrarGuiaPines ? 'visor-distribucion' : ''}>
      {mostrarGuiaPines && (
        <section className="guia-pasos-barra" aria-label="Pasos rápidos de conexión">
          <div className="guia-paso-card">
            <span className="guia-paso-num">1</span>
            <div>
              <strong>Punta de arriba (Fila I)</strong>
              <p>Busca la letra <strong>I</strong> y muévete hasta el número (<strong>31, 36, 40, 44 o 47</strong>).</p>
            </div>
          </div>
          <div className="guia-paso-card">
            <span className="guia-paso-num">2</span>
            <div>
              <strong>Punta de abajo (Línea -)</strong>
              <p>Baja recto hasta cualquier orificio de la <strong>línea azul con el signo -</strong>.</p>
            </div>
          </div>
          <div className="guia-paso-card">
            <span className="guia-paso-num">3</span>
            <div>
              <strong>Mismo color y orden</strong>
              <p>Coloca los 5 cables de izquierda a derecha igual que en la imagen.</p>
            </div>
          </div>
        </section>
      )}

      <div className={mostrarGuiaPines ? 'visor-cuerpo' : ''}>
        <div className="marco-imagen">
          {cargandoImagen && !imagenInfo ? (
            <p className="mensaje-espera">
              Cargando imagen desde la base de datos...
            </p>
          ) : !imagenInfo ? (
            <p className="mensaje-espera">
              No se encontró ninguna imagen guardada en la base de datos.
            </p>
          ) : errorImagen ? (
            <p className="mensaje-error">
              ⚠️ No se pudo cargar la imagen desde {imagenInfo.urlOriginal ?? imagenInfo.src}.
            </p>
          ) : (
            <a
              href={imagenInfo.urlOriginal ?? imagenInfo.src}
              target="_blank"
              rel="noreferrer"
              title="Abrir imagen en tamaño completo"
            >
              {contenidoImagen}
            </a>
          )}
        </div>

        {mostrarGuiaPines && (
          <aside className="guia-pines" aria-label="Guía de pines de conexión">
            <div className="guia-pines-cabecera">
              <h3>📍 Dónde conectar cada cable</h3>
              <span>Toca o pasa el cursor para señalarlo en la imagen</span>
            </div>
            <ul className="guia-pines-lista">
              {PINES_CONEXION.map((item, idx) => {
                const nombreColor = ordenColores?.[idx] ?? null;
                const hexColor = nombreColor ? COLORES_HEX[nombreColor.toLowerCase()] : null;
                const activo = cableActivo === item.cable;

                return (
                  <li
                    key={item.cable}
                    className={`guia-pines-item ${activo ? 'guia-pines-item-activo' : ''}`}
                    onMouseEnter={() => setCableHover(item.cable)}
                    onMouseLeave={() => setCableHover(null)}
                    onClick={() => alternarSeleccion(item.cable)}
                  >
                    <div className="guia-pines-fila-top">
                      <div className="guia-cable-titulo">
                        <span className="guia-cable">Cable {item.cable}</span>
                        <span className="guia-orden">
                          {nombreColor ? (
                            <span className="guia-color-tag">
                              <span
                                className="guia-color-dot"
                                style={{ backgroundColor: hexColor || '#64748b' }}
                              />
                              {nombreColor}
                            </span>
                          ) : (
                            item.orden
                          )}
                        </span>
                      </div>
                      <span className="guia-casilla-badge">{item.casilla}</span>
                    </div>

                    <div className="guia-esquema-mini">
                      <span className="guia-pin-chip guia-pin-arriba">{item.arriba}</span>
                      <span
                        className="guia-cable-linea"
                        style={{ backgroundColor: hexColor || '#3b82f6' }}
                        aria-hidden="true"
                      />
                      <span className="guia-pin-chip guia-pin-abajo">{item.abajo}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </aside>
        )}
      </div>
    </div>
  );
}
