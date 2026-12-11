const mysql = require('mysql2');

let sharedPool = null;
let sharedPromisePool = null;

/**
 * Devuelve un unico pool compartido de mysql2 para todo el servidor.
 */
function getSharedPool() {
	if (!sharedPool) {
		sharedPool = mysql.createPool({
			host: process.env.DB_HOST || '127.0.0.1',
			user: process.env.DB_USER || 'root',
			password: process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : '1234',
			database: process.env.DB_NAME || 'tscu',
			port: Number(process.env.DB_PORT || 3306),
			waitForConnections: true,
			connectionLimit: 10,
			queueLimit: 0
		});
		sharedPromisePool = sharedPool.promise();
	}
	return sharedPool;
}

function getPromisePool() {
	if (!sharedPromisePool) {
		getSharedPool();
	}
	return sharedPromisePool;
}

module.exports = {
	getSharedPool,
	getPromisePool
};
