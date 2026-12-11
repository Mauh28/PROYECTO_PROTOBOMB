const { getSharedPool } = require('../config/db');

const pool = getSharedPool();
const userModel = {};

userModel.getUsers = (callback) => {
	pool.query('SELECT * FROM lecturas2 ORDER BY id DESC LIMIT 1', (err, rows) => {
		if (err) {
			return callback(err, null);
		}
		if (!rows || rows.length === 0) {
			return callback(null, []);
		}

		const lectura = rows[0];
		pool.query('DELETE FROM lecturas2 WHERE id = ?', [lectura.id], (delErr) => {
			if (delErr) {
				return callback(delErr, null);
			}
			callback(null, rows);
		});
	});
};
userModel.getLecturas = userModel.getUsers;

userModel.insertLectura = (lecturaData, callback) => {
	const query = 'INSERT INTO lecturas2 (F1, F2, F3, F4) VALUES (?, ?, ?, ?)';
	const values = [
		lecturaData.F1 !== undefined ? lecturaData.F1 : lecturaData.s1t1,
		lecturaData.F2 !== undefined ? lecturaData.F2 : lecturaData.s1t2,
		lecturaData.F3 !== undefined ? lecturaData.F3 : lecturaData.s1t3,
		lecturaData.F4 !== undefined ? lecturaData.F4 : lecturaData.s1t4
	];
	pool.query(query, values, (err, result) => {
		if (err) {
			return callback(err, null);
		}
		callback(null, result);
	});
};
userModel.insertUser = userModel.insertLectura;

module.exports = userModel;
