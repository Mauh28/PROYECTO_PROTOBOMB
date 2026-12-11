const User = require('./user');
const juegoService = require('../services/juegoService');

module.exports = function (app) {
	app.get('/users', (_req, res) => {
		User.getLecturas((err, data) => {
			if (err) {
				return res.status(500).json({ success: false, error: err });
			}
			res.status(200).json(data);
		});
	});

	app.post('/users', (req, res) => {
		console.log('Lectura recibida desde Arduino (legacy /users):', req.body);

		if (req.body.conectado !== undefined && req.body.F1 === undefined && req.body.s1t1 === undefined) {
			const estadoActual = juegoService.actualizarArduino(req.body.conectado);
			const conectadoNum = estadoActual.conectadoArduino ? 1 : 0;
			return res.status(200).json({
				success: true,
				msg: 'Estado de cable recibido desde Arduino',
				conectado: estadoActual.conectadoArduino,
				valor: conectadoNum
			});
		}

		const lecturaData = {
			F1: req.body.F1 ?? req.body.f1 ?? req.body.s1t1,
			F2: req.body.F2 ?? req.body.f2 ?? req.body.s1t2,
			F3: req.body.F3 ?? req.body.f3 ?? req.body.s1t3,
			F4: req.body.F4 ?? req.body.f4 ?? req.body.s1t4
		};

		User.insertLectura(lecturaData, (err, data) => {
			if (err) {
				console.error('Error al insertar lectura en MySQL:', err);
				return res.status(500).json({
					success: false,
					msg: 'Error al insertar en la base de datos',
					error: err.message
				});
			}

			if (data && data.affectedRows) {
				return res.status(200).json({
					success: true,
					msg: 'dato insertado',
					id: data.insertId,
					data: lecturaData
				});
			}

			return res.status(500).json({
				success: false,
				msg: 'Error'
			});
		});
	});
};
