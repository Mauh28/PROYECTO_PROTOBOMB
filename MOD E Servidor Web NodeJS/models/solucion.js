const Connection = require('./mySQLConnection');

const pool = Connection.getSharedPool();

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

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

const solucionModel = {};

solucionModel.decodificarPngBase64 = decodificarPngBase64;

solucionModel.crearSolucion = ({ imagenBuffer, valorNumerico }, callback) => {
	const query = 'INSERT INTO solucion (imagen, valor_numerico) VALUES (?, ?)';
	pool.query(query, [imagenBuffer, valorNumerico], (err, result) => {
		if (err) {
			return callback(err, null);
		}
		callback(null, result);
	});
};

solucionModel.obtenerSolucionPorId = (id, callback) => {
	const query = 'SELECT id, valor_numerico FROM solucion WHERE id = ? LIMIT 1';
	pool.query(query, [id], (err, rows) => {
		if (err) {
			return callback(err, null);
		}
		callback(null, rows && rows.length > 0 ? rows[0] : null);
	});
};

solucionModel.obtenerUltimaSolucion = (callback) => {
	const query = 'SELECT id, valor_numerico FROM solucion ORDER BY id DESC LIMIT 1';
	pool.query(query, (err, rows) => {
		if (err) {
			return callback(err, null);
		}
		callback(null, rows && rows.length > 0 ? rows[0] : null);
	});
};

/**
 * Consulta la solucion para una partida especifica o la ultima registrada si no hay ID.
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

