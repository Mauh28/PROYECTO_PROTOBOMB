import React, { useState, useEffect, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import './ProtobombManual.css';

const API_BASE_URL = '/api'; // proxy de Vite → reenvía a http://172.16.184.225:3010 (evita CORS)
const SERVER_URL = import.meta.env?.VITE_SERVER_URL || 'http://172.16.184.225:3010';
const ESTADO_ENDPOINT = '/estado';

const CABLE_COLORS = [
  { name: 'ROJO',     hex: '#dc2626', border: '#991b1b' },
  { name: 'NARANJA',  hex: '#f97316', border: '#c2410c' },
  { name: 'AMARILLO', hex: '#eab308', border: '#a16207' },
  { name: 'VERDE',    hex: '#16a34a', border: '#166534' },
  { name: 'AZUL',     hex: '#2563eb', border: '#1e40af' },
];

const POSITIONS = [
  { num: '1.º', title: 'Arriba',         detail: 'Cable superior de la fila' },
  { num: '2.º', title: 'Segundo',        detail: 'Segundo cable de arriba hacia abajo' },
  { num: '3.º', title: 'Centro',         detail: 'Cable central de la fila' },
  { num: '4.º', title: 'Cuarto',         detail: 'Segundo cable de abajo hacia arriba' },
  { num: '5.º', title: 'Último / Abajo', detail: 'Primer cable de abajo hacia arriba' },
];

function leerEstadoServidor(rawData) {
  const data = Array.isArray(rawData)
    ? (rawData[rawData.length - 1] ?? {})
    : (rawData ?? {});

  const estadoValor =
    data.estado !== undefined && data.estado !== null && data.estado !== '' && !Number.isNaN(Number(data.estado))
      ? Number(data.estado)
      : null;

  const activo = Boolean(
    data.fase === 'activa' ||
    (estadoValor !== null && estadoValor >= 1) ||
    data.juegoIniciado === true ||
    data.pre_armado === true ||
    data.pre_armado === 1 ||
    data.pre_armado === '1'
  );

  return {
    estadoValor,
    activo,
    imagenId: data.imagenId ?? data.imagen_id ?? null,
    imageUrl: data.imageUrl ?? data.imagen_url ?? data.imagenUrl ?? null,
    imagenBase64: data.imagenBase64 ?? data.imagen_base64 ?? null,
  };
}

async function descargarImagenComoBlob(url) {
  const separador = url.includes('?') ? '&' : '?';
  const res = await fetch(`${url}${separador}t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const blob = await res.blob();
  if (blob.size === 0) {
    throw new Error('Imagen vacía');
  }
  return URL.createObjectURL(blob);
}

export default function ProtobombManual() {
  const [status, setStatus] = useState('waiting'); // 'waiting' | 'loading' | 'ready' | 'error'
  const [socketConnected, setSocketConnected] = useState(false);
  const [manualImageSrc, setManualImageSrc] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const estadoPrevioRef = useRef(undefined);
  const blobUrlActualRef = useRef(null);
  const peticionImagenEnCursoRef = useRef(false);

  const reemplazarImagen = useCallback((nuevaSrc, esBlob = false) => {
    if (blobUrlActualRef.current) {
      URL.revokeObjectURL(blobUrlActualRef.current);
      blobUrlActualRef.current = null;
    }
    if (esBlob && nuevaSrc) {
      blobUrlActualRef.current = nuevaSrc;
    }
    setManualImageSrc(nuevaSrc);
  }, []);

  /* ─── Petición al servidor para obtener la imagen del manual ────────── */
  const cargarImagenManual = useCallback(async (estadoInfo = {}) => {
    if (peticionImagenEnCursoRef.current) return;
    peticionImagenEnCursoRef.current = true;
    setStatus('loading');
    setErrorMsg('');

    try {
      if (estadoInfo.imagenBase64) {
        const srcBase64 = estadoInfo.imagenBase64.startsWith('data:')
          ? estadoInfo.imagenBase64
          : `data:image/png;base64,${estadoInfo.imagenBase64}`;
        reemplazarImagen(srcBase64, false);
        setStatus('ready');
        return;
      }

      const candidates = [];
      if (estadoInfo.imageUrl) {
        candidates.push(
          estadoInfo.imageUrl.startsWith('http')
            ? estadoInfo.imageUrl
            : `${SERVER_URL}${estadoInfo.imageUrl}`
        );
      }
      if (estadoInfo.imagenId !== null && estadoInfo.imagenId !== undefined) {
        candidates.push(`${SERVER_URL}/metrics/${estadoInfo.imagenId}/image2`);
        candidates.push(`${SERVER_URL}/metrics/${estadoInfo.imagenId}/image1`);
      }
      candidates.push(`${SERVER_URL}/imagen2`);
      candidates.push(`${SERVER_URL}/imagen1`);

      let lastErr = null;
      for (const url of candidates) {
        try {
          const blobUrl = await descargarImagenComoBlob(url);
          reemplazarImagen(blobUrl, true);
          setStatus('ready');
          return;
        } catch (err) {
          lastErr = err;
        }
      }

      throw lastErr || new Error('No se encontró la imagen del manual en el servidor');
    } catch (err) {
      setErrorMsg(err.message);
      setStatus('error');
    } finally {
      peticionImagenEnCursoRef.current = false;
    }
  }, [reemplazarImagen]);

  /* ─── Procesa el estado recibido por Socket.IO o consulta manual ────── */
  const procesarEstado = useCallback((rawData) => {
    const estado = leerEstadoServidor(rawData);
    const valorActual = estado.estadoValor ?? (estado.activo ? 1 : 0);

    if (estadoPrevioRef.current === undefined) {
      estadoPrevioRef.current = valorActual;
      if (estado.activo) {
        cargarImagenManual(estado);
      }
      return;
    }

    if (estadoPrevioRef.current !== valorActual) {
      estadoPrevioRef.current = valorActual;
      if (estado.activo) {
        cargarImagenManual(estado);
      } else {
        reemplazarImagen(null, false);
        setStatus('waiting');
      }
    }
  }, [cargarImagenManual, reemplazarImagen]);

  /* ─── Consulta manual de respaldo a /estado ─────────────────────────── */
  const verificarAhora = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}${ESTADO_ENDPOINT}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rawData = await res.json().catch(() => ({}));
      const estado = leerEstadoServidor(rawData);

      if (estado.activo || estadoPrevioRef.current !== (estado.estadoValor ?? 0)) {
        estadoPrevioRef.current = estado.estadoValor ?? (estado.activo ? 1 : 0);
        await cargarImagenManual(estado);
      } else {
        setStatus('waiting');
      }
    } catch (err) {
      setErrorMsg(err.message);
      setStatus('error');
    }
  }, [cargarImagenManual]);

  /* ─── Socket.IO en tiempo real: escucha estado_actualizado ──────────── */
  useEffect(() => {
    const socket = io(SERVER_URL, {
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      setSocketConnected(true);
      setErrorMsg('');
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('connect_error', (err) => {
      setSocketConnected(false);
      setErrorMsg(`Socket.IO: ${err.message}`);
    });

    socket.on('estado_actualizado', (rawData) => {
      procesarEstado(rawData);
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('connect_error');
      socket.off('estado_actualizado');
      socket.disconnect();
      if (blobUrlActualRef.current) {
        URL.revokeObjectURL(blobUrlActualRef.current);
        blobUrlActualRef.current = null;
      }
    };
  }, [procesarEstado]);

  const headerInfo = {
    waiting: { eyebrow: 'Reglas previas al juego', badge: '⏳ EN ESPERA' },
    loading: { eyebrow: 'Obteniendo imagen del manual…', badge: '🔄 CARGANDO' },
    ready:   { eyebrow: 'Partida en curso · Imagen del manual cargada', badge: '✅ EN JUEGO' },
    error:   { eyebrow: `Error de conexión: ${errorMsg}`, badge: '❌ ERROR' },
  }[status];

  const isReady = status === 'ready';

  return (
    <div className="manual-page">
      <div className="manual-sheet">

        {/* ── Cabecera principal ── */}
        <header className="manual-header">
          <div className="hazard-stripe" />
          <div className="header-content">
            <div className="header-text">
              <p className="header-eyebrow">{headerInfo.eyebrow}</p>
              <h1 className="header-title">Módulo: Cables (5 cables)</h1>
              <p className="header-subtitle">
                {isReady
                  ? 'Manual recibido desde el servidor. Indica a J1 el cable correcto.'
                  : 'Revisa las reglas previas. La imagen del manual se descargará cuando cambie el estado del juego.'}
              </p>
            </div>
            <div className={`header-badge ${isReady ? 'badge-active' : ''}`}>
              {headerInfo.badge}
            </div>
          </div>
        </header>

        {/* ── Banner de estado / conexión Socket.IO ── */}
        {status !== 'ready' && (
          <div className={`status-banner ${status}`}>
            {status === 'waiting' && (
              <>
                <span>
                  {socketConnected
                    ? 'Socket.IO conectado · Esperando cambio de estado…'
                    : 'Conectando Socket.IO con el servidor…'}
                </span>
                <button type="button" className="retry-btn" onClick={verificarAhora}>
                  Verificar ahora
                </button>
              </>
            )}
            {status === 'loading' && <span>Solicitando imagen del manual al servidor…</span>}
            {status === 'error' && (
              <>
                <span>No se pudo obtener la imagen ({errorMsg || SERVER_URL}).</span>
                <button type="button" className="retry-btn" onClick={verificarAhora}>
                  Reintentar
                </button>
              </>
            )}
          </div>
        )}

        {/* ── Imagen del manual (solo cuando cambia el estado) ── */}
        {isReady && manualImageSrc && (
          <section className="manual-section">
            <div className="section-heading">
              <span className="section-num">★</span>
              <h2 className="section-title">Imagen del manual</h2>
            </div>

            <div className="manual-image-card">
              <img
                src={manualImageSrc}
                alt="Manual del módulo Protobomb"
                className="manual-image"
              />
            </div>
          </section>
        )}

        {/* ── 01 CÓMO USAR ESTE MANUAL ── */}
        <section className="manual-section">
          <div className="section-heading">
            <span className="section-num">01</span>
            <h2 className="section-title">Cómo usar este manual en pantalla</h2>
          </div>

          <div className="steps-grid">
            <article className="step-card">
              <p className="step-label">Paso A</p>
              <h3 className="step-name">Lee en orden</h3>
              <p className="step-desc">Revisa cada regla de arriba hacia abajo sin saltar ninguna línea.</p>
            </article>
            <article className="step-card">
              <p className="step-label">Paso B</p>
              <h3 className="step-name">Primera coincidencia</h3>
              <p className="step-desc">Detente en la primera condición que se cumpla y ejecuta únicamente esa acción.</p>
            </article>
            <article className="step-card">
              <p className="step-label">Paso C</p>
              <h3 className="step-name">Verifica antes de actuar</h3>
              <p className="step-desc">Confirma la posición y el color del cable antes de realizar el corte.</p>
            </article>
          </div>
        </section>

        {/* ── 02 EN EL CASO DE LOS CABLES ── */}
        <section className="manual-section">
          <div className="section-heading">
            <span className="section-num">02</span>
            <h2 className="section-title">En el caso de los cables</h2>
          </div>

          <div className="info-card">
            <ul className="bullet-list">
              <li>Este módulo contiene una fila fija de <strong>5 cables</strong>, cada uno de un color distinto sin repetir: <strong>rojo</strong>, <strong>naranja</strong>, <strong>amarillo</strong>, <strong>verde</strong> y <strong>azul</strong>.</li>
              <li>No existen LEDs, números de serie ni datos externos que consultar.</li>
              <li>Solo un cable desactiva el módulo; cortar el cable correcto completa esta sección.</li>
              <li><strong>Orden de lectura:</strong> los cables se cuentan <strong>de arriba hacia abajo</strong> (<strong>1.º</strong> el cable superior y <strong>5.º</strong> el inferior), salvo que una regla indique el conteo al revés.</li>
            </ul>
          </div>
        </section>

        {/* ── 03 REFERENCIA RÁPIDA DE POSICIONES ── */}
        <section className="manual-section">
          <div className="section-heading">
            <span className="section-num">03</span>
            <h2 className="section-title">Referencia rápida de posiciones</h2>
          </div>

          <div className="visual-card">
            <div className="vertical-positions">
              {POSITIONS.map((pos) => (
                <div key={pos.num} className="vertical-pos-row">
                  <span className="vertical-pos-badge">{pos.num}</span>
                  <div className="vertical-pos-info">
                    <span className="vertical-pos-title">{pos.title}</span>
                    <span className="vertical-pos-detail">{pos.detail}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="colors-row">
              {CABLE_COLORS.map((color) => (
                <div key={color.name} className="color-pill">
                  <span className="color-dot" style={{ backgroundColor: color.hex, borderColor: color.border }} />
                  <span className="color-name">{color.name}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
