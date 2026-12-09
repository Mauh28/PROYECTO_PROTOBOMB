from itertools import permutations
import json
from pathlib import Path


def cargar_reglas(ruta: Path) -> dict:
    """Carga el archivo JSON de reglas."""
    with ruta.open("r", encoding="utf-8") as archivo:
        return json.load(archivo)


def _pos(orden_colores: list[str], color: str) -> int:
    """Devuelve la posición 1..5 de un color en orden_colores."""
    return orden_colores.index(color) + 1


def evaluar_condicion(condicion: dict, orden_colores: list[str]) -> bool:
    """Evalúa una condición booleana o compuesta sobre orden_colores."""
    op = condicion["op"]

    if op == "y":
        return all(evaluar_condicion(item, orden_colores) for item in condicion["items"])
    if op == "o":
        return any(evaluar_condicion(item, orden_colores) for item in condicion["items"])
    if op == "no":
        return not evaluar_condicion(condicion["item"], orden_colores)

    if op == "color_en":
        return orden_colores[condicion["posicion"] - 1] == condicion["color"]
    if op == "antes_que":
        return _pos(orden_colores, condicion["a"]) < _pos(orden_colores, condicion["b"])
    if op == "adyacentes":
        return abs(_pos(orden_colores, condicion["a"]) - _pos(orden_colores, condicion["b"])) == 1
    if op == "separados_por_al_menos":
        dist = abs(_pos(orden_colores, condicion["a"]) - _pos(orden_colores, condicion["b"]))
        return dist >= condicion["cables_en_medio"] + 1
    if op == "posicion_par":
        return _pos(orden_colores, condicion["color"]) % 2 == 0
    if op == "posicion_impar":
        return _pos(orden_colores, condicion["color"]) % 2 == 1
    if op == "en_extremo":
        return _pos(orden_colores, condicion["color"]) in (1, len(orden_colores))

    raise ValueError(f"Operador de condición desconocido: {op}")


def _resolver_corte(nodo: dict, orden_colores: list[str]) -> int:
    """Resuelve un nodo hoja 'cortar' a una posición 1..5."""
    objetivo = nodo["objetivo"]

    if objetivo == "posicion":
        return int(nodo["valor"])
    if objetivo == "color":
        return _pos(orden_colores, nodo["valor"])
    if objetivo == "vecino_izquierda":
        pos = _pos(orden_colores, nodo["color"])
        return pos - 1 if pos > 1 else int(nodo["si_extremo"])
    if objetivo == "vecino_derecha":
        pos = _pos(orden_colores, nodo["color"])
        return pos + 1 if pos < len(orden_colores) else int(nodo["si_extremo"])

    raise ValueError(f"Objetivo de corte desconocido: {objetivo}")


def evaluar_nodo(nodo: dict, orden_colores: list[str]) -> int:
    """Recorre recursivamente el árbol de reglas hasta obtener la posición 1..5."""
    tipo = nodo["tipo"]

    if tipo == "cortar":
        return _resolver_corte(nodo, orden_colores)
    if tipo == "si":
        rama = nodo["entonces"] if evaluar_condicion(nodo["condicion"], orden_colores) else nodo["sino"]
        return evaluar_nodo(rama, orden_colores)
    if tipo == "segun_color_en":
        color_actual = orden_colores[nodo["posicion"] - 1]
        ramas = nodo["ramas"]
        siguiente = ramas.get(color_actual) or ramas.get("default")
        if siguiente is None:
            raise KeyError(f"No hay rama para '{color_actual}' ni 'default'")
        return evaluar_nodo(siguiente, orden_colores)

    raise ValueError(f"Tipo de nodo desconocido: {tipo}")


def calcular_solucion(reglas: dict, orden_colores: list[str]) -> int:
    """Valida orden_colores y devuelve la posición solución 1..5."""
    colores_validos = reglas["colores_validos"]
    if len(orden_colores) != len(colores_validos) or set(orden_colores) != set(colores_validos):
        raise ValueError(f"orden_colores inválido: {orden_colores}")

    solucion = evaluar_nodo(reglas["raiz"], orden_colores)
    if not (1 <= solucion <= len(colores_validos)):
        raise ValueError(f"Solución fuera de rango: {solucion}")
    return solucion


def validar_todas_permutaciones(reglas: dict) -> dict[int, int]:
    """Evalúa las 120 permutaciones posibles y devuelve el conteo por posición."""
    colores = reglas["colores_validos"]
    conteo = {pos: 0 for pos in range(1, len(colores) + 1)}

    for perm in permutations(colores):
        solucion = calcular_solucion(reglas, list(perm))
        conteo[solucion] += 1

    return conteo


if __name__ == "__main__":
    ruta_reglas = Path(__file__).resolve().parent / "reglas.json"
    reglas_cargadas = cargar_reglas(ruta_reglas)
    distribucion = validar_todas_permutaciones(reglas_cargadas)
    total = sum(distribucion.values())
    print(f"Permutaciones válidas: {total}/120")
    print("Distribución de soluciones (posición -> cantidad):", distribucion)
