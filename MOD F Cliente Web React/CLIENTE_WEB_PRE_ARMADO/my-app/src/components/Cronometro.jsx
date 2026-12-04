import { useState, useEffect } from 'react';

const DURACION_INICIAL_SEGUNDOS = 60;

// Cronómetro decreciente que inicia en 01:00 cuando Android activa el cambio de estado
export default function Cronometro() {
  const [segundos, setSegundos] = useState(DURACION_INICIAL_SEGUNDOS);

  useEffect(() => {
    const timer = setInterval(() => {
      setSegundos((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const minutos = String(Math.floor(segundos / 60)).padStart(2, '0');
  const segs = String(segundos % 60).padStart(2, '0');
  const porcentaje = Math.max(0, Math.min(100, (segundos / DURACION_INICIAL_SEGUNDOS) * 100));

  const claseUrgencia =
    segundos <= 10
      ? 'cronometro-critico'
      : segundos <= 20
        ? 'cronometro-alerta'
        : '';

  return (
    <div className={`caja cronometro ${claseUrgencia}`}>
      <div className="cronometro-etiqueta">
        <span className="pulso-vivo" aria-hidden="true" />
        <span>PARTIDA EN CURSO</span>
      </div>
      <h2>⏱️ Tiempo restante</h2>
      <p className="tiempo" aria-live="polite">
        {minutos}:{segs}
      </p>
      <p className="unidad">{segundos} segundos restantes</p>
      <div className="cronometro-barra" aria-hidden="true">
        <div className="cronometro-progreso" style={{ width: `${porcentaje}%` }} />
      </div>
    </div>
  );
}
