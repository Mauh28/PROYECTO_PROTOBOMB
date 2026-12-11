/**
 * Registra los eventos Socket.IO recibidos desde MOD C (Arduino / ESP32).
 */
function registrarArduinoHandlers(socket, juegoService) {
	socket.on('cable_desconectado', async (payload, ack) => {
		const datos = typeof payload === 'number' || typeof payload === 'string'
			? { posicion: payload }
			: (payload || {});

		const resultado = await juegoService.procesarDesconexionCable({
			posicion: datos.posicion,
			partidaId: datos.partida_id ?? datos.partidaId
		});

		if (!resultado.ok) {
			socket.emit('error_corte', {
				error: resultado.error,
				msg: resultado.msg
			});
		}

		if (typeof ack === 'function') {
			ack(resultado);
		}
	});
}

module.exports = { registrarArduinoHandlers };
