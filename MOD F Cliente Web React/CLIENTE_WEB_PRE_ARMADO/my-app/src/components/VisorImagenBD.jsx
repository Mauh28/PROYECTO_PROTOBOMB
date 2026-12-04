import { useState } from 'react';

const PINES_CONEXION = [
  {
    cable: 1,
    orden: '1° (más a la izquierda)',
    casilla: 'I31',
    arriba: 'Letra I, número 31',
    abajo: 'Línea azul (-) justo debajo',
    xTop: 51.52,
    yTop: 35.64,
    xBottom: 51.17,
    yBottom: 83.84,
  },
  {
    cable: 2,
    orden: '2° cable',
    casilla: 'I36',
    arriba: 'Letra I, número 36',
    abajo: 'Línea azul (-) justo debajo',
    xTop: 58.91,
    yTop: 35.64,
    xBottom: 58.91,
    yBottom: 83.84,
  },
  {
    cable: 3,
    orden: '3° cable (centro)',
    casilla: 'I40',
    arriba: 'Letra I, número 40',
    abajo: 'Línea azul (-) justo debajo',
    xTop: 64.78,
    yTop: 35.64,
    xBottom: 65.06,
    yBottom: 83.84,
  },
  {
    cable: 4,
    orden: '4° cable',
    casilla: 'I44',
    arriba: 'Letra I, número 44',
    abajo: 'Línea azul (-) justo debajo',
    xTop: 70.72,
    yTop: 35.64,
    xBottom: 71.2,
    yBottom: 83.84,
  },
  {
    cable: 5,
    orden: '5° (más a la derecha)',
    casilla: 'I47',
    arriba: 'Letra I, número 47',
    abajo: 'Línea azul (-) justo debajo',
    xTop: 75.07,
    yTop: 35.64,
    xBottom: 75.83,
    yBottom: 83.84,
  },
];

// Componente visual para mostrar desde el inicio la imagen guardada en la base de datos
export default function VisorImagenBD({
  cargandoImagen,
  imagenInfo,
  srcImagenFinal,
  errorImagen,
  onErrorImagen,
}) {
  const [cableActivo, setCableActivo] = useState(null);
  const mostrarGuiaPines = Boolean(imagenInfo && !errorImagen);

  const contenidoImagen = (
    <div className="imagen-con-casillas">
      <img
        src={srcImagenFinal}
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
              <strong>Punta de arriba</strong>
              <p>Busca la fila con la letra <strong>I</strong> y ve al <strong>número</strong> indicado.</p>
            </div>
          </div>
          <div className="guia-paso-card">
            <span className="guia-paso-num">2</span>
            <div>
              <strong>Punta de abajo</strong>
              <p>Baja recto hasta la <strong>línea azul con el signo -</strong>.</p>
            </div>
          </div>
          <div className="guia-paso-card">
            <span className="guia-paso-num">3</span>
            <div>
              <strong>Color del cable</strong>
              <p>Usa el mismo color que ves dibujado en la imagen.</p>
            </div>
          </div>
        </section>
      )}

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
            ⚠️ No se pudo cargar la imagen desde {imagenInfo.urlOriginal ?? srcImagenFinal}.
          </p>
        ) : imagenInfo.esBase64 ? (
          contenidoImagen
        ) : (
          <a
            href={imagenInfo.urlOriginal ?? srcImagenFinal}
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
            <h3>📍 Posición exacta de cada cable</h3>
            <span>Pasa el cursor sobre un cable para resaltarlo en la imagen</span>
          </div>
          <ul className="guia-pines-lista">
            {PINES_CONEXION.map((item) => (
              <li
                key={item.cable}
                className={`guia-pines-item ${cableActivo === item.cable ? 'guia-pines-item-activo' : ''}`}
                onMouseEnter={() => setCableActivo(item.cable)}
                onMouseLeave={() => setCableActivo(null)}
              >
                <div className="guia-pines-fila-top">
                  <span className="guia-cable">Cable {item.cable}</span>
                  <span className="guia-casilla-badge">{item.casilla}</span>
                </div>
                <p className="guia-orden">{item.orden}</p>
                <p className="guia-ruta">
                  <strong>Arriba:</strong> {item.arriba}
                </p>
                <p className="guia-ruta">
                  <strong>Abajo:</strong> {item.abajo}
                </p>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}
