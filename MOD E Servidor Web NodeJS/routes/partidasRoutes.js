const SolucionModel = require('../models/solucionModel');
const juegoService = require('../services/juegoService');

async function enviarImagenCompat(res, id) {
	try {
		const imgBuffer = await SolucionModel.obtenerImagenCompat(id);
		if (!imgBuffer) {
			return res.status(404).json({ success: false, msg: 'Imagen no encontrada en solucion' });
		}
		const contentType = SolucionModel.detectImageContentType(imgBuffer) || 'image/png';
		res.set('Content-Type', contentType);
		res.set('Cache-Control', 'no-store');
		return res.status(200).send(imgBuffer);
	} catch (err) {
		console.error('Error al consultar imagen en solucion:', err.message);
		return res.status(500).json({ success: false, error: err.message });
	}
}

module.exports = function (app) {
	app.post('/api/partidas', async (req, res) => {
		const validacion = SolucionModel.validarArmadoPayload(req.body);
		if (!validacion.ok) {
			return res.status(validacion.status).json({ error: validacion.error });
		}

		try {
			const result = await SolucionModel.crearSolucion(validacion.datos);
			juegoService.registrarPartidaLista(result.insertId, validacion.datos.ordenColores);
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
			const armado = await SolucionModel.obtenerArmadoListo();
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

	app.get('/api/partidas/:id/imagen', async (req, res) => {
		res.set('Cache-Control', 'no-store');
		const id = Number(req.params.id);
		if (!Number.isInteger(id) || id < 1) {
			return res.status(400).json({ error: 'id_invalido' });
		}

		try {
			const fila = await SolucionModel.obtenerImagenParaEspera(id);
			if (!fila || !fila.imagen) {
				return res.status(404).json({ error: 'imagen_no_disponible' });
			}
			res.set('Content-Type', 'image/png');
			return res.status(200).send(fila.imagen);
		} catch (err) {
			console.error('Error al consultar imagen de partida:', err.message);
			return res.status(500).json({ error: 'error_base_datos' });
		}
	});

	// Rutas temporales de compatibilidad para MOD F hasta migrar a /api/partidas/:id/imagen
	app.get('/metrics', async (_req, res) => {
		try {
			const rows = await SolucionModel.listarResumenImagenes();
			return res.status(200).json(rows);
		} catch (err) {
			console.error('Error al consultar tabla solucion:', err.message);
			return res.status(500).json({ success: false, error: err.message });
		}
	});

	app.get('/metrics/:id/image1', (req, res) => {
		return enviarImagenCompat(res, req.params.id);
	});

	app.get('/imagen1', (_req, res) => {
		return enviarImagenCompat(res, 'latest');
	});
};
