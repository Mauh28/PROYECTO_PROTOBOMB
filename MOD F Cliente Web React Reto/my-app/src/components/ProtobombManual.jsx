import React, { useState, useEffect, useCallback } from 'react';
import './ProtobombManual.css';

const BASE_URL = '/api'; // proxy de Vite → reenvía a http://172.16.184.225:3010 (evita CORS)
const POLL_INTERVAL_MS = 5000; // cada 5 segundos consulta si ya empezó la partida
const ESTADO_ENDPOINT  = '/estado'; // endpoint de estado del servidor

const CABLE_COLORS = [
  { name: 'ROJO',     hex: '#dc2626', border: '#991b1b' },
  { name: 'NARANJA',  hex: '#f97316', border: '#c2410c' },
  { name: 'AMARILLO', hex: '#eab308', border: '#a16207' },
  { name: 'VERDE',    hex: '#16a34a', border: '#166534' },
  { name: 'AZUL',     hex: '#2563eb', border: '#1e40af' },
];

const POSITIONS = [
  { num: '1.º', title: 'Arriba',           detail: 'Cable superior de la fila' },
  { num: '2.º', title: 'Segundo',          detail: 'Segundo cable de arriba hacia abajo' },
  { num: '3.º', title: 'Centro',           detail: 'Cable central de la fila' },
  { num: '4.º', title: 'Cuarto',           detail: 'Segundo cable de abajo hacia arriba' },
  { num: '5.º', title: 'Último / Abajo',   detail: 'Primer cable de abajo hacia arriba' },
];

/* ─── Estado inicial de las reglas (vacías, placeholder) ─────────────── */
const EMPTY_RULES = Array.from({ length: 7 }, (_, i) => ({
  num: i + 1,
  condition: '—',
  action: '—',
}));

/* ─── Reglas demo (se muestran cuando el servidor confirma inicio con 200) */
const DEMO_RULES = [
  { num: 1, condition: 'Si el primer cable (arriba) es rojo,',          action: 'corta el cable rojo.' },
  { num: 2, condition: 'Si el segundo cable es naranja,',               action: 'corta el cable naranja.' },
  { num: 3, condition: 'Si el cable central es amarillo,',              action: 'corta el tercer cable.' },
  { num: 4, condition: 'Si el cuarto cable es verde,',                  action: 'corta el primer cable de abajo hacia arriba.' },
  { num: 5, condition: 'Si el segundo cable de abajo hacia arriba es azul,', action: 'corta el cable azul.' },
  { num: 6, condition: 'Si el último cable (abajo) no es rojo,',        action: 'corta el cable verde.' },
  { num: 7, condition: 'En cualquier otro caso,',                       action: 'corta el quinto cable.' },
];

export default function ProtobombManual() {
  const [status, setStatus]     = useState('waiting'); // 'waiting' | 'loading' | 'ready' | 'error'
  const [rules, setRules]       = useState(EMPTY_RULES);
  const [_gameInfo, setGameInfo] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  /* ─── Petición a /estado: si responde 200 → mostrar reglas ─────────── */
  const fetchManual = useCallback(async () => {
    setStatus('loading');
    try {
      const res = await fetch(`${BASE_URL}${ESTADO_ENDPOINT}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      // 200 OK → el juego ya empezó; usamos las reglas del body si vienen
      const data = await res.json().catch(() => ({}));
      setRules(Array.isArray(data.rules) && data.rules.length > 0 ? data.rules : DEMO_RULES);
      setGameInfo(data.info || null);
      setStatus('ready');
    } catch (err) {
      setErrorMsg(err.message);
      setStatus('error');
    }
  }, []);

  /* ─── Polling automático: consulta /estado cada 5 s hasta que inicie ─ */
  useEffect(() => {
    if (status === 'ready') return; // ya mostramos las reglas, detenemos polling

    const id = setInterval(async () => {
      try {
        const res = await fetch(`${BASE_URL}${ESTADO_ENDPOINT}`);
        if (!res.ok) return; // no 200 → sigue esperando silenciosamente

        // 200 → juego iniciado, mostramos las reglas
        const data = await res.json().catch(() => ({}));
        setRules(Array.isArray(data.rules) && data.rules.length > 0 ? data.rules : DEMO_RULES);
        setGameInfo(data.info || null);
        setStatus('ready');
      } catch {
        // silencioso en polling; el error solo aparece al presionar el botón
      }
    }, POLL_INTERVAL_MS);

    return () => clearInterval(id);
  }, [status]);

  /* ─── Contenido dinámico del encabezado según estado ───────────────── */
  const headerInfo = {
    waiting: { eyebrow: 'Esperando inicio de partida…', badge: '⏳ EN ESPERA' },
    loading: { eyebrow: 'Cargando manual desde el servidor…', badge: '🔄 CARGANDO' },
    ready:   { eyebrow: 'Partida en curso · Manual cargado', badge: '✅ EN JUEGO' },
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
                  ? 'Lee las reglas de arriba hacia abajo y aplica únicamente la primera condición que se cumpla.'
                  : 'El manual se llenará automáticamente cuando el servidor indique que la partida ha comenzado.'}
              </p>
            </div>
            <div className={`header-badge ${isReady ? 'badge-active' : ''}`}>
              {headerInfo.badge}
            </div>
          </div>
        </header>

        {/* ── Banner de estado / botón de reintento ── */}
        {status !== 'ready' && (
          <div className={`status-banner ${status}`}>
            {status === 'waiting' && (
              <>
                <span>Consultando el servidor cada {POLL_INTERVAL_MS / 1000} s…</span>
                <button type="button" className="retry-btn" onClick={fetchManual}>
                  Verificar ahora
                </button>
              </>
            )}
            {status === 'loading' && <span>Cargando instrucciones…</span>}
            {status === 'error' && (
              <>
                <span>No se pudo conectar con el servidor ({BASE_URL}).</span>
                <button type="button" className="retry-btn" onClick={fetchManual}>
                  Reintentar
                </button>
              </>
            )}
          </div>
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

        {/* ── 03 REGLAS DE CORTE (se llenan al recibir datos) ── */}
        <section className="manual-section">
          <div className="section-heading">
            <span className="section-num">03</span>
            <h2 className="section-title">Reglas de corte</h2>
          </div>

          <div className={`rules-card ${!isReady ? 'rules-locked' : ''}`}>
            <p className="rules-kicker">
              {isReady
                ? 'Evaluación secuencial de arriba hacia abajo · Aplica la primera regla válida'
                : 'Las reglas aparecerán aquí cuando el servidor inicie la partida'}
            </p>
            <div className="rules-list">
              {rules.map((rule) => (
                <div key={rule.num} className={`rule-row ${!isReady ? 'rule-placeholder' : ''}`}>
                  <span className="rule-num">{rule.num}</span>
                  <p>
                    {rule.condition !== '—' ? rule.condition : <span className="placeholder-text">Condición pendiente…</span>}{' '}
                    {rule.action !== '—' && <span className="highlight-action">{rule.action}</span>}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── 04 REFERENCIA RÁPIDA DE POSICIONES ── */}
        <section className="manual-section">
          <div className="section-heading">
            <span className="section-num">04</span>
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
