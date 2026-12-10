const Metrics = require('../models/metrics');
const Solucion = require('../models/solucion');
const Reglas = require('../models/reglas');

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
 * Configura salas ('arduino', 'python' y 'hud'), eventos de MOD B/C y difusion al HUD.
 */
function configurarJuegoSocket(io, estadoJuego, deps = {}) {
	const solucionRepo = deps.solucionModel || Solucion;
	const reglasRepo = deps.reglasModel || Reglas;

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

	estadoJuego.on('estado_cambiado', onEstadoCambiado);
	estadoJuego.on('tiempo_actualizado', onTiempoActualizado);
	estadoJuego.on('penalizacion_aplicada', onPenalizacionAplicada);
	estadoJuego.on('juego_finalizado', onJuegoFinalizado);
	estadoJuego.on('partida_iniciada', onPartidaIniciada);

	const asignarSala = (socket, moduloCrudo) => {
		const sala = normalizarModulo(moduloCrudo) || 'hud';
		socket.leave('arduino');
		socket.leave('python');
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

		// Permite identificarse despues de conectar (ej. arduino / python / hud)
		socket.on('registrar_cliente', (payload, ack) => {
			const moduloSolicitado = typeof payload === 'string' ? payload : payload?.modulo;
			const sala = asignarSala(socket, moduloSolicitado);
			const respuesta = { ok: true, sala };
			socket.emit('cliente_registrado', respuesta);
			if (typeof ack === 'function') {
				ack(respuesta);
			}
		});

		// MOD B publica o actualiza el JSON de reglas al arrancar
		socket.on('publicar_reglas', async (payload, ack) => {
			try {
				const guardado = await reglasRepo.guardarReglasAsync(payload);
				const respuesta = { ok: true, version: guardado.version };
				socket.emit('reglas_publicadas', respuesta);
				if (typeof ack === 'function') {
					ack(respuesta);
				}
			} catch (err) {
				const errorCode = err.code === 'REGLAS_INVALIDAS' ? 'reglas_invalidas' : 'error_base_datos';
				const respuesta = { ok: false, error: errorCode, msg: err.message };
				socket.emit('error_reglas', respuesta);
				if (typeof ack === 'function') {
					ack(respuesta);
				}
			}
		});

		// MOD B consulta si ya existe un armado en estado 'lista'
		socket.on('consultar_armado_listo', async (payloadOrAck, maybeAck) => {
			const ack = typeof payloadOrAck === 'function' ? payloadOrAck : maybeAck;
			try {
				const armado = await solucionRepo.obtenerArmadoListoAsync();
				const respuesta = {
					ok: true,
					hay_armado_listo: Boolean(armado),
					partida_id: armado ? armado.id : null,
					orden_colores: armado ? armado.orden_colores : null,
					reglas_version: armado ? armado.reglas_version : null
				};
				socket.emit('estado_armado_listo', respuesta);
				if (typeof ack === 'function') {
					ack(respuesta);
				}
			} catch (err) {
				const respuesta = { ok: false, error: 'error_base_datos', msg: err.message };
				socket.emit('error_armado', respuesta);
				if (typeof ack === 'function') {
					ack(respuesta);
				}
			}
		});

		// MOD B envia un nuevo armado (imagen PNG + orden_colores + posicion_solucion)
		socket.on('enviar_armado', async (payload, ack) => {
			const validacion = solucionRepo.validarArmadoPayload(payload);
			if (!validacion.ok) {
				const respuesta = { ok: false, error: validacion.error };
				socket.emit('error_armado', respuesta);
				if (typeof ack === 'function') {
					ack(respuesta);
				}
				return;
			}

			try {
				const result = await solucionRepo.crearSolucionAsync(validacion.datos);
				estadoJuego.registrarPartidaLista(result.insertId, validacion.datos.ordenColores);
				const respuesta = {
					ok: true,
					partida_id: result.insertId,
					orden_colores: validacion.datos.ordenColores
				};
				socket.emit('armado_guardado', respuesta);
				if (typeof ack === 'function') {
					ack(respuesta);
				}
			} catch (err) {
				const errorCode = err.code === 'ARMADO_EXISTENTE' ? 'armado_existente' : 'error_base_datos';
				const respuesta = {
					ok: false,
					error: errorCode,
					partida_id: err.partidaId ?? null,
					msg: err.message
				};
				socket.emit('error_armado', respuesta);
				if (typeof ack === 'function') {
					ack(respuesta);
				}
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
		estadoJuego.off('partida_iniciada', onPartidaIniciada);
	};
}

module.exports = {
	configurarJuegoSocket,
	normalizarModulo
};
