const { getPromisePool } = require('../config/db');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const COLORES_VALIDOS = ['rojo', 'naranja', 'amarillo', 'verde', 'azul'];

function decodificarPngBase64(base64Crudo) {
	if (typeof base64Crudo !== 'string' || base64Crudo.trim().length === 0) {
		return null;
	}

	let limpio = base64Crudo.trim();
	if (limpio.startsWith('data:image/png;base64,')) {
		limpio = limpio.slice('data:image/png;base64,'.length);
	}

	limpio = limpio.replace(/[\r\n]/g, '');
	if (
		limpio.length === 0 ||
		limpio.length % 4 !== 0 ||
		!/^[A-Za-z0-9+/]+={0,2}$/.test(limpio)
	) {
		return null;
	}

	const buffer = Buffer.from(limpio, 'base64');
	if (buffer.length < 33 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
		return null;
	}
	if (buffer.subarray(12, 16).toString('ascii') !== 'IHDR') {
		return null;
	}

	return buffer;
}

function validarOrdenColores(orden) {
	if (!Array.isArray(orden) || orden.length !== COLORES_VALIDOS.length) {
		return null;
	}

	const normalizados = [];
	for (const color of orden) {
		if (typeof color !== 'string') {
			return null;
		}
		const limpio = color.trim().toLowerCase();
		if (!COLORES_VALIDOS.includes(limpio)) {
			return null;
		}
		normalizados.push(limpio);
	}

	if (new Set(normalizados).size !== COLORES_VALIDOS.length) {
		return null;
	}

	return normalizados;
}

function parsearOrdenColores(raw) {
	if (!raw) {
		return null;
	}
	if (Array.isArray(raw)) {
		return validarOrdenColores(raw);
	}
	try {
		const texto = Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw);
		return validarOrdenColores(JSON.parse(texto));
	} catch {
		return null;
	}
}

function validarArmadoPayload(payload = {}) {
	const {
		imagen_png_base64,
		posicion_solucion,
		orden_colores,
		reglas_version
	} = payload || {};

	const imagenBuffer = decodificarPngBase64(imagen_png_base64);
	if (!imagenBuffer) {
		return { ok: false, status: 400, error: 'imagen_invalida' };
	}

	const posNum = Number(posicion_solucion);
	if (!Number.isInteger(posNum) || posNum < 1 || posNum > 5) {
		return { ok: false, status: 400, error: 'posicion_invalida' };
	}

	let ordenColores = null;
	if (orden_colores !== undefined && orden_colores !== null) {
		ordenColores = validarOrdenColores(orden_colores);
		if (!ordenColores) {
			return { ok: false, status: 400, error: 'orden_colores_invalido' };
		}
	}

	let reglasVersion = null;
	if (reglas_version !== undefined && reglas_version !== null) {
		const versionNum = Number(reglas_version);
		if (!Number.isInteger(versionNum) || versionNum < 1) {
			return { ok: false, status: 400, error: 'reglas_version_invalida' };
		}
		reglasVersion = versionNum;
	}

	return {
		ok: true,
		datos: {
			imagenBuffer,
			valorNumerico: posNum,
			ordenColores,
			reglasVersion
		}
	};
}

function detectImageContentType(buf) {
	if (!buf || buf.length < 4) {
		return null;
	}
	if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
		return 'image/png';
	}
	if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
		return 'image/jpeg';
	}
	if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) {
		return 'image/gif';
	}
	if (
		buf.length >= 12 &&
		buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
		buf.subarray(8, 12).toString('ascii') === 'WEBP'
	) {
		return 'image/webp';
	}
	return null;
}

function decodeImageBuffer(raw) {
	if (!raw) {
		return null;
	}

	const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw), 'utf8');
	if (buf.length === 0) {
		return null;
	}
	if (detectImageContentType(buf)) {
		return buf;
	}

	const text = buf.toString('utf8').trim();
	const cleanB64 = text.includes('base64,') ? text.split('base64,').pop().trim() : text;
	const compactB64 = cleanB64.replace(/\s+/g, '');
	if (/^[A-Za-z0-9+/=]+$/.test(compactB64) && compactB64.length > 16) {
		const decoded = Buffer.from(compactB64, 'base64');
		if (detectImageContentType(decoded)) {
			return decoded;
		}
	}

	return null;
}

async function crearSolucion({ imagenBuffer, valorNumerico, ordenColores = null, reglasVersion = null }) {
	const db = getPromisePool();
	const [existingRows] = await db.query("SELECT id FROM solucion WHERE estado = 'lista' ORDER BY id ASC LIMIT 1");
	if (existingRows && existingRows.length > 0) {
		const conflictErr = new Error('Ya existe un armado listo pendiente de jugarse');
		conflictErr.code = 'ARMADO_EXISTENTE';
		conflictErr.partidaId = existingRows[0].id;
		throw conflictErr;
	}

	const ordenJson = ordenColores ? JSON.stringify(ordenColores) : null;
	const versionVal = reglasVersion !== undefined && reglasVersion !== null ? Number(reglasVersion) : null;
	const [result] = await db.query(
		"INSERT INTO solucion (imagen, valor_numerico, orden_colores, estado, reglas_version) VALUES (?, ?, ?, 'lista', ?)",
		[imagenBuffer, valorNumerico, ordenJson, versionVal]
	);
	return result;
}

async function obtenerArmadoListo() {
	const db = getPromisePool();
	// No seleccionar valor_numerico para evitar exponer la solucion en consultas de espera
	const [rows] = await db.query(`
		SELECT id, orden_colores, estado, reglas_version, creado_en
		FROM solucion
		WHERE estado = 'lista'
		ORDER BY id ASC
		LIMIT 1
	`);
	if (!rows || rows.length === 0) {
		return null;
	}
	const fila = rows[0];
	return {
		id: fila.id,
		orden_colores: parsearOrdenColores(fila.orden_colores),
		estado: fila.estado,
		reglas_version: fila.reglas_version ?? null,
		creado_en: fila.creado_en ?? null
	};
}

async function obtenerImagenParaEspera(id) {
	const db = getPromisePool();
	const [rows] = await db.query('SELECT id, imagen, estado FROM solucion WHERE id = ? LIMIT 1', [id]);
	if (!rows || rows.length === 0 || rows[0].estado !== 'lista') {
		return null;
	}
	return { id: rows[0].id, imagen: rows[0].imagen };
}

async function actualizarEstadoPartida(id, estado, extras = {}) {
	if (id === undefined || id === null) {
		return null;
	}
	const db = getPromisePool();
	const motivoFin = extras.motivoFin !== undefined ? extras.motivoFin : null;
	const venceEnMs = extras.venceEnMs !== undefined ? extras.venceEnMs : null;

	const [result] = await db.query(
		`UPDATE solucion
		 SET estado = ?,
		     motivo_fin = COALESCE(?, motivo_fin),
		     vence_en_ms = COALESCE(?, vence_en_ms)
		 WHERE id = ?`,
		[estado, motivoFin, venceEnMs, id]
	);
	return result;
}

async function cancelarPartidasActivas() {
	const db = getPromisePool();
	const [result] = await db.query(`
		UPDATE solucion
		SET estado = 'cancelada',
		    motivo_fin = COALESCE(motivo_fin, 'cancelada')
		WHERE estado = 'activa'
	`);
	return result;
}

async function obtenerSolucionPorId(id) {
	const db = getPromisePool();
	const [rows] = await db.query(
		'SELECT id, valor_numerico, orden_colores, estado FROM solucion WHERE id = ? LIMIT 1',
		[id]
	);
	return rows && rows.length > 0 ? rows[0] : null;
}

async function obtenerUltimaSolucion() {
	const db = getPromisePool();
	const [activas] = await db.query(
		"SELECT id, valor_numerico, orden_colores, estado FROM solucion WHERE estado = 'activa' ORDER BY id DESC LIMIT 1"
	);
	if (activas && activas.length > 0) {
		return activas[0];
	}

	const [listas] = await db.query(
		"SELECT id, valor_numerico, orden_colores, estado FROM solucion WHERE estado = 'lista' ORDER BY id ASC LIMIT 1"
	);
	if (listas && listas.length > 0) {
		return listas[0];
	}

	const [fallback] = await db.query(
		'SELECT id, valor_numerico, orden_colores, estado FROM solucion ORDER BY id DESC LIMIT 1'
	);
	return fallback && fallback.length > 0 ? fallback[0] : null;
}

async function obtenerSolucionParaPartida(partidaId) {
	if (partidaId !== undefined && partidaId !== null) {
		return obtenerSolucionPorId(partidaId);
	}
	return obtenerUltimaSolucion();
}

// Compatibilidad temporal con MOD F (/metrics, /metrics/:id/image1, /imagen1)
async function listarResumenImagenes() {
	const db = getPromisePool();
	const [rows] = await db.query(`
		SELECT
			id AS ID,
			CASE WHEN imagen IS NOT NULL AND OCTET_LENGTH(imagen) > 0 THEN 1 ELSE 0 END AS has_img1
		FROM solucion
		ORDER BY id ASC
	`);
	return (rows || []).map((row) => ({
		ID: row.ID,
		result: null,
		info: null,
		imagen1: row.has_img1 ? { type: 'Buffer', data: [1] } : null,
		imagen2: null
	}));
}

async function obtenerImagenCompat(id) {
	const db = getPromisePool();
	const isLatest = String(id).toLowerCase() === 'latest';
	const [rows] = isLatest
		? await db.query(`
			SELECT id AS ID, imagen AS img
			FROM solucion
			WHERE imagen IS NOT NULL AND OCTET_LENGTH(imagen) > 0
			ORDER BY id DESC
			LIMIT 20
		`)
		: await db.query('SELECT id AS ID, imagen AS img FROM solucion WHERE id = ? LIMIT 1', [id]);

	for (const row of rows || []) {
		const imgBuffer = decodeImageBuffer(row.img);
		if (imgBuffer) {
			return imgBuffer;
		}
	}
	return null;
}

module.exports = {
	COLORES_VALIDOS,
	decodificarPngBase64,
	validarOrdenColores,
	parsearOrdenColores,
	validarArmadoPayload,
	detectImageContentType,
	crearSolucion,
	obtenerArmadoListo,
	obtenerImagenParaEspera,
	actualizarEstadoPartida,
	cancelarPartidasActivas,
	obtenerSolucionPorId,
	obtenerUltimaSolucion,
	obtenerSolucionParaPartida,
	listarResumenImagenes,
	obtenerImagenCompat
};
