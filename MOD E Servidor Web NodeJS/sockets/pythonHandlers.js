/**
 * Registra los eventos Socket.IO recibidos desde MOD B (Cliente Python).
 */
function registrarPythonHandlers(socket, juegoService, { solucionRepo, reglasRepo }) {
	socket.on('publicar_reglas', async (payload, ack) => {
		try {
			const guardado = await reglasRepo.guardarReglas(payload);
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

	socket.on('consultar_armado_listo', async (payloadOrAck, maybeAck) => {
		const ack = typeof payloadOrAck === 'function' ? payloadOrAck : maybeAck;
		try {
			const armado = await solucionRepo.obtenerArmadoListo();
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
			const result = await solucionRepo.crearSolucion(validacion.datos);
			juegoService.registrarPartidaLista(result.insertId, validacion.datos.ordenColores);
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
}

module.exports = { registrarPythonHandlers };
