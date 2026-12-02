// Rotas por endereço (#/hoje, #/mes/grade, #/ajustes/planilha): voltar e favoritos funcionam.
export const TABS = Object.freeze({
  hoje: { label: 'Hoje', subs: [] },
  mes: { label: 'Mês', subs: ['lista', 'grade', 'conferencias'] },
  ajustes: { label: 'Ajustes', subs: ['planilha', 'atividades', 'parametros', 'conversao', 'aparencia'] },
});

// "wide": tela larga, onde a grade é a visão padrão do mês.
export function parseRoute(hash, { wide = false } = {}) {
  const [tab, sub] = String(hash ?? '').replace(/^#\/?/, '').split('/');
  if (!Object.hasOwn(TABS, tab)) return { tab: 'hoje', sub: null };
  const { subs } = TABS[tab];
  if (subs.length === 0) return { tab, sub: null };
  const fallback = tab === 'mes' && wide ? 'grade' : subs[0];
  return { tab, sub: subs.includes(sub) ? sub : fallback };
}

export const hrefFor = (tab, sub) => `#/${tab}${sub ? `/${sub}` : ''}`;
