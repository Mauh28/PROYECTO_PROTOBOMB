const Connection = require('./mySQLConnection');

const pool = Connection.getSharedPool();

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

const solucionModel = {};

solucionModel.COLORES_VALIDOS = COLORES_VALIDOS;
solucionModel.decodificarPngBase64 = decodificarPngBase64;
solucionModel.validarOrdenColores = validarOrdenColores;
solucionModel.parsearOrdenColores = parsearOrdenColores;

solucionModel.validarArmadoPayload = (payload = {}) => {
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
};

solucionModel.crearSolucion = ({ imagenBuffer, valorNumerico, ordenColores = null, reglasVersion = null }, callback) => {
	pool.query("SELECT id FROM solucion WHERE estado = 'lista' ORDER BY id ASC LIMIT 1", (checkErr, existingRows) => {
		if (checkErr) {
			return callback(checkErr, null);
		}
		if (existingRows && existingRows.length > 0) {
			const conflictErr = new Error('Ya existe un armado listo pendiente de jugarse');
			conflictErr.code = 'ARMADO_EXISTENTE';
			conflictErr.partidaId = existingRows[0].id;
			return callback(conflictErr, null);
		}

		const query = `
			INSERT INTO solucion (imagen, valor_numerico, orden_colores, estado, reglas_version)
			VALUES (?, ?, ?, 'lista', ?)
		`;
		const ordenJson = ordenColores ? JSON.stringify(ordenColores) : null;
		const versionVal = reglasVersion !== undefined && reglasVersion !== null ? Number(reglasVersion) : null;

		pool.query(query, [imagenBuffer, valorNumerico, ordenJson, versionVal], (err, result) => {
			if (err) {
				return callback(err, null);
			}
			return callback(null, result);
		});
	});
};

solucionModel.crearSolucionAsync = (datos) => {
	return new Promise((resolve, reject) => {
		solucionModel.crearSolucion(datos, (err, result) => {
			if (err) {
				return reject(err);
			}
			return resolve(result);
		});
	});
};

solucionModel.obtenerArmadoListo = (callback) => {
	// No seleccionar valor_numerico para evitar exponer la solucion en consultas de espera
	const query = `
		SELECT id, orden_colores, estado, reglas_version, creado_en
		FROM solucion
		WHERE estado = 'lista'
		ORDER BY id ASC
		LIMIT 1
	`;
	pool.query(query, (err, rows) => {
		if (err) {
			return callback(err, null);
		}
		if (!rows || rows.length === 0) {
			return callback(null, null);
		}
		const fila = rows[0];
		return callback(null, {
			id: fila.id,
			orden_colores: parsearOrdenColores(fila.orden_colores),
			estado: fila.estado,
			reglas_version: fila.reglas_version ?? null,
			creado_en: fila.creado_en ?? null
		});
	});
};

solucionModel.obtenerArmadoListoAsync = () => {
	return new Promise((resolve, reject) => {
		solucionModel.obtenerArmadoListo((err, data) => {
			if (err) {
				return reject(err);
			}
			return resolve(data);
		});
	});
};

solucionModel.obtenerImagenParaEspera = (id, callback) => {
	const query = 'SELECT id, imagen, estado FROM solucion WHERE id = ? LIMIT 1';
	pool.query(query, [id], (err, rows) => {
		if (err) {
			return callback(err, null);
		}
		if (!rows || rows.length === 0) {
			return callback(null, null);
		}
		const fila = rows[0];
		if (fila.estado !== 'lista') {
			return callback(null, null);
		}
		return callback(null, {
			id: fila.id,
			imagen: fila.imagen
		});
	});
};

solucionModel.actualizarEstadoPartida = (id, estado, extras = {}, callback) => {
	const ejecutar = new Promise((resolve, reject) => {
		if (id === undefined || id === null) {
			return resolve(null);
		}
		const motivoFin = extras.motivoFin !== undefined ? extras.motivoFin : null;
		const venceEnMs = extras.venceEnMs !== undefined ? extras.venceEnMs : null;

		const query = `
			UPDATE solucion
			SET estado = ?,
				motivo_fin = COALESCE(?, motivo_fin),
				vence_en_ms = COALESCE(?, vence_en_ms)
			WHERE id = ?
		`;
		pool.query(query, [estado, motivoFin, venceEnMs, id], (err, result) => {
			if (err) {
				return reject(err);
			}
			return resolve(result);
		});
	});

	if (typeof callback === 'function') {
		ejecutar.then((res) => callback(null, res)).catch((err) => callback(err, null));
		return undefined;
	}
	return ejecutar;
};

solucionModel.cancelarPartidasActivasAsync = () => {
	return new Promise((resolve, reject) => {
		const query = `
			UPDATE solucion
			SET estado = 'cancelada',
				motivo_fin = COALESCE(motivo_fin, 'cancelada')
			WHERE estado = 'activa'
		`;
		pool.query(query, (err, result) => {
			if (err) {
				return reject(err);
			}
			return resolve(result);
		});
	});
};

solucionModel.obtenerSolucionPorId = (id, callback) => {
	const query = 'SELECT id, valor_numerico, orden_colores, estado FROM solucion WHERE id = ? LIMIT 1';
	pool.query(query, [id], (err, rows) => {
		if (err) {
			return callback(err, null);
		}
		callback(null, rows && rows.length > 0 ? rows[0] : null);
	});
};

solucionModel.obtenerUltimaSolucion = (callback) => {
	const queryActiva = "SELECT id, valor_numerico, orden_colores, estado FROM solucion WHERE estado = 'activa' ORDER BY id DESC LIMIT 1";
	pool.query(queryActiva, (err, rows) => {
		if (err) {
			return callback(err, null);
		}
		if (rows && rows.length > 0) {
			return callback(null, rows[0]);
		}

		const queryLista = "SELECT id, valor_numerico, orden_colores, estado FROM solucion WHERE estado = 'lista' ORDER BY id ASC LIMIT 1";
		pool.query(queryLista, (errLista, listaRows) => {
			if (errLista) {
				return callback(errLista, null);
			}
			if (listaRows && listaRows.length > 0) {
				return callback(null, listaRows[0]);
			}

			const queryFallback = 'SELECT id, valor_numerico, orden_colores, estado FROM solucion ORDER BY id DESC LIMIT 1';
			pool.query(queryFallback, (errFallback, fallbackRows) => {
				if (errFallback) {
					return callback(errFallback, null);
				}
				return callback(null, fallbackRows && fallbackRows.length > 0 ? fallbackRows[0] : null);
			});
		});
	});
};

/**
 * Consulta la solucion para una partida especifica o la activa/ultima registrada si no hay ID.
 */
solucionModel.obtenerSolucionParaPartida = (partidaId) => {
	return new Promise((resolve, reject) => {
		const cb = (err, row) => {
			if (err) {
				return reject(err);
			}
			resolve(row);
		};

		if (partidaId !== undefined && partidaId !== null) {
			return solucionModel.obtenerSolucionPorId(partidaId, cb);
		}
		return solucionModel.obtenerUltimaSolucion(cb);
	});
};

module.exports = solucionModel;
