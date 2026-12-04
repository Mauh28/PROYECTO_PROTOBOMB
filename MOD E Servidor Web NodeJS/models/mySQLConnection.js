const mysql = require('mysql2');

let sharedConnectionInstance = null;

class Connection {
	constructor(rhost, ruser, rpassword, rdatabase, rport) {
		this.pool = mysql.createPool({
			host: rhost,
			user: ruser,
			password: rpassword,
			database: rdatabase,
			port: rport,
			waitForConnections: true,
			connectionLimit: 10,
			queueLimit: 0
		});
	}

	async getConnection() {
		return this.pool.getConnection();
	}

	/**
	 * Devuelve un unico pool compartido para las consultas del servidor.
	 */
	static getSharedPool() {
		if (!sharedConnectionInstance) {
			sharedConnectionInstance = new Connection(
				process.env.DB_HOST || '127.0.0.1',
				process.env.DB_USER || 'root',
				process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : '1234',
				process.env.DB_NAME || 'tscu',
				process.env.DB_PORT || '3306'
			);
		}
		return sharedConnectionInstance.pool;
	}
}

module.exports = Connection;
