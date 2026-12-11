import { useState, useEffect, useCallback, useRef } from 'react';
import Cronometro from './Cronometro.jsx';
import VisorImagenBD from './VisorImagenBD.jsx';
import {
  consultarUltimaImagenBD,
  crearSocketEstado,
  leerEstadoPreArmado,
} from '../services/servidorApi.js';

export default function PanelPreArmado() {
  const [cambioDetectado, setCambioDetectado] = useState(false);

  const [imagenInfo, setImagenInfo] = useState(null);
  const [cargandoImagen, setCargandoImagen] = useState(false);
  const [errorImagen, setErrorImagen] = useState(false);
  const [errorImagenPeticion, setErrorImagenPeticion] = useState(null);

  const [tiempoRestante, setTiempoRestante] = useState(null);
  const [tiempoInicial, setTiempoInicial] = useState(300);
  const [erroresJuego, setErroresJuego] = useState(0);
  const [penalizacionBanner, setPenalizacionBanner] = useState(null);
  const [resultadoJuego, setResultadoJuego] = useState(null);
  const [ordenColores, setOrdenColores] = useState(null);

  const cambioDetectadoRef = useRef(false);
  const peticionImagenEnCursoRef = useRef(false);
  const timeoutPenalizacionRef = useRef(null);
  const timeoutResultadoRef = useRef(null);
  const mostrandoResultadoRef = useRef(false);
  const blobUrlActualRef = useRef(null);

  const reemplazarImagenInfo = useCallback((nuevaInfo) => {
    if (blobUrlActualRef.current && blobUrlActualRef.current !== nuevaInfo?.src) {
      URL.revokeObjectURL(blobUrlActualRef.current);
    }
    blobUrlActualRef.current = nuevaInfo?.src ?? null;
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
      });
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
    if (typeof estado.tiempoInicialSeg === 'number') {
      setTiempoInicial(estado.tiempoInicialSeg);
    }
    if (typeof estado.tiempoRestanteSeg === 'number') {
      setTiempoRestante(estado.tiempoRestanteSeg);
    }
    if (typeof estado.errores === 'number') {
      setErroresJuego(estado.errores);
    }
    if (Array.isArray(estado.ordenColores) && estado.ordenColores.length === 5) {
      setOrdenColores(estado.ordenColores);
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

  useEffect(() => {
    const timeoutImagen = setTimeout(() => {
      cargarImagenBD();
    }, 0);

    return () => {
      clearTimeout(timeoutImagen);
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
    const socket = crearSocketEstado();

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
      socket.off('estado_actualizado');
      socket.off('tiempo_actualizado');
      socket.off('penalizacion_aplicada');
      socket.off('resultado_juego');
      socket.disconnect();
    };
  }, [procesarEstado, mostrarResultadoTemporal]);

  if (cambioDetectado) {
    return (
      <>
        <Cronometro
          tiempoServidor={tiempoRestante}
          tiempoInicial={tiempoInicial}
          errores={erroresJuego}
          penalizacion={penalizacionBanner}
          resultadoJuego={resultadoJuego}
        />
        {resultadoJuego && (
          <div className="acciones">
            <button type="button" className="btn" onClick={volverAPreArmado}>
              Volver al pre-armado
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
      </header>

      <div className="caja">
        <div className="estado-badge estado-espera">
          Esperando inicio de partida
        </div>

        {errorImagenPeticion && (
          <p className="mensaje-error">⚠️ Error al pedir imagen: {errorImagenPeticion}</p>
        )}

        <VisorImagenBD
          cargandoImagen={cargandoImagen}
          imagenInfo={imagenInfo}
          errorImagen={errorImagen}
          onErrorImagen={() => setErrorImagen(true)}
          ordenColores={ordenColores}
        />
      </div>
    </>
  );
}
