export const COLOR_MAP = {
  rojo:     { name: 'ROJO',     hex: '#dc2626', border: '#991b1b' },
  naranja:  { name: 'NARANJA',  hex: '#f97316', border: '#c2410c' },
  amarillo: { name: 'AMARILLO', hex: '#eab308', border: '#a16207' },
  verde:    { name: 'VERDE',    hex: '#16a34a', border: '#166534' },
  azul:     { name: 'AZUL',     hex: '#2563eb', border: '#1e40af' },
};

export const CABLE_COLORS = Object.values(COLOR_MAP);

export const POSITIONS = [
  { num: '1.º', title: 'Primero (izquierda)', detail: 'Cable en la posición 1' },
  { num: '2.º', title: 'Segundo',             detail: 'Cable en la posición 2' },
  { num: '3.º', title: 'Centro',              detail: 'Cable en la posición 3' },
  { num: '4.º', title: 'Cuarto',              detail: 'Cable en la posición 4' },
  { num: '5.º', title: 'Último (derecha)',    detail: 'Cable en la posición 5' },
];

export function extraerReglas(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const candidato = payload.reglas ?? payload;
  if (candidato && typeof candidato === 'object' && candidato.raiz) {
    return candidato;
  }
  return null;
}

export function formatearCondicion(cond) {
  if (!cond || typeof cond !== 'object') return 'Condición desconocida';
  switch (cond.op) {
    case 'y':
      return (cond.items || []).map(formatearCondicion).join(' Y ');
    case 'o':
      return (cond.items || []).map((item) => `(${formatearCondicion(item)})`).join(' O ');
    case 'no':
      return `NO se cumple que (${formatearCondicion(cond.item)})`;
    case 'antes_que':
      return `el cable ${cond.a} está antes que el ${cond.b}`;
    case 'posicion_par':
      return `el cable ${cond.color} está en posición par (2 o 4)`;
    case 'posicion_impar':
      return `el cable ${cond.color} está en posición impar (1, 3 o 5)`;
    case 'adyacentes':
      return `${cond.a} y ${cond.b} están juntos`;
    case 'en_extremo':
      return `el cable ${cond.color} está en un extremo (1 o 5)`;
    case 'separados_por_al_menos':
      return `entre ${cond.a} y ${cond.b} hay al menos ${cond.cables_en_medio} cables`;
    case 'color_en':
      return `el cable en posición ${cond.posicion} es ${cond.color}`;
    default:
      return JSON.stringify(cond);
  }
}

export function formatearAccion(accion) {
  if (!accion || typeof accion !== 'object') return 'Acción desconocida';
  if (accion.objetivo === 'color') {
    return `CORTAR el cable ${String(accion.valor).toUpperCase()}`;
  }
  if (accion.objetivo === 'posicion') {
    return `CORTAR la posición ${accion.valor}`;
  }
  if (accion.objetivo === 'vecino_izquierda') {
    return `CORTAR el cable a la izquierda de ${String(accion.color).toUpperCase()} (si está en extremo, posición ${accion.si_extremo})`;
  }
  if (accion.objetivo === 'vecino_derecha') {
    return `CORTAR el cable a la derecha de ${String(accion.color).toUpperCase()} (si está en extremo, posición ${accion.si_extremo})`;
  }
  return JSON.stringify(accion);
}
