import { useState, useEffect, useCallback, useRef } from 'react';
import './App.css';
import NodoRegla from './components/NodoRegla.jsx';
import {
  SERVER_URL,
  crearSocketManual,
  obtenerReglasHttpRespaldo,
} from './services/reglasApi.js';
import {
  CABLE_COLORS,
  COLOR_MAP,
  POSITIONS,
  extraerReglas,
} from './utils/formatearReglas.js';

export default function App() {
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'error'
  const [socketConnected, setSocketConnected] = useState(false);
  const [manual, setManual] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const socketRef = useRef(null);

  const cargarReglasHttp = useCallback(async () => {
    const reglasValidas = await obtenerReglasHttpRespaldo();
    setManual(reglasValidas);
    setStatus('ready');
    setErrorMsg('');
  }, []);

  const solicitarReglas = useCallback(() => {
    setStatus('loading');
    setErrorMsg('');

    const socket = socketRef.current;
    if (socket && socket.connected) {
      let respondido = false;
      const timerRespaldo = setTimeout(() => {
        if (!respondido) {
          cargarReglasHttp().catch((err) => {
            setErrorMsg(`Sin respuesta de Socket.IO (${err.message})`);
            setStatus('error');
          });
        }
      }, 2000);

      socket.emit('consultar_reglas', (resp) => {
        respondido = true;
        clearTimeout(timerRespaldo);
        const reglasValidas = extraerReglas(resp);
        if (reglasValidas) {
          setManual(reglasValidas);
          setStatus('ready');
          setErrorMsg('');
        } else {
          cargarReglasHttp().catch((err) => {
            setErrorMsg(resp?.error || err.message);
            setStatus('error');
          });
        }
      });
      return;
    }

    cargarReglasHttp().catch((err) => {
      setErrorMsg(err.message);
      setStatus('error');
    });
  }, [cargarReglasHttp]);

  useEffect(() => {
    const socket = crearSocketManual();
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketConnected(true);
      socket.emit('registrar_cliente', { modulo: 'manual_j2' });
      solicitarReglas();
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('connect_error', (err) => {
      setSocketConnected(false);
      setErrorMsg(`Socket.IO: ${err.message}`);
      cargarReglasHttp().catch(() => {
        setStatus('error');
      });
    });

    socket.on('reglas_manual', (payload) => {
      const reglasValidas = extraerReglas(payload);
      if (reglasValidas) {
        setManual(reglasValidas);
        setStatus('ready');
        setErrorMsg('');
      }
    });

    socket.on('reglas_publicadas', () => {
      solicitarReglas();
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('connect_error');
      socket.off('reglas_manual');
      socket.off('reglas_publicadas');
      socket.disconnect();
      socketRef.current = null;
    };
  }, [solicitarReglas, cargarReglasHttp]);

  const isReady = status === 'ready';
  const ramas = manual?.raiz?.ramas ? Object.entries(manual.raiz.ramas) : [];

  return (
    <div className="contenedor">
      {/* ── Encabezado estilo MOD F ── */}
      <header className="hud-header">
        <span className="hud-kicker">
          <span className="pulso-vivo" />
          PROTOBOMB · MANUAL DEL JUGADOR 2
        </span>
        <h1>{manual?.titulo || 'Manual de Desactivación — Módulo de Cables'}</h1>
        <p className="hud-subtitle">
          Pide a J1 los 5 colores de izquierda a derecha (1.º al 5.º) y sigue la rama según el primer cable.
        </p>
        <p className="servidor-url">
          Servidor: {SERVER_URL} (Socket.IO consultar_reglas · respaldo GET /api/reglas)
        </p>
      </header>

      {/* ── Estado de conexión Socket.IO ── */}
      <section className="caja status-bar">
        <div className="status-pills">
          <span className={`estado-pill ${socketConnected ? 'estado-activo' : 'estado-espera'}`}>
            {socketConnected ? '🟢 Socket.IO conectado' : '🟡 Conectando Socket.IO…'}
          </span>
          {isReady && (
            <span className="estado-pill estado-activo">
              ✅ Manual cargado (v{manual?.version ?? 1})
            </span>
          )}
          {status === 'loading' && (
            <span className="estado-pill estado-espera">🔄 Solicitando reglas…</span>
          )}
          {status === 'error' && (
            <span className="estado-pill estado-error">❌ Error: {errorMsg}</span>
          )}
        </div>
        <button type="button" className="btn" onClick={solicitarReglas}>
          Actualizar manual
        </button>
      </section>

      {/* ── 01 MANUAL DE SOLUCIONES ── */}
      <section className="caja">
        <div className="caja-header">
          <h2>
            Manual de soluciones (según el cable en posición {manual?.raiz?.posicion ?? 1})
          </h2>
        </div>

        {status === 'loading' && (
          <p className="info-msg">Cargando reglas desde el servidor…</p>
        )}

        {status === 'error' && (
          <p className="info-msg">
            No se pudieron obtener las soluciones del servidor ({SERVER_URL}). Verifica que el servidor esté encendido y tenga las reglas publicadas.
          </p>
        )}

        {isReady && (
          <div className="branches-list">
            {ramas.map(([color, nodo]) => {
              const colorInfo = COLOR_MAP[color] || {
                name: color.toUpperCase(),
                hex: '#52525b',
                border: '#27272a',
              };
              return (
                <article key={color} className="branch-card">
                  <div className="branch-header">
                    <span
                      className="color-dot"
                      style={{ backgroundColor: colorInfo.hex, borderColor: colorInfo.border }}
                    />
                    <h3 className="branch-title">
                      Si el cable {manual?.raiz?.posicion ?? 1} es <strong>{colorInfo.name}</strong>
                    </h3>
                  </div>
                  <NodoRegla nodo={nodo} />
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* ── 02 CÓMO USAR ESTE MANUAL ── */}
      <section className="caja">
        <div className="caja-header">
          <h2>Cómo usar este manual</h2>
        </div>
        <div className="steps-grid">
          <article className="step-card">
            <p className="step-label">Paso A</p>
            <h3 className="step-name">Confirma el orden</h3>
            <p className="step-desc">Pide a J1 los 5 colores en orden de posición 1 a 5 (izquierda a derecha).</p>
          </article>
          <article className="step-card">
            <p className="step-label">Paso B</p>
            <h3 className="step-name">Ubica la rama</h3>
            <p className="step-desc">Entra en la tarjeta del color que corresponde al cable en posición 1.</p>
          </article>
          <article className="step-card">
            <p className="step-label">Paso C</p>
            <h3 className="step-name">Comunica el corte</h3>
            <p className="step-desc">Evalúa cada condición SI / ENTONCES / SINO e indica a J1 qué cable cortar.</p>
          </article>
        </div>
      </section>

      {/* ── 03 REFERENCIA RÁPIDA DE POSICIONES Y COLORES ── */}
      <section className="caja">
        <div className="caja-header">
          <h2>Referencia rápida de posiciones y colores</h2>
        </div>
        <div className="vertical-positions">
          {POSITIONS.map((pos) => (
            <div key={pos.num} className="vertical-pos-row">
              <span className="vertical-pos-badge">{pos.num}</span>
              <span className="vertical-pos-title">{pos.title}</span>
              <span className="vertical-pos-detail">{pos.detail}</span>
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
      </section>
    </div>
  );
}
