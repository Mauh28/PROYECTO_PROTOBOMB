const Connection = require('./mySQLConnection');

const pool = Connection.getSharedPool();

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
	const reglas = parsearReglas(entrada);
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

const reglasModel = {};

reglasModel.validarEstructuraReglas = validarEstructuraReglas;

reglasModel.guardarReglas = (reglasEntrada, callback) => {
	const reglasValidas = validarEstructuraReglas(reglasEntrada);
	if (!reglasValidas) {
		const err = new Error('Estructura de reglas invalida');
		err.code = 'REGLAS_INVALIDAS';
		return callback(err, null);
	}

	const query = `
		INSERT INTO reglas_manual (id, version, reglas_json)
		VALUES (1, ?, ?)
		ON DUPLICATE KEY UPDATE
			version = VALUES(version),
			reglas_json = VALUES(reglas_json)
	`;

	pool.query(query, [reglasValidas.version, JSON.stringify(reglasValidas)], (err, result) => {
		if (err) {
			return callback(err, null);
		}
		return callback(null, { version: reglasValidas.version, result });
	});
};

reglasModel.obtenerReglas = (callback) => {
	const query = 'SELECT id, version, reglas_json, actualizado_en FROM reglas_manual WHERE id = 1 LIMIT 1';
	pool.query(query, (err, rows) => {
		if (err) {
			return callback(err, null);
		}
		if (!rows || rows.length === 0) {
			return callback(null, null);
		}

		const fila = rows[0];
		const reglasJson = parsearReglas(fila.reglas_json);
		if (!reglasJson) {
			return callback(new Error('JSON de reglas corrupto en BD'), null);
		}

		return callback(null, {
			id: fila.id,
			version: fila.version,
			reglas: reglasJson,
			actualizadoEn: fila.actualizado_en
		});
	});
};

reglasModel.guardarReglasAsync = (reglasEntrada) => {
	return new Promise((resolve, reject) => {
		reglasModel.guardarReglas(reglasEntrada, (err, data) => {
			if (err) {
				return reject(err);
			}
			return resolve(data);
		});
	});
};

reglasModel.obtenerReglasAsync = () => {
	return new Promise((resolve, reject) => {
		reglasModel.obtenerReglas((err, data) => {
			if (err) {
				return reject(err);
			}
			return resolve(data);
		});
	});
};

module.exports = reglasModel;
