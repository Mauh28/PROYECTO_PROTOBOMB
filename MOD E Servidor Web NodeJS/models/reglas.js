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

const reglasModel = {};

reglasModel.validarEstructuraReglas = validarEstructuraReglas;

/**
 * Borra el contenido previo de reglas_manual e inserta el nuevo conjunto de reglas dentro de una transaccion.
 */
reglasModel.guardarReglas = (reglasEntrada, callback) => {
	const reglasValidas = validarEstructuraReglas(reglasEntrada);
	if (!reglasValidas) {
		const err = new Error('Estructura de reglas invalida');
		err.code = 'REGLAS_INVALIDAS';
		return callback(err, null);
	}

	pool.getConnection((connErr, conn) => {
		if (connErr) {
			return callback(connErr, null);
		}

		const finalizarConError = (err) => {
			conn.rollback(() => {
				conn.release();
				callback(err, null);
			});
		};

		conn.beginTransaction((txErr) => {
			if (txErr) {
				conn.release();
				return callback(txErr, null);
			}

			conn.query('DELETE FROM reglas_manual', (delErr) => {
				if (delErr) {
					return finalizarConError(delErr);
				}

				const insertQuery = 'INSERT INTO reglas_manual (id, version, reglas_json) VALUES (?, ?, ?)';
				conn.query(insertQuery, [1, reglasValidas.version, JSON.stringify(reglasValidas)], (insErr, result) => {
					if (insErr) {
						return finalizarConError(insErr);
					}

					conn.commit((commitErr) => {
						if (commitErr) {
							return finalizarConError(commitErr);
						}
						conn.release();
						return callback(null, { version: reglasValidas.version, result });
					});
				});
			});
		});
	});
};

reglasModel.obtenerReglas = (callback) => {
	const query = 'SELECT id, version, reglas_json, actualizado_en FROM reglas_manual ORDER BY id DESC LIMIT 1';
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
