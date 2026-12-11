import { io } from 'socket.io-client';

export const BASE_URL = import.meta.env?.VITE_SERVER_URL || 'http://172.16.184.225:3010';
const METRICS_URL = `${BASE_URL}/metrics`;
const IMAGEN1_URL = `${BASE_URL}/imagen1`;

export function crearSocketEstado() {
  return io(BASE_URL, {
    transports: ['websocket', 'polling'],
    auth: {
      modulo: 'hud',
      cliente: 'MOD-F-PreArmado',
    },
    query: {
      cliente: 'MOD-F-PreArmado',
    },
  });
}

export function leerEstadoPreArmado(rawData) {
  const registro = Array.isArray(rawData)
    ? (rawData[rawData.length - 1] ?? {})
    : (rawData ?? {});

  const estadoValor =
    registro.estado !== undefined &&
      registro.estado !== null &&
      registro.estado !== '' &&
      !Number.isNaN(Number(registro.estado))
      ? Number(registro.estado)
      : null;

  const preArmado = Boolean(
    (estadoValor !== null && estadoValor >= 1) ||
    registro.juegoIniciado === true ||
    registro.pre_armado === true ||
    registro.pre_armado === 1 ||
    registro.pre_armado === '1' ||
    registro.activo === true ||
    registro.activo === 1 ||
    registro.estado === 'pre_armado' ||
    registro.comando === '/prearmado'
  );

  return {
    preArmado,
    resultado: registro.resultado ?? null,
    motivoFin: registro.motivoFin ?? null,
    tiempoInicialSeg:
      typeof registro.tiempoInicialSeg === 'number' ? registro.tiempoInicialSeg : 300,
    tiempoRestanteSeg:
      typeof registro.tiempoRestanteSeg === 'number' ? registro.tiempoRestanteSeg : null,
    errores: typeof registro.errores === 'number' ? registro.errores : 0,
    ordenColores: Array.isArray(registro.ordenColores) ? registro.ordenColores : null,
  };
}

function obtenerUltimaImagenDeMetricas(listaMetricas) {
  if (!Array.isArray(listaMetricas) || listaMetricas.length === 0) {
    return null;
  }

  for (let i = listaMetricas.length - 1; i >= 0; i -= 1) {
    const item = listaMetricas[i];
    const hasImg1 = Boolean(item?.imagen1 && (!item.imagen1.data || item.imagen1.data.length > 0));
    if (hasImg1) {
      const id = item.ID ?? (i + 1);
      return {
        id,
        url: `${BASE_URL}/metrics/${id}/image1`,
        info: item.info ?? null,
      };
    }
  }

  return null;
}

async function descargarImagenComoBlob(url) {
  const urlConCacheBuster = `${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`;
  const res = await fetch(urlConCacheBuster, { cache: 'no-store' });

  if (res.status === 404) {
    return { encontrada: false };
  }

  if (!res.ok) {
    let detalle = '';
    try {
      const dataError = await res.json();
      detalle = dataError?.error || dataError?.msg || '';
    } catch {
      detalle = '';
    }
    const sufijo = detalle ? ` - ${detalle}` : '';
    throw new Error(`Error al pedir imagen (${url}): HTTP ${res.status}${sufijo}`);
  }

  const blob = await res.blob();
  if (blob.size === 0) {
    return { encontrada: false };
  }

  return {
    encontrada: true,
    blobUrl: URL.createObjectURL(blob),
    urlOriginal: urlConCacheBuster,
  };
}

export async function consultarUltimaImagenBD() {
  const descargaDirecta = await descargarImagenComoBlob(IMAGEN1_URL);
  if (descargaDirecta.encontrada) {
    return {
      id: 'latest',
      url: descargaDirecta.blobUrl,
      urlOriginal: descargaDirecta.urlOriginal,
      esBlob: true,
      info: 'Última imagen (/imagen1)',
    };
  }

  const resMetrics = await fetch(METRICS_URL, { cache: 'no-store' });
  if (!resMetrics.ok) {
    throw new Error(`Error al consultar ${METRICS_URL}: estado ${resMetrics.status}`);
  }
  const dataMetrics = await resMetrics.json();
  const ultima = obtenerUltimaImagenDeMetricas(dataMetrics);
  if (!ultima) {
    return null;
  }

  const descargaMetrica = await descargarImagenComoBlob(ultima.url);
  if (!descargaMetrica.encontrada) {
    return null;
  }

  return {
    id: ultima.id,
    url: descargaMetrica.blobUrl,
    urlOriginal: descargaMetrica.urlOriginal,
    esBlob: true,
    info: ultima.info,
  };
}
