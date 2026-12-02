// Rotas por endereço (#/hoje, #/mes/grade, #/ajustes/planilha): voltar e favoritos funcionam.
export const TABS = Object.freeze({
  hoje: { label: 'Hoje', subs: ['turno', 'periodo'] },
  mes: { label: 'Mês', subs: ['lista', 'grade', 'conferencias'] },
  ajustes: { label: 'Ajustes', subs: ['planilha', 'atividades', 'parametros', 'conversao', 'aparencia'] },
});

// "wide": tela larga, onde a grade é a visão padrão do mês.
export function parseRoute(hash, { wide = false } = {}) {
  const [name, sub] = String(hash ?? '').replace(/^#\/?/, '').split('/');
  const tab = Object.hasOwn(TABS, name) ? name : 'hoje';
  const { subs } = TABS[tab];
  if (subs.length === 0) return { tab, sub: null };
  const fallback = tab === 'mes' && wide ? 'grade' : subs[0];
  return { tab, sub: subs.includes(sub) ? sub : fallback };
}

export const hrefFor = (tab, sub) => `#/${tab}${sub ? `/${sub}` : ''}`;
