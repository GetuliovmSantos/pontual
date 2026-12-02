// Avisos com símbolo e palavra: o estado nunca depende só da cor.
import { el } from './dom.js';

const KINDS = {
  error: { symbol: '✕', label: 'Erro', role: 'alert' },
  warning: { symbol: '⚠', label: 'Atenção', role: 'status' },
  success: { symbol: '✓', label: 'Pronto', role: 'status' },
};

export function notice(kind, ...children) {
  const { symbol, label, role } = KINDS[kind];
  return el('div', { class: `notice notice-${kind}`, role },
    el('p', {}, el('strong', {}, `${symbol} ${label}: `), children[0]),
    ...children.slice(1));
}

// Lista de itens de conferência ({ level, text }) como avisos.
export function noticeList(items) {
  return items.map((item) => notice(item.level === 'erro' ? 'error' : 'warning', item.text));
}
