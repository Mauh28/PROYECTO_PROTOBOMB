import { io } from 'socket.io-client';
import { extraerReglas } from '../utils/formatearReglas.js';

export const SERVER_URL = import.meta.env?.VITE_SERVER_URL || 'http://172.16.184.225:3010';
const REGLAS_URL = `${SERVER_URL}/api/reglas`;

export function crearSocketManual() {
  return io(SERVER_URL, {
    transports: ['websocket', 'polling'],
  });
}

export async function obtenerReglasHttpRespaldo() {
  const res = await fetch(REGLAS_URL, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = await res.json();
  const reglasValidas = extraerReglas(data);
  if (!reglasValidas) {
    throw new Error('Formato de reglas inválido');
  }
  return reglasValidas;
}
