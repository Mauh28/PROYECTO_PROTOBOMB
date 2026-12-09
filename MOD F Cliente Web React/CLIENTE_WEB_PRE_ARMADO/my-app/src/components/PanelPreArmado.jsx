import { useState, useEffect, useCallback, useRef } from 'react';
import Cronometro from './Cronometro.jsx';
import MonitorEstado from './MonitorEstado.jsx';
import VisorImagenBD from './VisorImagenBD.jsx';
import {
  BASE_URL,
  INTERVALO_MS,
  consultarEstadoServidor,
  consultarUltimaImagenBD,
  crearSocketEstado,
  leerEstadoPreArmado,
} from '../services/servidorApi.js';

export default function PanelPreArmado() {
  const [cambioDetectado, setCambioDetectado] = useState(false);

  const [imagenInfo, setImagenInfo] = useState(null);
  const [versionImagen, setVersionImagen] = useState(() => Date.now());
  const [cargandoImagen, setCargandoImagen] = useState(false);
  const [errorImagen, setErrorImagen] = useState(false);/*  */
  const [errorImagenPeticion, setErrorImagenPeticion] = useState(null);

  const [estadoServidor, setEstadoServidor] = useState(null);
  const [estadoAnterior, setEstadoAnterior] = useState(null);
  const [cargandoEstado, setCargandoEstado] = useState(false);
  const [errorEstado, setErrorEstado] = useState(null);
  const [modoSimulacion, setModoSimulacion] = useState(false);
  const [pollingActivo, setPollingActivo] = useState(true);
  const [socketConectado, setSocketConectado] = useState(false);
  const [intervaloMs, setIntervaloMs] = useState(INTERVALO_MS);
  const [tiempoRestante, setTiempoRestante] = useState(null);
  const [tiempoInicial, setTiempoInicial] = useState(60);
  const [erroresJuego, setErroresJuego] = useState(0);
  const [maxErroresJuego, setMaxErroresJuego] = useState(3);
  const [penalizacionBanner, setPenalizacionBanner] = useState(null);
  const [resultadoJuego, setResultadoJuego] = useState(null);
  const [totalPeticiones, setTotalPeticiones] = useState(0);
  const [totalCambios, setTotalCambios] = useState(0);
  const [ultimaConsulta, setUltimaConsulta] = useState(null);
  const [ultimoCambio, setUltimoCambio] = useState(null);
  const [cambioReciente, setCambioReciente] = useState(false);
  const [historialCambios, setHistorialCambios] = useState([]);
  const [infoServidor, setInfoServidor] = useState(null);
  const [actualizadoEnServidor, setActualizadoEnServidor] = useState(null);

  const cambioDetectadoRef = useRef(false);
  const peticionEstadoEnCursoRef = useRef(false);
  const peticionImagenEnCursoRef = useRef(false);
  const estadoPrevioRef = useRef(undefined);
  const timeoutCambioRef = useRef(null);
  const timeoutPenalizacionRef = useRef(null);
  const timeoutResultadoRef = useRef(null);
  const mostrandoResultadoRef = useRef(false);
  const blobUrlActualRef = useRef(null);

  const reemplazarImagenInfo = useCallback((nuevaInfo) => {
    if (blobUrlActualRef.current && blobUrlActualRef.current !== nuevaInfo?.src) {
      URL.revokeObjectURL(blobUrlActualRef.current);
    }
    blobUrlActualRef.current = nuevaInfo?.esBlob ? nuevaInfo.src : null;
    setImagenInfo(nuevaInfo);
  }, []);

  const cargarImagenBD = useCallback(async () => {
    if (peticionImagenEnCursoRef.current) {
      return;
    }

    peticionImagenEnCursoRef.current = true;
    try {
      setCargandoImagen(true);
      setErrorImagenPeticion(null);

      const ultima = await consultarUltimaImagenBD();
      if (!ultima) {
        reemplazarImagenInfo(null);
        setErrorImagen(false);
        return;
      }

      reemplazarImagenInfo({
        src: ultima.url,
        urlOriginal: ultima.urlOriginal ?? ultima.url,
        esBase64: false,
        esBlob: Boolean(ultima.esBlob),
        id: ultima.id,
        info: ultima.info,
      });
      setVersionImagen(Date.now());
      setErrorImagen(false);
    } catch (err) {
      setErrorImagenPeticion(err.message);
    } finally {
      setCargandoImagen(false);
      peticionImagenEnCursoRef.current = false;
    }
  }, [reemplazarImagenInfo]);

  const volverAPreArmado = useCallback(() => {
    if (timeoutResultadoRef.current) {
      clearTimeout(timeoutResultadoRef.current);
      timeoutResultadoRef.current = null;
    }
    mostrandoResultadoRef.current = false;
    cambioDetectadoRef.current = false;
    setCambioDetectado(false);
    setResultadoJuego(null);
    setPenalizacionBanner(null);
    cargarImagenBD();
  }, [cargarImagenBD]);

  const mostrarResultadoTemporal = useCallback((resultado, motivo) => {
    setResultadoJuego({
      resultado: resultado ?? null,
      motivo: motivo ?? null,
    });
    mostrandoResultadoRef.current = true;
    if (timeoutResultadoRef.current) {
      clearTimeout(timeoutResultadoRef.current);
    }
    timeoutResultadoRef.current = setTimeout(() => {
      volverAPreArmado();
    }, 5000);
  }, [volverAPreArmado]);

  const procesarEstado = useCallback((estado) => {
    const horaActual = new Date().toLocaleTimeString();

    setTotalPeticiones((prev) => prev + 1);
    setUltimaConsulta(horaActual);
    setInfoServidor(estado.info ?? null);
    setActualizadoEnServidor(estado.actualizadoEn ?? null);

    if (estadoPrevioRef.current === undefined) {
      estadoPrevioRef.current = estado.estadoValor;
    } else if (estadoPrevioRef.current !== estado.estadoValor) {
      const anterior = estadoPrevioRef.current;
      const nuevo = estado.estadoValor;
      const registroCambio = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        hora: horaActual,
        anterior,
        nuevo,
        info: estado.info ?? null,
        comando: estado.comando ?? null,
      };

      setEstadoAnterior(anterior);
      estadoPrevioRef.current = nuevo;
      setTotalCambios((prev) => prev + 1);
      setUltimoCambio(registroCambio);
      setHistorialCambios((prev) => [registroCambio, ...prev].slice(0, 15));
      setCambioReciente(true);

      if (timeoutCambioRef.current) {
        clearTimeout(timeoutCambioRef.current);
      }
      timeoutCambioRef.current = setTimeout(() => {
        setCambioReciente(false);
      }, 4000);
    }

    setEstadoServidor(estado.estadoValor);
    setErrorEstado(null);

    if (typeof estado.tiempoInicialSeg === 'number') {
      setTiempoInicial(estado.tiempoInicialSeg);
    }
    if (typeof estado.tiempoRestanteSeg === 'number') {
      setTiempoRestante(estado.tiempoRestanteSeg);
    }
    if (typeof estado.errores === 'number') {
      setErroresJuego(estado.errores);
    }
    if (typeof estado.maxErrores === 'number') {
      setMaxErroresJuego(estado.maxErrores);
    }

    const activo = Boolean(estado.preArmado);
    if (activo) {
      if (timeoutResultadoRef.current) {
        clearTimeout(timeoutResultadoRef.current);
        timeoutResultadoRef.current = null;
      }
      mostrandoResultadoRef.current = false;
      setResultadoJuego(null);
      if (!cambioDetectadoRef.current) {
        cambioDetectadoRef.current = true;
        setCambioDetectado(true);
        reemplazarImagenInfo(null);
      }
    } else if (cambioDetectadoRef.current) {
      if (estado.resultado) {
        if (!mostrandoResultadoRef.current) {
          mostrarResultadoTemporal(estado.resultado, estado.motivoFin);
        }
      } else if (!mostrandoResultadoRef.current) {
        volverAPreArmado();
      }
    }
  }, [mostrarResultadoTemporal, reemplazarImagenInfo, volverAPreArmado]);

  const consultarEstado = useCallback(async () => {
    if (peticionEstadoEnCursoRef.current) {
      return;
    }

    peticionEstadoEnCursoRef.current = true;

    try {
      setCargandoEstado(true);
      const resultadoEstado = await consultarEstadoServidor();

      if (resultadoEstado.noEncontrado) {
        setErrorEstado('Ruta /estado no encontrada (404)');
        return;
      }

      procesarEstado(resultadoEstado.estado);
    } catch (err) {
      setErrorEstado(err.message);
    } finally {
      setCargandoEstado(false);
      peticionEstadoEnCursoRef.current = false;
    }
  }, [procesarEstado]);

  const alternarSimulacion = () => {
    setModoSimulacion((prev) => {
      const siguiente = !prev;
      if (siguiente) {
        cambioDetectadoRef.current = true;
        setCambioDetectado(true);
        reemplazarImagenInfo(null);
      } else {
        cambioDetectadoRef.current = false;
        setCambioDetectado(false);
        cargarImagenBD();
      }
      return siguiente;
    });
  };

  useEffect(() => {
    const timeoutImagen = setTimeout(() => {
      cargarImagenBD();
    }, 0);

    return () => {
      clearTimeout(timeoutImagen);
      if (timeoutCambioRef.current) {
        clearTimeout(timeoutCambioRef.current);
      }
      if (timeoutPenalizacionRef.current) {
        clearTimeout(timeoutPenalizacionRef.current);
      }
      if (timeoutResultadoRef.current) {
        clearTimeout(timeoutResultadoRef.current);
      }
      if (blobUrlActualRef.current) {
        URL.revokeObjectURL(blobUrlActualRef.current);
        blobUrlActualRef.current = null;
      }
    };
  }, [cargarImagenBD]);

  useEffect(() => {
    if (modoSimulacion || !pollingActivo) {
      return undefined;
    }

    const socket = crearSocketEstado();

    socket.on('connect', () => {
      setSocketConectado(true);
      setErrorEstado(null);
    });

    socket.on('disconnect', () => {
      setSocketConectado(false);
    });

    socket.on('connect_error', (err) => {
      setSocketConectado(false);
      setErrorEstado(`Socket.IO: ${err.message}`);
    });

    socket.on('estado_actualizado', (rawData) => {
      const estado = leerEstadoPreArmado(rawData);
      procesarEstado(estado);
    });

    socket.on('tiempo_actualizado', (snapshot) => {
      if (typeof snapshot?.tiempoRestanteSeg === 'number') {
        setTiempoRestante(snapshot.tiempoRestanteSeg);
      }
      if (typeof snapshot?.tiempoInicialSeg === 'number') {
        setTiempoInicial(snapshot.tiempoInicialSeg);
      }
      if (typeof snapshot?.errores === 'number') {
        setErroresJuego(snapshot.errores);
      }
      if (typeof snapshot?.maxErrores === 'number') {
        setMaxErroresJuego(snapshot.maxErrores);
      }
    });

    socket.on('penalizacion_aplicada', (penalizacion) => {
      if (typeof penalizacion?.tiempoRestanteSeg === 'number') {
        setTiempoRestante(penalizacion.tiempoRestanteSeg);
      }
      if (typeof penalizacion?.errores === 'number') {
        setErroresJuego(penalizacion.errores);
      }
      setPenalizacionBanner({
        posicion: penalizacion?.posicion ?? '?',
        descuentoSeg: penalizacion?.descuentoSeg ?? 0,
      });
      if (timeoutPenalizacionRef.current) {
        clearTimeout(timeoutPenalizacionRef.current);
      }
      timeoutPenalizacionRef.current = setTimeout(() => {
        setPenalizacionBanner(null);
      }, 3500);
    });

    socket.on('resultado_juego', (resultado) => {
      if (!cambioDetectadoRef.current) {
        return;
      }
      if (typeof resultado?.tiempoRestanteSeg === 'number') {
        setTiempoRestante(resultado.tiempoRestanteSeg);
      }
      if (typeof resultado?.errores === 'number') {
        setErroresJuego(resultado.errores);
      }
      mostrarResultadoTemporal(resultado?.resultado, resultado?.motivo);
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('connect_error');
      socket.off('estado_actualizado');
      socket.off('tiempo_actualizado');
      socket.off('penalizacion_aplicada');
      socket.off('resultado_juego');
      socket.disconnect();
      setSocketConectado(false);
    };
  }, [modoSimulacion, pollingActivo, procesarEstado, mostrarResultadoTemporal]);

  const limpiarHistorial = () => {
    setHistorialCambios([]);
    setTotalCambios(0);
    setUltimoCambio(null);
    setCambioReciente(false);
  };

  const srcImagenFinal = imagenInfo
    ? (imagenInfo.esBase64 || imagenInfo.esBlob
      ? imagenInfo.src
      : `${imagenInfo.src}${imagenInfo.src.includes('?') ? '&' : '?'}t=${versionImagen}`)
    : null;

  if (cambioDetectado) {
    return (
      <>
        <Cronometro
          tiempoServidor={tiempoRestante}
          tiempoInicial={tiempoInicial}
          errores={erroresJuego}
          maxErrores={maxErroresJuego}
          penalizacion={penalizacionBanner}
          resultadoJuego={resultadoJuego}
          modoSimulacion={modoSimulacion}
        />
        {resultadoJuego && !modoSimulacion && (
          <div className="acciones">
            <button type="button" className="btn" onClick={volverAPreArmado}>
              Volver al pre-armado
            </button>
          </div>
        )}
        {modoSimulacion && (
          <div className="acciones">
            <button
              type="button"
              className="btn btn-secundario"
              onClick={alternarSimulacion}
            >
              Detener simulación (volver a imagen)
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <header className="hud-header">
        <span className="hud-kicker">PROTOBOMB · GUÍA DE ARMADO</span>
        <h1>Conecta los cables de tu Protoboard</h1>
        <p className="servidor-url">Conectado a: {BASE_URL}</p>
      </header>

      <div className="caja">
        <h2>🖼️ Esquema de conexión</h2>

        <div className="estado-badge estado-espera">
          {estadoServidor !== null
            ? `⚪ Esperando inicio de partida (estado = ${estadoServidor})`
            : '⚪ Esperando inicio de partida'}
        </div>

        {imagenInfo && (imagenInfo.id || imagenInfo.info) && (
          <p className="imagen-meta">
            {imagenInfo.id ? `Registro BD #${imagenInfo.id}` : 'Registro BD'}
            {imagenInfo.info ? ` — ${imagenInfo.info}` : ''}
          </p>
        )}

        {cargandoImagen && (
          <p className="mensaje-info">Solicitando imagen al servidor ({BASE_URL})...</p>
        )}
        {errorImagenPeticion && (
          <p className="mensaje-error">⚠️ Error al pedir imagen: {errorImagenPeticion}</p>
        )}

        <VisorImagenBD
          cargandoImagen={cargandoImagen}
          imagenInfo={imagenInfo}
          srcImagenFinal={srcImagenFinal}
          errorImagen={errorImagen}
          onErrorImagen={() => setErrorImagen(true)}
        />

        <div className="acciones">
          <button
            type="button"
            className="btn btn-imagen"
            onClick={cargarImagenBD}
            disabled={cargandoImagen}
          >
            {cargandoImagen ? 'Cargando imagen...' : '🖼️ Recargar imagen BD'}
          </button>

          <button
            type="button"
            className="btn"
            onClick={consultarEstado}
            disabled={cargandoEstado || modoSimulacion}
          >
            {cargandoEstado ? 'Consultando...' : '🔄 Consultar /estado ahora'}
          </button>

          <button
            type="button"
            className="btn btn-secundario"
            onClick={alternarSimulacion}
          >
            ⏱️ Simular cambio (ver cronómetro)
          </button>
        </div>
      </div>

      <MonitorEstado
        estadoActual={estadoServidor}
        estadoAnterior={estadoAnterior}
        pollingActivo={pollingActivo}
        socketConectado={socketConectado && !modoSimulacion && pollingActivo}
        modoSimulacion={modoSimulacion}
        modoDirectoBD={false}
        intervaloMs={intervaloMs}
        onCambiarIntervalo={setIntervaloMs}
        onAlternarPolling={() => setPollingActivo((prev) => !prev)}
        onConsultarAhora={consultarEstado}
        onLimpiarHistorial={limpiarHistorial}
        cargando={cargandoEstado}
        totalPeticiones={totalPeticiones}
        totalCambios={totalCambios}
        ultimaConsulta={ultimaConsulta}
        ultimoCambio={ultimoCambio}
        cambioReciente={cambioReciente}
        historialCambios={historialCambios}
        infoServidor={infoServidor}
        actualizadoEnServidor={actualizadoEnServidor}
        error={errorEstado}
      />
    </>
  );
}
