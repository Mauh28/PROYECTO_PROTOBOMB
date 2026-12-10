const Solucion = require('../models/solucion');
const Reglas = require('../models/reglas');
const estadoJuego = require('../models/estadoJuego');

module.exports = function (app) {
	app.post('/api/partidas', async (req, res) => {
		const validacion = Solucion.validarArmadoPayload(req.body);
		if (!validacion.ok) {
			return res.status(validacion.status).json({ error: validacion.error });
		}

		try {
			const result = await Solucion.crearSolucionAsync(validacion.datos);
			estadoJuego.registrarPartidaLista(result.insertId, validacion.datos.ordenColores);
			return res.status(201).json({
				partida_id: result.insertId,
				orden_colores: validacion.datos.ordenColores
			});
		} catch (err) {
			if (err.code === 'ARMADO_EXISTENTE') {
				return res.status(409).json({ error: 'armado_existente', partida_id: err.partidaId });
			}
			console.error('Error al guardar en tabla solucion:', err.message);
			return res.status(500).json({ error: 'error_base_datos' });
		}
	});

	app.get('/api/partidas/lista', async (_req, res) => {
		res.set('Cache-Control', 'no-store');
		try {
			const armado = await Solucion.obtenerArmadoListoAsync();
			return res.status(200).json({
				hay_armado_listo: Boolean(armado),
				partida_id: armado ? armado.id : null,
				orden_colores: armado ? armado.orden_colores : null,
				reglas_version: armado ? armado.reglas_version : null
			});
		} catch (err) {
			console.error('Error al consultar armado listo:', err.message);
			return res.status(500).json({ error: 'error_base_datos' });
		}
	});

	app.get('/api/partidas/:id/imagen', (req, res) => {
		res.set('Cache-Control', 'no-store');
		const id = Number(req.params.id);
		if (!Number.isInteger(id) || id < 1) {
			return res.status(400).json({ error: 'id_invalido' });
		}

		Solucion.obtenerImagenParaEspera(id, (err, fila) => {
			if (err) {
				console.error('Error al consultar imagen de partida:', err.message);
				return res.status(500).json({ error: 'error_base_datos' });
			}
			if (!fila || !fila.imagen) {
				return res.status(404).json({ error: 'imagen_no_disponible' });
			}
			res.set('Content-Type', 'image/png');
			return res.status(200).send(fila.imagen);
		});
	});

	const manejarGuardarReglas = async (req, res) => {
		try {
			const guardado = await Reglas.guardarReglasAsync(req.body);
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
			const registro = await Reglas.obtenerReglasAsync();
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
