// Avisos com símbolo e palavra: o estado nunca depende só da cor.
import { el } from './dom.js';

const KINDS = {
  error: { symbol: '✕', label: 'Erro', role: 'alert' },
  // Sem role: quem anuncia é a região fixa (announce.js), uma vez só.
  warning: { symbol: '⚠', label: 'Atenção' },
  success: { symbol: '✓', label: 'Pronto' },
  // Informa sem dizer que algo foi salvo (ex.: turno copiado, ainda por conferir).
  info: { symbol: 'ℹ', label: 'Copiado' },
};

export function notice(kind, ...children) {
  const { symbol, label, role } = KINDS[kind];
  return el('div', { class: `notice notice-${kind}`, role },
    el('p', {}, el('strong', {}, `${symbol} ${label}: `), children[0]),
    ...children.slice(1));
}

// Enquanto a planilha não foi lida: "Carregando…", ou o erro com o botão de repetir. Vale para toda tela que depende dela.
export function loadingOrFailure(ctx, text = 'Carregando seus registros…') {
  const { state, controller } = ctx.records;
  const { failure } = state;
  if (!failure) return el('p', { 'data-announce': true }, text);
  return notice('error', failure.text, el('div', { class: 'row' },
    el('button', { type: 'button', id: 'rec-retry', onClick: () => controller.retry() },
      failure.reauth ? 'Reconectar e tentar de novo' : 'Tentar de novo')));
}

const shownErrors = new WeakSet();

// Erros de preenchimento. Quando a lista é nova, a tela leva o foco até ela (data-fresh).
export function validationNotice(title, errors) {
  const node = notice('error', title, el('ul', {}, ...errors.map((text) => el('li', {}, text))));
  node.id = 'f-errors';
  node.setAttribute('tabindex', '-1');
  if (!shownErrors.has(errors)) node.setAttribute('data-fresh', '');
  shownErrors.add(errors);
  return node;
}

// Lista de itens de conferência ({ level, text }) como avisos.
export function noticeList(items) {
  return items.map((item) => notice(item.level === 'erro' ? 'error' : 'warning', item.text));
}
