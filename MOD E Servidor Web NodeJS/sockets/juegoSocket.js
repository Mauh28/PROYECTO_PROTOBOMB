const Metrics = require('../models/metrics');

function normalizarModulo(valor) {
	if (typeof valor !== 'string') {
		return null;
	}
	const limpio = valor.trim().toLowerCase();
	if (['arduino', 'mod-c', 'mod_c', 'modc', 'c', 'esp32'].includes(limpio)) {
		return 'arduino';
	}
	if (['hud', 'mod-f', 'mod_f', 'modf', 'f', 'react', 'web'].includes(limpio)) {
		return 'hud';
	}
	return null;
}

function construirPayloadResultado(estado) {
	return {
		resultado: estado.resultado,
		motivo: estado.motivoFin,
		partidaId: estado.partidaId,
		tiempoInicialSeg: estado.tiempoInicialSeg,
		tiempoRestanteSeg: estado.tiempoRestanteSeg,
		tiempoDescontadoTotalSeg: estado.tiempoDescontadoTotalSeg,
		errores: estado.errores,
		maxErrores: estado.maxErrores,
		servidorEnMs: Date.now()
	};
}

/**
 * Configura salas ('arduino' y 'hud'), eventos de entrada de MOD C y difusion de estado/tiempo/resultados.
 */
function configurarJuegoSocket(io, estadoJuego) {
	const onEstadoCambiado = (nuevoEstado) => {
		io.to('hud').to('arduino').emit('estado_actualizado', nuevoEstado);
	};

	const onTiempoActualizado = (tiempoSnapshot) => {
		io.to('hud').emit('tiempo_actualizado', tiempoSnapshot);
	};

	const onPenalizacionAplicada = (penalizacion) => {
		io.to('hud').emit('penalizacion_aplicada', penalizacion);
		io.to('arduino').emit('corte_fallido', penalizacion);
	};

	const onJuegoFinalizado = (resultadoPayload) => {
		io.to('arduino').to('hud').emit('resultado_juego', resultadoPayload);
	};

	estadoJuego.on('estado_cambiado', onEstadoCambiado);
	estadoJuego.on('tiempo_actualizado', onTiempoActualizado);
	estadoJuego.on('penalizacion_aplicada', onPenalizacionAplicada);
	estadoJuego.on('juego_finalizado', onJuegoFinalizado);

	const asignarSala = (socket, moduloCrudo) => {
		const sala = normalizarModulo(moduloCrudo) || 'hud';
		socket.leave('arduino');
		socket.leave('hud');
		socket.join(sala);
		socket.data.modulo = sala;

		if (sala === 'arduino') {
			estadoJuego.actualizarArduino(true);
		}
		return sala;
	};

	io.on('connection', (socket) => {
		console.log('Cliente Socket.IO conectado:', socket.id);

		const moduloHandshake = socket.handshake?.auth?.modulo ?? socket.handshake?.query?.modulo;
		const salaInicial = asignarSala(socket, moduloHandshake);
		console.log(`Cliente ${socket.id} unido a sala: ${salaInicial}`);

		// Sincronizacion inmediata al conectar o reconectar
		const estadoActual = estadoJuego.getEstado();
		socket.emit('estado_actualizado', estadoActual);
		socket.emit('tiempo_actualizado', estadoJuego.getTiempoSnapshot());
		if (estadoActual.resultado !== null) {
			socket.emit('resultado_juego', construirPayloadResultado(estadoActual));
		}

		// Permite identificarse despues de conectar (ej. arduino / hud)
		socket.on('registrar_cliente', (payload, ack) => {
			const moduloSolicitado = typeof payload === 'string' ? payload : payload?.modulo;
			const sala = asignarSala(socket, moduloSolicitado);
			const respuesta = { ok: true, sala };
			socket.emit('cliente_registrado', respuesta);
			if (typeof ack === 'function') {
				ack(respuesta);
			}
		});

		// Evento desde MOD C cuando se desconecta un cable (posicion 1 a 5)
		socket.on('cable_desconectado', async (payload, ack) => {
			const datos = typeof payload === 'number' || typeof payload === 'string'
				? { posicion: payload }
				: (payload || {});

			const resultado = await estadoJuego.procesarDesconexionCable({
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

		// Soporte heredado para cliente Python (ClientProject.py)
		socket.on('metricas_calculadas', (paquete) => {
			Metrics.saveResult(paquete, (err, result) => {
				if (err) {
					console.error('Error guardando metricas desde Python:', err.message);
					return;
				}
				io.emit('nuevas_metricas', { id: result.insertId, result: paquete?.result });
			});
		});

		socket.on('disconnect', () => {
			console.log('Cliente Socket.IO desconectado:', socket.id);
			if (socket.data?.modulo === 'arduino') {
				const salaArduino = io.sockets.adapter.rooms.get('arduino');
				if (!salaArduino || salaArduino.size === 0) {
					estadoJuego.actualizarArduino(false);
				}
			}
		});
	});

	return () => {
		estadoJuego.off('estado_cambiado', onEstadoCambiado);
		estadoJuego.off('tiempo_actualizado', onTiempoActualizado);
		estadoJuego.off('penalizacion_aplicada', onPenalizacionAplicada);
		estadoJuego.off('juego_finalizado', onJuegoFinalizado);
	};
}

module.exports = {
	configurarJuegoSocket,
	normalizarModulo
};
