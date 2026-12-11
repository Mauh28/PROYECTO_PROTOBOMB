const ReglasModel = require('../models/reglasModel');

module.exports = function (app) {
	const manejarGuardarReglas = async (req, res) => {
		try {
			const guardado = await ReglasModel.guardarReglas(req.body);
			return res.status(200).json({ ok: true, version: guardado.version });
		} catch (err) {
			if (err.code === 'REGLAS_INVALIDAS') {
				return res.status(400).json({ error: 'reglas_invalidas', msg: err.message });
			}
			console.error('Error al guardar reglas en BD:', err.message);
			return res.status(500).json({ error: 'error_base_datos' });
		}
	};

	app.post('/api/reglas', manejarGuardarReglas);
	app.put('/api/reglas', manejarGuardarReglas);

	app.get('/api/reglas', async (_req, res) => {
		res.set('Cache-Control', 'no-store');
		try {
			const registro = await ReglasModel.obtenerReglas();
			if (!registro) {
				return res.status(404).json({ error: 'reglas_no_disponibles' });
			}
			return res.status(200).json(registro.reglas);
		} catch (err) {
			console.error('Error al consultar reglas en BD:', err.message);
			return res.status(500).json({ error: 'error_base_datos' });
		}
	});
};
