import React, { useState, useEffect, useCallback } from 'react';
import SensorDataTable from './SensorDataTable.jsx';

//const BASE_URL = 'http://localhost:3010';
const BASE_URL = import.meta.env.VITE_API_URL || 'http://172.16.184.225:3010';
const SENSOR_URL = `${BASE_URL}/users2`;
const METRICS_URL = `${BASE_URL}/metrics`;

function MyTable() {
  const [sensors, setSensors] = useState([]);
  const [metrics, setMetrics] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      const [resSensors, resMetrics] = await Promise.all([
        fetch(SENSOR_URL),
        fetch(METRICS_URL),
      ]);
      const dataSensors = await resSensors.json();
      const dataMetrics = await resMetrics.json();
      setSensors(Array.isArray(dataSensors) ? dataSensors : []);
      setMetrics(Array.isArray(dataMetrics) ? dataMetrics : []);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Carga inicial
  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Codigo para autorefrescar la pagina cada 5 segundos
  useEffect(() => {
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, [fetchData]);

  if (isLoading && sensors.length === 0 && metrics.length === 0) {
    return (
      <div className="container">
        <p className="msg">Cargando datos...</p>
      </div>
    );
  }

  return (
    <div className="container">
      {error && <p className="msg" style={{ color: 'red' }}>Error al conectar con el servidor: {error}</p>}

      {/* ── Tabla sensor ── */}
      <h2>Tabla Sensor</h2>
      <SensorDataTable datos={sensors} />

      {/* ── Imagen ── */}
      <div className="images-section">
        <h2>Gráficas de Métricas (Imagen 2)</h2>

        {metrics.length === 0 ? (
          <p className="msg">No hay métricas disponibles.</p>
        ) : (
          metrics.map((item, index) => {
            const id = item.id ?? item.ID ?? (index + 1);
            const img2Url = `${BASE_URL}/metrics/${id}/image2`;
            const hasImg2 = Boolean(
              (item.imagen2 && (!item.imagen2.data || item.imagen2.data.length > 0)) ||
              (item.image2 && (!item.image2.data || item.image2.data.length > 0))
            );

            return (
              <div key={id} className="metric-block">
                <p><strong>Métrica #{id}</strong> — Promedio: {item.info ?? '0'}</p>
                <div className="metric-images">
                  {hasImg2 ? (
                    <a href={img2Url} target="_blank" rel="noreferrer" title="Ver imagen completa">
                      <img
                        src={img2Url}
                        alt={`Gráfica Imagen 2 #${id}`}
                        width={320}
                        onError={(e) => {
                          if (!e.target.dataset.fallbackTried && item.imagen2?.data?.length > 0) {
                            e.target.dataset.fallbackTried = 'true';
                            try {
                              const byteArray = new Uint8Array(item.imagen2.data);
                              const blob = new Blob([byteArray], { type: 'image/png' });
                              e.target.src = URL.createObjectURL(blob);
                              return;
                            } catch (err) {
                              console.error(err);
                            }
                          }
                          e.target.style.display = 'none';
                        }}
                      />
                    </a>
                  ) : (
                    <span className="msg">Sin imagen</span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

    </div>
  );
}

export default MyTable;