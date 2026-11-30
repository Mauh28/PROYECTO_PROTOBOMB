import React from 'react';
const DEFAULT_BASE_URL = import.meta.env.VITE_API_URL || 'http://172.16.184.225:3010';

export const MyDataTable = ({ datos = [], baseUrl = DEFAULT_BASE_URL }) => {
  if (!datos || datos.length === 0) {
    return (
      <div className="empty-state">
        <p>No hay métricas registradas en el servidor.</p>
        <span className="empty-hint">
          Ejecuta el script de escritorio Python (ClientProject.py) para calcular y enviar métricas con gráficas.
        </span>
      </div>
    );
  }

  return (
    <div className="table-responsive">
      <table className="custom-table">
        <thead>
          <tr>
            <th style={{ width: '60px' }}>#</th>
            <th style={{ width: '90px' }}>ID</th>
            <th>Métrica (info)</th>
            <th style={{ minWidth: '220px' }}>Serie Temporal (image1)</th>
            <th style={{ minWidth: '200px' }}>Gráfico de Dona (image2)</th>
          </tr>
        </thead>
        <tbody>
          {datos.map((item, index) => {
            const rowId = (item.id !== null && item.id !== undefined && item.id > 0)
              ? item.id
              : ((item.ID !== null && item.ID !== undefined && item.ID > 0)
                ? item.ID
                : (index + 1));

            // Determinar si la fila tiene datos de imagen
            const hasImg1 = Boolean(
              item.imagen1 && (!item.imagen1.data || item.imagen1.data.length > 0)
            );
            const hasImg2 = Boolean(
              item.imagen2 && (!item.imagen2.data || item.imagen2.data.length > 0)
            );

            const img1Url = `${baseUrl}/metrics/${rowId}/image1`;
            const img2Url = `${baseUrl}/metrics/${rowId}/image2`;

            return (
              <tr key={index}>
                <td className="text-muted">{index + 1}</td>
                <td>
                  <span className="badge badge-primary">#{rowId}</span>
                </td>
                <td>
                  <div className="metric-cell">
                    <span className="metric-value">{item.info ?? '0'}</span>
                    <span className="metric-label">Resultado promedio</span>
                  </div>
                </td>
                <td>
                  {hasImg1 ? (
                    <a
                      href={img1Url}
                      target="_blank"
                      rel="noreferrer"
                      className="image-preview-container"
                      title="Clic para abrir imagen en tamaño completo"
                    >
                      <img
                        src={img1Url}
                        alt={`Serie Temporal ID ${rowId}`}
                        className="table-img-thumb"
                        loading="lazy"
                        onError={(e) => {
                          e.target.style.display = 'none';
                          if (e.target.nextSibling) {
                            e.target.nextSibling.style.display = 'block';
                          }
                        }}
                      />
                      <div className="img-fallback" style={{ display: 'none' }}>
                        Error cargando imagen
                      </div>
                    </a>
                  ) : (
                    <span className="badge badge-muted">Sin imagen</span>
                  )}
                </td>
                <td>
                  {hasImg2 ? (
                    <a
                      href={img2Url}
                      target="_blank"
                      rel="noreferrer"
                      className="image-preview-container"
                      title="Clic para abrir imagen en tamaño completo"
                    >
                      <img
                        src={img2Url}
                        alt={`Gráfico de Dona ID ${rowId}`}
                        className="table-img-thumb table-img-dona"
                        loading="lazy"
                        onError={(e) => {
                          e.target.style.display = 'none';
                          if (e.target.nextSibling) {
                            e.target.nextSibling.style.display = 'block';
                          }
                        }}
                      />
                      <div className="img-fallback" style={{ display: 'none' }}>
                        Error cargando imagen
                      </div>
                    </a>
                  ) : (
                    <span className="badge badge-muted">Sin imagen</span>
                  )}
                </td>

              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default MyDataTable;
