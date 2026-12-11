const SolucionModel = require('../models/solucionModel');
const ReglasModel = require('../models/reglasModel');
const { registrarArduinoHandlers } = require('./arduinoHandlers');
const { registrarPythonHandlers } = require('./pythonHandlers');

function normalizarModulo(valor) {
	if (typeof valor !== 'string') {
		return null;
	}
	const limpio = valor.trim().toLowerCase();
	if (['arduino', 'mod-c', 'mod_c', 'modc', 'c', 'esp32'].includes(limpio)) {
		return 'arduino';
	}
	if (['python', 'mod-b', 'mod_b', 'modb', 'b', 'cliente-python', 'cliente_python'].includes(limpio)) {
		return 'python';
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
 * Configura salas ('arduino', 'python' y 'hud'), reconexion y difusion de eventos del juego.
 */
function configurarJuegoSocket(io, juegoService, deps = {}) {
	const solucionRepo = deps.solucionModel || SolucionModel;
	const reglasRepo = deps.reglasModel || ReglasModel;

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

	const onPartidaIniciada = (payload) => {
		io.to('python').emit('partida_iniciada', payload);
	};

	juegoService.on('estado_cambiado', onEstadoCambiado);
	juegoService.on('tiempo_actualizado', onTiempoActualizado);
	juegoService.on('penalizacion_aplicada', onPenalizacionAplicada);
	juegoService.on('juego_finalizado', onJuegoFinalizado);
	juegoService.on('partida_iniciada', onPartidaIniciada);

	const asignarSala = (socket, moduloCrudo) => {
		const sala = normalizarModulo(moduloCrudo) || 'hud';
		socket.leave('arduino');
		socket.leave('python');
		socket.leave('hud');
		socket.join(sala);
		socket.data.modulo = sala;

		if (sala === 'arduino') {
			juegoService.actualizarArduino(true);
		}
		return sala;
	};

	io.on('connection', (socket) => {
		console.log('Cliente Socket.IO conectado:', socket.id);

		const moduloHandshake = socket.handshake?.auth?.modulo ?? socket.handshake?.query?.modulo;
		const salaInicial = asignarSala(socket, moduloHandshake);
		console.log(`Cliente ${socket.id} unido a sala: ${salaInicial}`);

		// Sincronizacion inmediata al conectar o reconectar
		const estadoActual = juegoService.getEstado();
		socket.emit('estado_actualizado', estadoActual);
		socket.emit('tiempo_actualizado', juegoService.getTiempoSnapshot());
		if (estadoActual.resultado !== null) {
			socket.emit('resultado_juego', construirPayloadResultado(estadoActual));
		}

		socket.on('registrar_cliente', (payload, ack) => {
			const moduloSolicitado = typeof payload === 'string' ? payload : payload?.modulo;
			const sala = asignarSala(socket, moduloSolicitado);
			const respuesta = { ok: true, sala };
			socket.emit('cliente_registrado', respuesta);
			if (typeof ack === 'function') {
				ack(respuesta);
			}
		});

		registrarPythonHandlers(socket, juegoService, { solucionRepo, reglasRepo });
		registrarArduinoHandlers(socket, juegoService);

		socket.on('disconnect', () => {
			console.log('Cliente Socket.IO desconectado:', socket.id);
			if (socket.data?.modulo === 'arduino') {
				const salaArduino = io.sockets.adapter.rooms.get('arduino');
				if (!salaArduino || salaArduino.size === 0) {
					juegoService.actualizarArduino(false);
				}
			}
		});
	});

	return () => {
		juegoService.off('estado_cambiado', onEstadoCambiado);
		juegoService.off('tiempo_actualizado', onTiempoActualizado);
		juegoService.off('penalizacion_aplicada', onPenalizacionAplicada);
		juegoService.off('juego_finalizado', onJuegoFinalizado);
		juegoService.off('partida_iniciada', onPartidaIniciada);
	};
}

module.exports = {
	configurarJuegoSocket,
	normalizarModulo
};
