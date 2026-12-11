const { getPromisePool } = require('../config/db');

function parsearReglas(raw) {
	if (!raw) {
		return null;
	}
	if (typeof raw === 'object' && !Buffer.isBuffer(raw)) {
		return raw;
	}
	try {
		const texto = Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw);
		return JSON.parse(texto);
	} catch {
		return null;
	}
}

function validarEstructuraReglas(entrada) {
	const objeto = parsearReglas(entrada);
	if (!objeto || typeof objeto !== 'object' || Array.isArray(objeto)) {
		return null;
	}

	const candidato = objeto.reglas ?? objeto.reglas_json ?? objeto;
	const reglas = parsearReglas(candidato);
	if (!reglas || typeof reglas !== 'object' || Array.isArray(reglas)) {
		return null;
	}

	const version = Number(reglas.version);
	if (!Number.isInteger(version) || version < 1) {
		return null;
	}

	if (!Array.isArray(reglas.colores_validos) || reglas.colores_validos.length !== 5) {
		return null;
	}

	if (!reglas.raiz || typeof reglas.raiz !== 'object' || Array.isArray(reglas.raiz)) {
		return null;
	}

	return {
		...reglas,
		version
	};
}

/**
 * Borra el contenido previo de reglas_manual e inserta las nuevas reglas en una transaccion.
 */
async function guardarReglas(reglasEntrada) {
	const reglasValidas = validarEstructuraReglas(reglasEntrada);
	if (!reglasValidas) {
		const err = new Error('Estructura de reglas invalida');
		err.code = 'REGLAS_INVALIDAS';
		throw err;
	}

	const db = getPromisePool();
	const conn = await db.getConnection();
	try {
		await conn.beginTransaction();
		await conn.query('DELETE FROM reglas_manual');
		const [result] = await conn.query(
			'INSERT INTO reglas_manual (id, version, reglas_json) VALUES (?, ?, ?)',
			[1, reglasValidas.version, JSON.stringify(reglasValidas)]
		);
		await conn.commit();
		return { version: reglasValidas.version, result };
	} catch (err) {
		await conn.rollback().catch(() => {});
		throw err;
	} finally {
		conn.release();
	}
}

async function obtenerReglas() {
	const db = getPromisePool();
	const [rows] = await db.query(
		'SELECT id, version, reglas_json, actualizado_en FROM reglas_manual ORDER BY id DESC LIMIT 1'
	);
	if (!rows || rows.length === 0) {
		return null;
	}

	const fila = rows[0];
	const reglasJson = parsearReglas(fila.reglas_json);
	if (!reglasJson) {
		throw new Error('JSON de reglas corrupto en BD');
	}

	return {
		id: fila.id,
		version: fila.version,
		reglas: reglasJson,
		actualizadoEn: fila.actualizado_en
	};
}

module.exports = {
	validarEstructuraReglas,
	guardarReglas,
	obtenerReglas
};
