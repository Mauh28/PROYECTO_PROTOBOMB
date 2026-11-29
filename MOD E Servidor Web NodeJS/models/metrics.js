const Connection = require('./mySQLConnection');

const connection = new Connection(
	process.env.DB_HOST || '127.0.0.1',
	process.env.DB_USER || 'root',
	process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : '1234',
	process.env.DB_NAME || 'tscu',
	process.env.DB_PORT || '3306'
);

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

function isValidImageBuffer(buf) {
	return Boolean(detectImageContentType(buf));
}

/**
 * Convierte el campo imagen1/imagen2 de MySQL (Buffer binario o string/Buffer Base64)
 * en un Buffer de imagen listo para enviarse por HTTP.
 */
function decodeImageBuffer(raw) {
	if (!raw) {
		return null;
	}

	const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw), 'utf8');
	if (buf.length === 0) {
		return null;
	}

	if (isValidImageBuffer(buf)) {
		return buf;
	}

	const text = buf.toString('utf8').trim();
	const cleanB64 = text.includes('base64,') ? text.split('base64,').pop().trim() : text;
	const compactB64 = cleanB64.replace(/\s+/g, '');
	if (/^[A-Za-z0-9+/=]+$/.test(compactB64) && compactB64.length > 16) {
		const decoded = Buffer.from(compactB64, 'base64');
		if (isValidImageBuffer(decoded)) {
			return decoded;
		}
	}

	return null;
}

function extraerPrimeraImagenValida(rows) {
	for (const row of rows || []) {
		const imgBuffer = decodeImageBuffer(row.img);
		if (imgBuffer) {
			return imgBuffer;
		}
		if (row.img) {
			const preview = (Buffer.isBuffer(row.img) ? row.img : Buffer.from(String(row.img)))
				.subarray(0, 16)
				.toString('hex');
			console.warn(
				`[metrics] BLOB en result (ID=${row.ID}) no coincide con PNG/JPEG/GIF/WEBP (hex=${preview})`
			);
		}
	}
	return null;
}

const metricsModel = {};

metricsModel.detectImageContentType = detectImageContentType;
metricsModel.decodeImageBuffer = decodeImageBuffer;

metricsModel.getAllResults = (callback) => {
	// No se selecciona valor_numerico para no exponer la solucion al cliente web
	const query = `
		SELECT
			id AS ID,
			CASE WHEN imagen IS NOT NULL AND OCTET_LENGTH(imagen) > 0 THEN 1 ELSE 0 END AS has_img1
		FROM solucion
		ORDER BY id ASC
	`;

	connection.pool.query(query, (err, rows) => {
		if (err) {
			return callback(err, null);
		}
		const formatted = (rows || []).map((row) => ({
			ID: row.ID,
			result: null,
			info: null,
			imagen1: row.has_img1 ? { type: 'Buffer', data: [1] } : null,
			imagen2: null
		}));
		callback(null, formatted);
	});
};

metricsModel.getImageById = (id, _columnName, callback) => {
	const isLatest = String(id).toLowerCase() === 'latest';

	if (isLatest) {
		const queryLatest = `
			SELECT id AS ID, imagen AS img
			FROM solucion
			WHERE imagen IS NOT NULL AND OCTET_LENGTH(imagen) > 0
			ORDER BY id DESC
			LIMIT 20
		`;
		return connection.pool.query(queryLatest, (err, rows) => {
			if (err) {
				return callback(err, null);
			}
			return callback(null, extraerPrimeraImagenValida(rows));
		});
	}

	connection.pool.query(
		'SELECT id AS ID, imagen AS img FROM solucion WHERE id = ? LIMIT 1',
		[id],
		(err, rows) => {
			if (err) {
				return callback(err, null);
			}
			return callback(null, extraerPrimeraImagenValida(rows));
		}
	);
};

metricsModel.getSensorData = (callback) => {
	connection.pool.query('SELECT id, dato FROM sensor ORDER BY id ASC', (err, rows) => {
		if (err) {
			return callback(err, null);
		}
		callback(null, rows || []);
	});
};

metricsModel.insertSensorData = (dato, callback) => {
	connection.pool.query('INSERT INTO sensor (dato) VALUES (?)', [dato], (err, result) => {
		if (err) {
			return callback(err, null);
		}
		callback(null, result);
	});
};

metricsModel.saveResult = (paquete, callback) => {
	const resultVal = paquete?.info ?? paquete?.result ?? -1;
	const img1 = decodeImageBuffer(paquete?.image1);
	const img2 = decodeImageBuffer(paquete?.image2);

	connection.pool.query(
		'INSERT INTO result (info, imagen1, imagen2) VALUES (?, ?, ?)',
		[resultVal, img1, img2],
		(err, result) => {
			if (err) {
				return callback(err, null);
			}
			callback(null, result);
		}
	);
};

module.exports = metricsModel;
