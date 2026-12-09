import { formatearAccion, formatearCondicion } from '../utils/formatearReglas.js';

export default function NodoRegla({ nodo }) {
  if (!nodo || typeof nodo !== 'object') return null;

  if (nodo.tipo === 'cortar') {
    return (
      <div className="rule-action-leaf">
        <span className="highlight-action">{formatearAccion(nodo)}</span>
      </div>
    );
  }

  if (nodo.tipo === 'si') {
    return (
      <div className="rule-branch">
        <div className="rule-condition">
          <span className="branch-tag tag-if">SI</span>
          <span>{formatearCondicion(nodo.condicion)}</span>
        </div>
        <div className="rule-children">
          <div className="rule-child">
            <span className="branch-tag tag-then">ENTONCES</span>
            <NodoRegla nodo={nodo.entonces} />
          </div>
          <div className="rule-child">
            <span className="branch-tag tag-else">SINO</span>
            <NodoRegla nodo={nodo.sino} />
          </div>
        </div>
      </div>
    );
  }

  return null;
}
