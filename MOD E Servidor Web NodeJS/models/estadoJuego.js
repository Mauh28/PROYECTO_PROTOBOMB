const { EventEmitter } = require('events');
const Solucion = require('./solucion');

const ESTADO_ESPERADO_INICIO = 1;
const DURACION_INICIAL_SEG = 60;
const MAX_ERRORES = 3;
const PENALIZACIONES_SEG = [10, 20, 30];

const MOTIVOS_FIN = {
	DESARME_CORRECTO: 'desarme_correcto',
	ACUMULACION_FALLOS: 'acumulacion_fallos',
	TIEMPO_AGOTADO: 'tiempo_agotado'
};

class EstadoJuegoStore extends EventEmitter {
	constructor(options = {}) {
		super();
		this._duracionInicialSeg = options.duracionInicialSeg || DURACION_INICIAL_SEG;
		this._tickMs = options.tickMs || 1000;
		this._obtenerSolucion = options.obtenerSolucion || ((partidaId) => Solucion.obtenerSolucionParaPartida(partidaId));
		this._obtenerArmadoListo = options.obtenerArmadoListo || (() => Solucion.obtenerArmadoListoAsync());
		this._actualizarEstadoBD = options.actualizarEstadoBD || ((id, estado, extras) => Solucion.actualizarEstadoPartida(id, estado, extras));
		this._cancelarActivasBD = options.cancelarActivasBD || (() => Solucion.cancelarPartidasActivasAsync());
		this._timer = null;
		this._colaCortes = Promise.resolve();
		this._activacionPendiente = null;
		this._siguientePartidaId = null;
		this._siguienteOrdenColores = null;

		this._estado = {
			estado: 0,
			juegoIniciado: false,
			fase: 'espera',
			comando: null,
			info: 'En espera de inicio desde Android',
			imagenId: null,
			partidaId: null,
			ordenColores: null,
			inicioEn: null,
			actualizadoEn: new Date().toISOString(),
			conectadoArduino: null,
			tiempoInicialSeg: this._duracionInicialSeg,
			tiempoRestanteSeg: this._duracionInicialSeg,
			tiempoDescontadoTotalSeg: 0,
			ultimoDescuentoSeg: 0,
			venceEnMs: null,
			errores: 0,
			maxErrores: MAX_ERRORES,
			resultado: null,
			motivoFin: null,
			cablesDesconectados: []
		};
	}

	_persistirEstadoBD(id, estado, extras = {}) {
		if (id === undefined || id === null) {
			return;
		}
		Promise.resolve(this._actualizarEstadoBD(id, estado, extras)).catch((err) => {
			console.warn(`[estadoJuego] No se pudo actualizar estado=${estado} en BD para partida ${id}:`, err.message);
		});
	}

	/**
	 * Al arrancar el servidor, cancela partidas activas huerfanas y carga la fila 'lista' si existe.
	 */
	async inicializarDesdeBD() {
		try {
			await this._cancelarActivasBD();
			const armadoListo = await this._obtenerArmadoListo();
			if (armadoListo && !this.estaActivo()) {
				this.registrarPartidaLista(armadoListo.id, armadoListo.orden_colores);
			}
			return armadoListo;
		} catch (err) {
			console.warn('[estadoJuego] No se pudo inicializar estado desde BD:', err.message);
			return null;
		}
	}

	async _resolverYActivarPartida(venceEnMs) {
		try {
			let fila = await this._obtenerArmadoListo();
			if (!fila) {
				fila = await this._obtenerSolucion(null);
			}
			if (!fila || !this.estaActivo()) {
				return null;
			}
			const ordenColores = Solucion.parsearOrdenColores(fila.orden_colores) ?? this._estado.ordenColores;
			this._estado.partidaId = fila.id;
			this._estado.imagenId = fila.id;
			this._estado.ordenColores = ordenColores;
			this._persistirEstadoBD(fila.id, 'activa', { venceEnMs });
			this.emit('partida_iniciada', {
				partida_id: fila.id,
				partidaId: fila.id,
				vence_en_ms: venceEnMs,
				venceEnMs
			});
			this.emit('estado_cambiado', this.getEstado());
			return fila;
		} catch (err) {
			console.warn('[estadoJuego] No se pudo resolver partida pendiente en BD:', err.message);
			return null;
		}
	}

	getEstado() {
		return {
			...this._estado,
			ordenColores: Array.isArray(this._estado.ordenColores) ? [...this._estado.ordenColores] : null,
			cablesDesconectados: [...this._estado.cablesDesconectados],
			hayArmadoListo: Boolean(this._siguientePartidaId || (this._estado.fase === 'espera' && this._estado.partidaId)),
			servidorEnMs: Date.now()
		};
	}

	getTiempoSnapshot() {
		const tiempoInicialSeg = this._estado.tiempoInicialSeg;
		const tiempoRestanteSeg = this._estado.tiempoRestanteSeg;
		return {
			partidaId: this._estado.partidaId,
			tiempoInicialSeg,
			tiempoRestanteSeg,
			tiempoTranscurridoSeg: Math.max(0, tiempoInicialSeg - tiempoRestanteSeg),
			tiempoDescontadoTotalSeg: this._estado.tiempoDescontadoTotalSeg,
			ultimoDescuentoSeg: this._estado.ultimoDescuentoSeg,
			venceEnMs: this._estado.venceEnMs,
			servidorEnMs: Date.now(),
			errores: this._estado.errores,
			maxErrores: this._estado.maxErrores
		};
	}

	estaActivo() {
		return Boolean(this._estado.juegoIniciado && this._estado.resultado === null);
	}

	/**
	 * Suscribe un listener interno cada vez que cambia el estado del juego.
	 */
	onCambio(listener) {
		this.on('estado_cambiado', listener);
		return () => this.off('estado_cambiado', listener);
	}

	_detenerTemporizador() {
		if (this._timer) {
			clearInterval(this._timer);
			this._timer = null;
		}
	}

	_iniciarTemporizador() {
		this._detenerTemporizador();
		this._timer = setInterval(() => {
			this._tick();
		}, this._tickMs);
	}

	_tick() {
		if (!this.estaActivo()) {
			this._detenerTemporizador();
			return;
		}

		const nuevoRestante = Math.max(0, this._estado.tiempoRestanteSeg - 1);
		this._estado.tiempoRestanteSeg = nuevoRestante;
		this._estado.actualizadoEn = new Date().toISOString();

		if (nuevoRestante <= 0) {
			this._estado.venceEnMs = Date.now();
			this._finalizarJuego('derrota', MOTIVOS_FIN.TIEMPO_AGOTADO);
			return;
		}

		this._estado.venceEnMs = Date.now() + nuevoRestante * 1000;
		this.emit('tiempo_actualizado', this.getTiempoSnapshot());
	}

	_finalizarJuego(resultado, motivo, extras = {}) {
		this._detenerTemporizador();
		const ahora = new Date().toISOString();
		const venceEnMsFinal = resultado === 'derrota' && motivo === MOTIVOS_FIN.TIEMPO_AGOTADO
			? Date.now()
			: this._estado.venceEnMs;

		this._estado = {
			...this._estado,
			estado: 0,
			juegoIniciado: false,
			fase: 'resultado',
			resultado,
			motivoFin: motivo,
			venceEnMs: venceEnMsFinal,
			info: resultado === 'victoria'
				? 'Desarme correcto. Partida ganada.'
				: motivo === MOTIVOS_FIN.ACUMULACION_FALLOS
					? 'Derrota por acumulacion de fallos (3 intentos).'
					: 'Derrota por tiempo agotado (contador en 0).',
			actualizadoEn: ahora
		};

		this._persistirEstadoBD(this._estado.partidaId, resultado, {
			motivoFin: motivo,
			venceEnMs: venceEnMsFinal
		});

		const payloadResultado = {
			resultado,
			motivo,
			partidaId: this._estado.partidaId,
			tiempoInicialSeg: this._estado.tiempoInicialSeg,
			tiempoRestanteSeg: this._estado.tiempoRestanteSeg,
			tiempoDescontadoTotalSeg: this._estado.tiempoDescontadoTotalSeg,
			errores: this._estado.errores,
			maxErrores: this._estado.maxErrores,
			servidorEnMs: Date.now(),
			...extras
		};

		this.emit('tiempo_actualizado', this.getTiempoSnapshot());
		this.emit('juego_finalizado', payloadResultado);
		this.emit('estado_cambiado', this.getEstado());

		return payloadResultado;
	}

	registrarPartidaLista(partidaId, ordenColores = null) {
		this._siguientePartidaId = partidaId;
		this._siguienteOrdenColores = Array.isArray(ordenColores) ? [...ordenColores] : null;
		if (!this.estaActivo()) {
			this._estado = {
				...this._estado,
				partidaId,
				imagenId: partidaId,
				ordenColores: this._siguienteOrdenColores,
				fase: 'espera',
				resultado: null,
				motivoFin: null,
				actualizadoEn: new Date().toISOString()
			};
			this.emit('estado_cambiado', this.getEstado());
		}
		return this.getEstado();
	}

	/**
	 * Modifica el estado interno, evalua el valor esperado y dispara aviso automatico.
	 */
	actualizarEstado(valorCrudo, metadata = {}) {
		const origen = metadata.origen || 'android';
		const valorRecibido = Number(valorCrudo);

		if (Number.isNaN(valorRecibido)) {
			return {
				status: 400,
				body: {
					success: false,
					coincide: false,
					msg: 'El parametro estado debe ser numerico',
					...this.getEstado()
				}
			};
		}

		const ahora = new Date().toISOString();

		if (valorRecibido === ESTADO_ESPERADO_INICIO) {
			const idEnEspera = this._estado.fase === 'espera' ? this._estado.partidaId : null;
			const partidaIdActiva = metadata.partidaId !== undefined
				? metadata.partidaId
				: (this._siguientePartidaId ?? idEnEspera);
			const coloresEnEspera = this._estado.fase === 'espera' ? this._estado.ordenColores : null;
			const ordenColoresActiva = metadata.ordenColores !== undefined
				? metadata.ordenColores
				: (this._siguienteOrdenColores ?? coloresEnEspera);
			this._siguientePartidaId = null;
			this._siguienteOrdenColores = null;

			const ahoraMs = Date.now();
			const venceEnMs = ahoraMs + this._duracionInicialSeg * 1000;
			this._estado = {
				...this._estado,
				estado: valorRecibido,
				juegoIniciado: true,
				fase: 'activa',
				comando: metadata.comando || 'INICIAR',
				info: metadata.info || `Juego iniciado (${origen})`,
				imagenId: metadata.imagenId !== undefined ? metadata.imagenId : (partidaIdActiva ?? this._estado.imagenId),
				partidaId: partidaIdActiva,
				ordenColores: Array.isArray(ordenColoresActiva) ? [...ordenColoresActiva] : null,
				inicioEn: ahora,
				actualizadoEn: ahora,
				tiempoInicialSeg: this._duracionInicialSeg,
				tiempoRestanteSeg: this._duracionInicialSeg,
				tiempoDescontadoTotalSeg: 0,
				ultimoDescuentoSeg: 0,
				venceEnMs,
				errores: 0,
				maxErrores: MAX_ERRORES,
				resultado: null,
				motivoFin: null,
				cablesDesconectados: []
			};

			this._iniciarTemporizador();

			if (partidaIdActiva !== null) {
				this._activacionPendiente = null;
				this._persistirEstadoBD(partidaIdActiva, 'activa', { venceEnMs });
				this.emit('partida_iniciada', {
					partida_id: partidaIdActiva,
					partidaId: partidaIdActiva,
					vence_en_ms: venceEnMs,
					venceEnMs
				});
			} else {
				this._activacionPendiente = this._resolverYActivarPartida(venceEnMs);
			}

			const snapshot = this.getEstado();
			this.emit('tiempo_actualizado', this.getTiempoSnapshot());
			this.emit('estado_cambiado', snapshot);

			return {
				status: 200,
				body: {
					success: true,
					coincide: true,
					msg: 'Valor esperado verificado. Juego iniciado.',
					...snapshot
				}
			};
		}

		if (valorRecibido === 0) {
			const estabaActivo = this.estaActivo();
			const partidaAnteriorId = this._estado.partidaId;
			this._detenerTemporizador();

			if (estabaActivo && partidaAnteriorId !== null) {
				this._persistirEstadoBD(partidaAnteriorId, 'cancelada');
			}

			const siguienteId = this._siguientePartidaId;
			const siguienteColores = this._siguienteOrdenColores;

			this._estado = {
				...this._estado,
				estado: 0,
				juegoIniciado: false,
				fase: 'espera',
				comando: null,
				info: metadata.info || 'En espera de inicio desde Android',
				partidaId: siguienteId !== null ? siguienteId : this._estado.partidaId,
				imagenId: siguienteId !== null ? siguienteId : this._estado.imagenId,
				ordenColores: siguienteId !== null ? siguienteColores : this._estado.ordenColores,
				inicioEn: null,
				actualizadoEn: ahora,
				tiempoInicialSeg: this._duracionInicialSeg,
				tiempoRestanteSeg: this._duracionInicialSeg,
				tiempoDescontadoTotalSeg: 0,
				ultimoDescuentoSeg: 0,
				venceEnMs: null,
				errores: 0,
				maxErrores: MAX_ERRORES,
				resultado: null,
				motivoFin: null,
				cablesDesconectados: []
			};

			const snapshot = this.getEstado();
			this.emit('tiempo_actualizado', this.getTiempoSnapshot());
			this.emit('estado_cambiado', snapshot);

			return {
				status: 200,
				body: {
					success: true,
					coincide: false,
					msg: 'Estado reiniciado a 0.',
					...snapshot
				}
			};
		}

		return {
			status: 400,
			body: {
				success: false,
				coincide: false,
				msg: `El valor enviado (${valorRecibido}) no coincide con el esperado (${ESTADO_ESPERADO_INICIO}).`,
				...this.getEstado()
			}
		};
	}

	iniciarJuego(valorCrudo = ESTADO_ESPERADO_INICIO, origen = 'android', extras = {}) {
		return this.actualizarEstado(valorCrudo, {
			origen,
			comando: 'INICIAR',
			info: `Juego iniciado (${origen})`,
			...extras
		});
	}

	reiniciarJuego(origen = 'android') {
		return this.actualizarEstado(0, {
			origen,
			info: `Juego reiniciado (${origen})`
		});
	}

	actualizarArduino(conectado) {
		this._estado = {
			...this._estado,
			conectadoArduino: Boolean(conectado),
			actualizadoEn: new Date().toISOString()
		};
		const snapshot = this.getEstado();
		this.emit('estado_cambiado', snapshot);
		return snapshot;
	}

	/**
	 * Encola y procesa secuencialmente cada desconexion de cable enviada desde MOD C.
	 */
	procesarDesconexionCable({ posicion, partidaId } = {}) {
		const posNum = Number(posicion);
		if (!Number.isInteger(posNum) || posNum < 1 || posNum > 5) {
			return Promise.resolve({
				ok: false,
				error: 'posicion_invalida',
				msg: 'La posicion del cable debe ser un entero entre 1 y 5.'
			});
		}

		const tarea = async () => {
			if (this._activacionPendiente) {
				await this._activacionPendiente.catch(() => {});
				this._activacionPendiente = null;
			}

			if (!this.estaActivo()) {
				return {
					ok: false,
					error: 'partida_no_activa',
					msg: 'No hay una partida activa en curso.'
				};
			}

			if (
				partidaId !== undefined &&
				partidaId !== null &&
				this._estado.partidaId !== null &&
				Number(partidaId) !== Number(this._estado.partidaId)
			) {
				return {
					ok: false,
					error: 'partida_no_coincide',
					msg: 'El partida_id no corresponde a la partida activa.'
				};
			}

			let filaSolucion;
			try {
				filaSolucion = await this._obtenerSolucion(this._estado.partidaId);
			} catch (err) {
				console.error('Error al consultar solucion en MySQL:', err.message);
				return {
					ok: false,
					error: 'error_base_datos',
					msg: 'No se pudo consultar la solucion de la partida.'
				};
			}

			if (!filaSolucion) {
				return {
					ok: false,
					error: 'solucion_no_encontrada',
					msg: 'No existe una solucion registrada para la partida.'
				};
			}

			// Revalidar despues de la consulta asincrona por si el temporizador vencio mientras tanto
			if (!this.estaActivo()) {
				return {
					ok: false,
					error: 'partida_no_activa',
					msg: 'La partida finalizo mientras se procesaba la lectura.'
				};
			}

			if (this._estado.partidaId === null && filaSolucion.id !== undefined) {
				this._estado.partidaId = filaSolucion.id;
			}

			this._estado.cablesDesconectados.push(posNum);

			if (posNum === Number(filaSolucion.valor_numerico)) {
				const fin = this._finalizarJuego('victoria', MOTIVOS_FIN.DESARME_CORRECTO, {
					posicion: posNum
				});
				return {
					ok: true,
					...fin
				};
			}

			const nuevoError = this._estado.errores + 1;
			const descuentoSeg = PENALIZACIONES_SEG[nuevoError - 1] ?? PENALIZACIONES_SEG[PENALIZACIONES_SEG.length - 1];
			const nuevoTiempoRestante = Math.max(0, this._estado.tiempoRestanteSeg - descuentoSeg);

			this._estado.errores = nuevoError;
			this._estado.ultimoDescuentoSeg = descuentoSeg;
			this._estado.tiempoDescontadoTotalSeg += descuentoSeg;
			this._estado.tiempoRestanteSeg = nuevoTiempoRestante;
			this._estado.venceEnMs = Date.now() + nuevoTiempoRestante * 1000;
			this._estado.actualizadoEn = new Date().toISOString();

			// Si llega a 3 errores, priorizar acumulacion_fallos aunque 10+20+30 tambien agote 60s
			if (nuevoError >= MAX_ERRORES) {
				const fin = this._finalizarJuego('derrota', MOTIVOS_FIN.ACUMULACION_FALLOS, {
					posicion: posNum,
					descuentoSeg
				});
				return {
					ok: true,
					...fin
				};
			}

			if (nuevoTiempoRestante <= 0) {
				const fin = this._finalizarJuego('derrota', MOTIVOS_FIN.TIEMPO_AGOTADO, {
					posicion: posNum,
					descuentoSeg
				});
				return {
					ok: true,
					...fin
				};
			}

			const payloadPenalizacion = {
				resultado: 'fallo',
				posicion: posNum,
				partidaId: this._estado.partidaId,
				errores: nuevoError,
				maxErrores: MAX_ERRORES,
				intentosRestantes: MAX_ERRORES - nuevoError,
				descuentoSeg,
				tiempoInicialSeg: this._estado.tiempoInicialSeg,
				tiempoRestanteSeg: nuevoTiempoRestante,
				tiempoDescontadoTotalSeg: this._estado.tiempoDescontadoTotalSeg,
				venceEnMs: this._estado.venceEnMs,
				servidorEnMs: Date.now()
			};

			this.emit('penalizacion_aplicada', payloadPenalizacion);
			this.emit('tiempo_actualizado', this.getTiempoSnapshot());
			this.emit('estado_cambiado', this.getEstado());

			return {
				ok: true,
				...payloadPenalizacion
			};
		};

		const ejecucion = this._colaCortes.then(tarea, tarea);
		this._colaCortes = ejecucion.catch(() => {});
		return ejecucion;
	}
}

const instancia = new EstadoJuegoStore();
instancia.EstadoJuegoStore = EstadoJuegoStore;
instancia.DURACION_INICIAL_SEG = DURACION_INICIAL_SEG;
instancia.MAX_ERRORES = MAX_ERRORES;
instancia.PENALIZACIONES_SEG = PENALIZACIONES_SEG;
instancia.MOTIVOS_FIN = MOTIVOS_FIN;

module.exports = instancia;
