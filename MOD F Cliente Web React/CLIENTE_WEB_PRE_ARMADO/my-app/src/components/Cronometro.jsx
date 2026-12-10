import { useState, useEffect } from 'react';

const DURACION_INICIAL_SEGUNDOS = 60;

// Cronómetro sincronizado con el servidor (con respaldo local para modo simulación)
export default function Cronometro({
  tiempoServidor = null,
  tiempoInicial = DURACION_INICIAL_SEGUNDOS,
  errores = 0,
  maxErrores = 3,
  penalizacion = null,
  resultadoJuego = null,
  modoSimulacion = false,
}) {
  const [segundosLocales, setSegundosLocales] = useState(DURACION_INICIAL_SEGUNDOS);

  const usarServidor = !modoSimulacion && typeof tiempoServidor === 'number';

  useEffect(() => {
    if (usarServidor) {
      return undefined;
    }

    const timer = setInterval(() => {
      setSegundosLocales((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [usarServidor]);

  const segundos = usarServidor ? Math.max(0, tiempoServidor) : segundosLocales;
  const totalBase = Math.max(1, tiempoInicial || DURACION_INICIAL_SEGUNDOS);
  const minutos = String(Math.floor(segundos / 60)).padStart(2, '0');
  const segs = String(segundos % 60).padStart(2, '0');
  const porcentaje = Math.max(0, Math.min(100, (segundos / totalBase) * 100));

  const claseUrgencia =
    resultadoJuego?.resultado === 'victoria'
      ? 'cronometro-victoria'
      : resultadoJuego?.resultado === 'derrota' || segundos <= 10
        ? 'cronometro-critico'
        : segundos <= 20
          ? 'cronometro-alerta'
          : '';

  return (
    <div className={`caja cronometro ${claseUrgencia}`}>
      <div className="cronometro-etiqueta">
        <span className="pulso-vivo" aria-hidden="true" />
        <span>
          {resultadoJuego?.resultado === 'victoria'
            ? 'DESARME COMPLETADO'
            : resultadoJuego?.resultado === 'derrota'
              ? 'PARTIDA FINALIZADA'
              : 'PARTIDA EN CURSO'}
        </span>
      </div>

      <h2>⏱️ Tiempo restante</h2>
      <p className="tiempo" aria-live="polite">
        {minutos}:{segs}
      </p>
      <p className="unidad">{segundos} segundos restantes</p>

      <div className="cronometro-barra" aria-hidden="true">
        <div className="cronometro-progreso" style={{ width: `${porcentaje}%` }} />
      </div>

      {!modoSimulacion && (
        <div className="cronometro-meta">
          <span className="cronometro-errores">
            Errores: <strong>{errores}</strong> / {maxErrores}
          </span>
        </div>
      )}

      {penalizacion && (
        <div className="penalizacion-banner" role="alert">
          ⚠️ Cable equivocado (posición {penalizacion.posicion}):{' '}
          <strong>-{penalizacion.descuentoSeg} s</strong>
        </div>
      )}

      {resultadoJuego && (
        <div
          className={`resultado-banner ${
            resultadoJuego.resultado === 'victoria'
              ? 'resultado-victoria'
              : 'resultado-derrota'
          }`}
          role="status"
        >
          {resultadoJuego.resultado === 'victoria'
            ? '🎉 ¡Desarme correcto! Partida ganada.'
            : `💥 Derrota (${
                resultadoJuego.motivo === 'acumulacion_fallos'
                  ? '3 cables equivocados'
                  : 'tiempo agotado'
              }).`}
        </div>
      )}
    </div>
  );
}
