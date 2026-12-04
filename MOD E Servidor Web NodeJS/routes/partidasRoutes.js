const Solucion = require('../models/solucion');
const estadoJuego = require('../models/estadoJuego');

module.exports = function (app) {
	app.post('/api/partidas', (req, res) => {
		const { imagen_png_base64, posicion_solucion } = req.body || {};

		const imagenBuffer = Solucion.decodificarPngBase64(imagen_png_base64);
		if (!imagenBuffer) {
			return res.status(400).json({ error: 'imagen_invalida' });
		}

		if (
			typeof posicion_solucion !== 'number' ||
			!Number.isInteger(posicion_solucion) ||
			posicion_solucion < 1 ||
			posicion_solucion > 5
		) {
			return res.status(400).json({ error: 'posicion_invalida' });
		}

		Solucion.crearSolucion(
			{ imagenBuffer, valorNumerico: posicion_solucion },
			(err, result) => {
				if (err) {
					console.error('Error al guardar en tabla solucion:', err.message);
					return res.status(500).json({ error: 'error_base_datos' });
				}
				estadoJuego.registrarPartidaLista(result.insertId);
				return res.status(201).json({ partida_id: result.insertId });
			}
		);
	});
};
